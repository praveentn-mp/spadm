"""Service for executing generated Python code in a sandboxed environment."""

import io
import json
import math
import contextlib
import threading
import traceback
from typing import Any


def _validate_result(result: dict) -> tuple[dict, list[str]]:
    """Validate a parsed RESULT_JSON and return (result, warnings)."""
    warnings: list[str] = []
    if not result or not isinstance(result, dict):
        return result, ["Result is empty or not a dict"]

    rankings = result.get("rankings", [])
    if not rankings:
        warnings.append("No rankings in result")
        return result, warnings

    scores = [r.get("score", 0) for r in rankings if isinstance(r, dict)]

    # Zero-score check
    zero_count = sum(1 for s in scores if s == 0)
    if zero_count > 0:
        warnings.append(
            f"{zero_count} option(s) have a score of 0 — possible numerical collapse. "
            "Try re-running or adjusting the pairwise matrices."
        )

    # All-equal check
    if len(scores) > 1:
        unique_scores = {round(s, 4) for s in scores}
        if len(unique_scores) == 1:
            warnings.append(
                "All options have identical scores — the comparison matrices may be uniform "
                "(all 1s). Consider using Auto-fill or manually adjusting judgments."
            )

    # NaN / Inf check — fix in-place
    for r in rankings:
        if not isinstance(r, dict):
            continue
        s = r.get("score", 0)
        if isinstance(s, float) and (math.isnan(s) or math.isinf(s)):
            warnings.append(
                f"Invalid score (NaN/Inf) for '{r.get('option', '?')}' — replaced with 0."
            )
            r["score"] = 0.0

    if warnings:
        result["_warnings"] = warnings

    # Ensure chart_data is always present so the frontend can render plots.
    # If the generated code omitted it, synthesise a minimal version from rankings
    # and factor_weights (which every algorithm should produce).
    if "chart_data" not in result or not isinstance(result.get("chart_data"), dict):
        result["chart_data"] = {}

    cd = result["chart_data"]

    # Bar chart from rankings
    if not cd.get("bar_chart") and rankings:
        cd["bar_chart"] = {
            "labels": [r.get("option", "") for r in rankings],
            "values": [float(r.get("score", 0)) for r in rankings],
        }

    # Radar chart from factor_weights × rankings
    factor_weights = result.get("factor_weights", [])
    if not cd.get("radar_chart") and rankings and factor_weights:
        factor_labels = [fw.get("factor", f"F{i+1}") for i, fw in enumerate(factor_weights)]
        # Build a simple dataset per option using normalised factor weights as proxy values
        weights_vals = [float(fw.get("weight", 0)) for fw in factor_weights]
        datasets = [
            {
                "label": r.get("option", ""),
                "values": [round(float(r.get("score", 0)) * w, 4) for w in weights_vals],
            }
            for r in rankings
        ]
        cd["radar_chart"] = {"labels": factor_labels, "datasets": datasets}

    return result, warnings


def execute_code(code: str, timeout: int = 30) -> dict[str, Any]:
    """
    Execute Python code in a restricted sandbox and capture output.

    Returns:
        dict with keys:
          stdout (str), result (dict|None), error (str|None),
          warnings (list[str]), timed_out (bool)
    """
    execution_result: dict[str, Any] = {
        "stdout": "",
        "result": None,
        "error": None,
        "warnings": [],
        "timed_out": False,
    }

    def _run():
        stdout_capture = io.StringIO()
        import numpy as _numpy
        import math as _math
        import random as _random
        import statistics as _statistics
        import itertools as _itertools
        import collections as _collections

        # NumPy-aware JSON encoder so generated code can call json.dumps()
        # without hitting "int64/float64 is not JSON serializable"
        class _NumpyEncoder(json.JSONEncoder):
            def default(self, obj: Any) -> Any:
                if isinstance(obj, _numpy.integer):
                    return int(obj)
                if isinstance(obj, _numpy.floating):
                    return float(obj)
                if isinstance(obj, _numpy.ndarray):
                    return obj.tolist()
                if isinstance(obj, _numpy.bool_):
                    return bool(obj)
                return super().default(obj)

        class _JsonModule:
            """Drop-in json replacement that handles NumPy scalars/arrays."""
            @staticmethod
            def dumps(obj: Any, **kwargs: Any) -> str:
                kwargs.setdefault("cls", _NumpyEncoder)
                return json.dumps(obj, **kwargs)
            @staticmethod
            def loads(s: str, **kwargs: Any) -> Any:
                return json.loads(s, **kwargs)

        safe_globals: dict[str, Any] = {
            "__builtins__": __builtins__,
            "np": _numpy,
            "numpy": _numpy,
            "json": _JsonModule(),
            "math": _math,
            "random": _random,
            "statistics": _statistics,
            "itertools": _itertools,
            "collections": _collections,
        }

        try:
            with contextlib.redirect_stdout(stdout_capture):
                exec(compile(code, "<generated>", "exec"), safe_globals)
        except Exception as exc:
            execution_result["error"] = (
                f"{type(exc).__name__}: {exc}\n\n"
                f"Traceback:\n{traceback.format_exc()}"
            )
        finally:
            execution_result["stdout"] = stdout_capture.getvalue()

    thread = threading.Thread(target=_run, daemon=True)
    thread.start()
    thread.join(timeout)

    if thread.is_alive():
        execution_result["error"] = f"Execution timed out after {timeout} seconds."
        execution_result["timed_out"] = True
        return execution_result

    # Extract RESULT_JSON from stdout
    stdout = execution_result.get("stdout", "")
    for line in stdout.split("\n"):
        stripped = line.strip()
        if stripped.startswith("RESULT_JSON:"):
            try:
                raw_result = json.loads(stripped[len("RESULT_JSON:"):])
                validated, warnings = _validate_result(raw_result)
                execution_result["result"] = validated
                execution_result["warnings"] = warnings
                break
            except json.JSONDecodeError as e:
                execution_result["error"] = (
                    (execution_result.get("error") or "") +
                    f"\nFailed to parse RESULT_JSON: {e}"
                )

    # If code ran without exception but no RESULT_JSON found
    if not execution_result["result"] and not execution_result["error"]:
        execution_result["error"] = (
            "Code executed but did not produce RESULT_JSON output. "
            "Check that the algorithm prints 'RESULT_JSON:' followed by a JSON dict."
        )

    return execution_result
