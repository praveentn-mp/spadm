"""LLM service supporting Azure OpenAI and Ollama providers."""

import json
import logging
import re
from typing import Optional

import httpx
import numpy as np

from app.config import settings

logger = logging.getLogger(__name__)

LLM_TIMEOUT = 120.0


# ─── LLM Provider Calls ────────────────────────────────────────────────────────

async def _call_ollama(prompt: str) -> str:
    url = f"{settings.OLLAMA_BASE_URL}/api/generate"
    payload = {
        "model": settings.OLLAMA_MODEL,
        "prompt": prompt,
        "stream": False,
        "options": {"temperature": 0.7, "num_predict": 4096},
    }
    async with httpx.AsyncClient(timeout=LLM_TIMEOUT) as client:
        response = await client.post(url, json=payload)
        response.raise_for_status()
        return response.json().get("response", "")


async def _call_azure_openai(prompt: str) -> str:
    url = (
        f"{settings.AZURE_OPENAI_ENDPOINT}openai/deployments/"
        f"{settings.AZURE_DEPLOYMENT}/chat/completions?api-version={settings.API_VERSION}"
    )
    headers = {"Content-Type": "application/json", "api-key": settings.AZURE_OPENAI_API_KEY or ""}
    payload = {
        "messages": [
            {"role": "system", "content": "You are a decision science expert. Always respond with valid JSON when asked."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.7,
        "max_tokens": 4096,
    }
    async with httpx.AsyncClient(timeout=LLM_TIMEOUT) as client:
        response = await client.post(url, headers=headers, json=payload)
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"]


async def _call_llm(prompt: str) -> str:
    if settings.LLM_PROVIDER == "azure_openai":
        return await _call_azure_openai(prompt)
    return await _call_ollama(prompt)


# ─── Parsing Helpers ───────────────────────────────────────────────────────────

def _extract_json(text: str) -> dict | list:
    code_block = re.search(r"```(?:json)?\s*\n?([\s\S]*?)\n?```", text)
    if code_block:
        text = code_block.group(1).strip()
    json_match = re.search(r'(\[[\s\S]*\]|\{[\s\S]*\})', text)
    if json_match:
        try:
            return json.loads(json_match.group(1))
        except json.JSONDecodeError:
            pass
    return json.loads(text)


def _extract_code(text: str) -> str:
    code_block = re.search(r"```(?:python)?\s*\n([\s\S]*?)\n```", text)
    if code_block:
        return code_block.group(1).strip()
    return text.strip()


# ─── Scenario Metadata (no raw matrix values sent to LLM) ─────────────────────

def _build_scenario_metadata(scenario_data: dict) -> dict:
    """Build compact metadata for LLM prompts — never includes raw matrix values."""
    factors = scenario_data.get("factors", [])
    options = scenario_data.get("options", [])
    factor_names = [f["name"] if isinstance(f, dict) else f for f in factors]
    option_names = [o["name"] if isinstance(o, dict) else o for o in options]
    n_f = len(factor_names)
    n_o = len(option_names)

    fm = scenario_data.get("factor_comparison_matrix")
    fm_info: dict = {"shape": f"{n_f}×{n_f}", "scale": "AHP 1–9 reciprocal"}
    if fm:
        arr = np.array(fm, dtype=float)
        fm_info["value_range"] = [round(float(arr.min()), 2), round(float(arr.max()), 2)]

    om_info: dict = {}
    for fname, om_raw in (scenario_data.get("option_comparison_matrices") or {}).items():
        if om_raw:
            arr = np.array(om_raw, dtype=float)
            om_info[fname] = {
                "shape": f"{n_o}×{n_o}",
                "value_range": [round(float(arr.min()), 2), round(float(arr.max()), 2)],
            }

    return {
        "factor_names": factor_names,
        "option_names": option_names,
        "num_factors": n_f,
        "num_options": n_o,
        "factor_matrix_info": fm_info,
        "option_matrix_info": om_info,
    }


def _build_data_injection_code(scenario_data: dict) -> str:
    """
    Generate Python header code that defines all scenario data as variables.
    This is prepended to LLM-generated algorithm logic so raw data never
    needs to be included in the LLM prompt.
    """
    factors = scenario_data.get("factors", [])
    options = scenario_data.get("options", [])
    factor_names = [f["name"] if isinstance(f, dict) else f for f in factors]
    option_names = [o["name"] if isinstance(o, dict) else o for o in options]
    factor_matrix = scenario_data.get("factor_comparison_matrix", [])
    option_matrices = scenario_data.get("option_comparison_matrices", {})

    return f"""import numpy as np
import math
import random
import statistics

# ─── NumPy-safe JSON serializer ───────────────────────────────────────────────
def _json_dumps(obj):
    import json as _j
    class _E(_j.JSONEncoder):
        def default(self, o):
            if isinstance(o, np.integer): return int(o)
            if isinstance(o, np.floating): return float(o)
            if isinstance(o, np.ndarray): return o.tolist()
            if isinstance(o, np.bool_): return bool(o)
            return super().default(o)
    return _j.dumps(obj, cls=_E)

# ─── Shape-safe AHP priority vector ───────────────────────────────────────────
def _priority_vector(matrix_values, n):
    \"\"\"Column-normalise a pairwise comparison matrix and return priority vector.
    Always returns a 1-D numpy array of length n. Falls back to uniform if
    the matrix is missing, empty, or has unexpected shape.\"\"\"
    try:
        m = np.asarray(matrix_values, dtype=float)
        if m.ndim != 2 or m.shape[0] != n or m.shape[1] != n:
            return np.full(n, 1.0 / n)
        col_sums = m.sum(axis=0)
        col_sums = np.where(col_sums == 0, 1.0, col_sums)
        normalised = m / col_sums          # (n, n)
        pv = normalised.mean(axis=1)       # (n,)
        pv = np.asarray(pv, dtype=float).flatten()[:n]
        pv = np.maximum(pv, 1e-9)
        total = float(pv.sum())
        return pv / total if total > 0 else np.full(n, 1.0 / n)
    except Exception:
        return np.full(n, 1.0 / n)

# ─── Scenario Data (auto-injected) ────────────────────────────────────────────
factor_names = {json.dumps(factor_names)}
option_names = {json.dumps(option_names)}
factor_matrix = np.array({json.dumps(factor_matrix)}, dtype=float)
option_matrices_raw = {json.dumps(option_matrices)}
n_factors = len(factor_names)
n_options = len(option_names)
# ──────────────────────────────────────────────────────────────────────────────

"""


# ─── Fallback Algorithm Logic (data variables already injected) ────────────────

def _fallback_algorithm_logic(algorithm: str) -> str:
    """
    Return fallback algorithm code that uses pre-injected variables:
    factor_names, option_names, factor_matrix, option_matrices_raw, n_factors, n_options.
    """
    if algorithm == "ahp":
        return r'''
print("=" * 60)
print("AHP (Analytic Hierarchy Process) — Eigenvalue Method")
print("=" * 60)

# Step 1: Factor weights via eigenvalue method
print("\nStep 1: Factor Priority Weights")
print("-" * 40)
eigenvalues, eigenvectors = np.linalg.eig(factor_matrix)
max_idx = np.argmax(np.real(eigenvalues))
max_eigenvalue = float(np.real(eigenvalues[max_idx]))
pv = np.abs(np.real(eigenvectors[:, max_idx]))
factor_weights = pv / pv.sum()

n = n_factors
ci = (max_eigenvalue - n) / (n - 1) if n > 1 else 0
ri_table = {1: 0, 2: 0, 3: 0.58, 4: 0.90, 5: 1.12, 6: 1.24, 7: 1.32, 8: 1.41, 9: 1.45, 10: 1.49}
ri = ri_table.get(n, 1.49)
cr = float(ci / ri) if ri > 0 else 0.0
print(f"λ_max={max_eigenvalue:.4f}, CI={ci:.4f}, CR={cr:.4f}")
print("✓ Consistent" if cr < 0.1 else "⚠ Inconsistent — consider revising judgments")
for i, name in enumerate(factor_names):
    print(f"  {name}: {factor_weights[i]:.4f}")

# Step 2: Option priorities per factor
print("\nStep 2: Option Priorities per Factor")
print("-" * 40)
option_scores = np.zeros((n_options, n_factors))
for j, fname in enumerate(factor_names):
    if fname in option_matrices_raw and option_matrices_raw[fname]:
        om = np.array(option_matrices_raw[fname], dtype=float)
        ev, evec = np.linalg.eig(om)
        mi = np.argmax(np.real(ev))
        pv2 = np.abs(np.real(evec[:, mi]))
        pv2 = np.maximum(pv2, 1e-9)
        pv2 /= pv2.sum()
        option_scores[:, j] = pv2
    else:
        option_scores[:, j] = 1.0 / n_options
    print(f"  {fname}: " + ", ".join(f"{option_names[i]}={option_scores[i,j]:.4f}" for i in range(n_options)))

# Step 3: Final composite scores
print("\nStep 3: Final Rankings")
print("-" * 40)
final_scores = option_scores @ factor_weights
ranked_indices = np.argsort(-final_scores)
rankings = []
for rank, idx in enumerate(ranked_indices):
    score = float(final_scores[idx])
    print(f"  Rank {rank+1}: {option_names[idx]} ({score:.4f})")
    rankings.append({"rank": rank+1, "option": option_names[idx], "score": round(score, 4)})

# Build chart data
factor_weight_list = [{"factor": factor_names[i], "weight": round(float(factor_weights[i]), 4)} for i in range(n_factors)]
contributions = {fname: [round(float(option_scores[i, j] * factor_weights[j]), 4) for i in range(n_options)]
                 for j, fname in enumerate(factor_names)}
radar_datasets = [{"label": option_names[i], "values": [round(float(option_scores[i, j]), 4) for j in range(n_factors)]}
                  for i in range(n_options)]
results = {
    "rankings": rankings,
    "factor_weights": factor_weight_list,
    "consistency_ratio": round(cr, 4),
    "max_eigenvalue": round(max_eigenvalue, 4),
    "chart_data": {
        "bar_chart": {"labels": [r["option"] for r in rankings], "values": [r["score"] for r in rankings]},
        "radar_chart": {"labels": factor_names, "datasets": radar_datasets},
        "stacked_bar": {"options": option_names, "factors": factor_names, "contributions": contributions},
    },
    "summary": (lambda top: f"AHP analysis recommends '{top['option']}' (score {top['score']:.4f}). CR={cr:.4f} — {'consistent' if cr < 0.1 else 'review judgments'}.")(rankings[0] if rankings else {"option": option_names[0] if option_names else "N/A", "score": 0.0}),
}
print("\nRESULT_JSON:" + _json_dumps(results))
'''

    elif algorithm == "topsis":
        return r'''
print("=" * 60)
print("TOPSIS — Technique for Order Preference by Similarity to Ideal Solution")
print("=" * 60)

# Step 1: Factor weights from pairwise matrix
print("\nStep 1: Factor Weights (column-normalised AHP)")
print("-" * 40)
col_sums = factor_matrix.sum(axis=0)
col_sums = np.where(col_sums == 0, 1, col_sums)
factor_weights = (factor_matrix / col_sums).mean(axis=1)
for i, name in enumerate(factor_names):
    print(f"  {name}: {factor_weights[i]:.4f}")

# Step 2: Decision matrix from option comparisons
print("\nStep 2: Decision Matrix")
print("-" * 40)
decision_matrix = np.zeros((n_options, n_factors))
for j, fname in enumerate(factor_names):
    pv = _priority_vector(option_matrices_raw.get(fname, []), n_options)
    decision_matrix[:, j] = pv
    print(f"  {fname}: " + ", ".join(f"{option_names[i]}={pv[i]:.4f}" for i in range(n_options)))

# Step 3: Normalise and apply weights
norm_factor = np.sqrt((decision_matrix ** 2).sum(axis=0))
norm_factor = np.where(norm_factor == 0, 1, norm_factor)
weighted = (decision_matrix / norm_factor) * factor_weights

# Step 4: Ideal and anti-ideal solutions
ideal = weighted.max(axis=0)
anti_ideal = weighted.min(axis=0)
print(f"  A+: {[round(float(v), 4) for v in ideal]}")
print(f"  A-: {[round(float(v), 4) for v in anti_ideal]}")

# Step 5: Closeness coefficients
d_pos = np.sqrt(((weighted - ideal) ** 2).sum(axis=1))
d_neg = np.sqrt(((weighted - anti_ideal) ** 2).sum(axis=1))
closeness = d_neg / (d_pos + d_neg + 1e-12)

print("\nStep 3: Rankings")
print("-" * 40)
ranked_indices = np.argsort(-closeness)
rankings = []
for rank, idx in enumerate(ranked_indices):
    score = float(closeness[idx])
    print(f"  Rank {rank+1}: {option_names[idx]} (CC={score:.4f})")
    rankings.append({"rank": rank+1, "option": option_names[idx], "score": round(score, 4)})

factor_weight_list = [{"factor": factor_names[i], "weight": round(float(factor_weights[i]), 4)} for i in range(n_factors)]
contributions = {fname: [round(float(weighted[i, j]), 4) for i in range(n_options)]
                 for j, fname in enumerate(factor_names)}
radar_datasets = [{"label": option_names[i], "values": [round(float(decision_matrix[i, j]), 4) for j in range(n_factors)]}
                  for i in range(n_options)]
top = rankings[0] if rankings else {"option": option_names[0] if option_names else "N/A", "score": 0.0}
results = {
    "rankings": rankings,
    "factor_weights": factor_weight_list,
    "chart_data": {
        "bar_chart": {"labels": [r["option"] for r in rankings], "values": [r["score"] for r in rankings]},
        "radar_chart": {"labels": factor_names, "datasets": radar_datasets},
        "stacked_bar": {"options": option_names, "factors": factor_names, "contributions": contributions},
    },
    "summary": f"TOPSIS identifies '{top['option']}' as the closest to the ideal solution (CC={top['score']:.4f}).",
}
print("\nRESULT_JSON:" + _json_dumps(results))
'''

    elif algorithm == "wsm":
        return r'''
print("=" * 60)
print("Weighted Sum Model (WSM)")
print("=" * 60)

# Step 1: Factor weights
print("\nStep 1: Factor Weights")
print("-" * 40)
col_sums = factor_matrix.sum(axis=0)
col_sums = np.where(col_sums == 0, 1, col_sums)
factor_weights = (factor_matrix / col_sums).mean(axis=1)
for i, name in enumerate(factor_names):
    print(f"  {name}: {factor_weights[i]:.4f}")

# Step 2: Performance scores from option matrices
print("\nStep 2: Performance Scores")
print("-" * 40)
decision_matrix = np.zeros((n_options, n_factors))
for j, fname in enumerate(factor_names):
    decision_matrix[:, j] = _priority_vector(option_matrices_raw.get(fname, []), n_options)

# Step 3: Weighted sums
print("\nStep 3: Weighted Sum Rankings")
print("-" * 40)
wsm_scores = decision_matrix @ factor_weights
ranked_indices = np.argsort(-wsm_scores)
rankings = []
for rank, idx in enumerate(ranked_indices):
    score = float(wsm_scores[idx])
    print(f"  Rank {rank+1}: {option_names[idx]} ({score:.4f})")
    rankings.append({"rank": rank+1, "option": option_names[idx], "score": round(score, 4)})

factor_weight_list = [{"factor": factor_names[i], "weight": round(float(factor_weights[i]), 4)} for i in range(n_factors)]
contributions = {fname: [round(float(decision_matrix[i, j] * factor_weights[j]), 4) for i in range(n_options)]
                 for j, fname in enumerate(factor_names)}
radar_datasets = [{"label": option_names[i], "values": [round(float(decision_matrix[i, j]), 4) for j in range(n_factors)]}
                  for i in range(n_options)]
results = {
    "rankings": rankings,
    "factor_weights": factor_weight_list,
    "chart_data": {
        "bar_chart": {"labels": [r["option"] for r in rankings], "values": [r["score"] for r in rankings]},
        "radar_chart": {"labels": factor_names, "datasets": radar_datasets},
        "stacked_bar": {"options": option_names, "factors": factor_names, "contributions": contributions},
    },
    "summary": (lambda top: f"WSM recommends '{top['option']}' with the highest weighted score of {top['score']:.4f}.")(rankings[0] if rankings else {"option": option_names[0] if option_names else "N/A", "score": 0.0}),
}
print("\nRESULT_JSON:" + _json_dumps(results))
'''

    elif algorithm == "monte_carlo":
        return r'''
print("=" * 60)
print("Monte Carlo Simulation (10 000 iterations)")
print("=" * 60)

NUM_SIMULATIONS = 10000

# Step 1: Base weights
print("\nStep 1: Base Factor Weights")
print("-" * 40)
col_sums = factor_matrix.sum(axis=0)
col_sums = np.where(col_sums == 0, 1, col_sums)
base_weights = (factor_matrix / col_sums).mean(axis=1)
base_weights = np.maximum(base_weights, 1e-6)
base_weights /= base_weights.sum()
for i, name in enumerate(factor_names):
    print(f"  {name}: {base_weights[i]:.4f}")

# Step 2: Base decision matrix
print("\nStep 2: Base Performance Scores")
print("-" * 40)
base_scores = np.zeros((n_options, n_factors))
for j, fname in enumerate(factor_names):
    if fname in option_matrices_raw and option_matrices_raw[fname]:
        om = np.array(option_matrices_raw[fname], dtype=float)
        cs = om.sum(axis=0)
        cs = np.where(cs == 0, 1, cs)
        priorities = (om / cs).mean(axis=1)
        # Ensure minimum score to prevent zero-collapse
        priorities = np.maximum(priorities, 0.02 / n_options)
        base_scores[:, j] = priorities / priorities.sum()
    else:
        base_scores[:, j] = 1.0 / n_options

# Step 3: Monte Carlo simulation with relative noise
print(f"\nStep 3: Running {NUM_SIMULATIONS} simulations with uncertainty modelling...")
win_counts = np.zeros(n_options)
score_accumulator = np.zeros(n_options)
all_scores = np.zeros((NUM_SIMULATIONS, n_options))

np.random.seed(42)
for sim in range(NUM_SIMULATIONS):
    # Relative multiplicative noise on weights (±10%)
    noise_w = np.random.lognormal(mean=0, sigma=0.10, size=n_factors)
    noisy_weights = base_weights * noise_w
    noisy_weights = np.maximum(noisy_weights, 1e-9)
    noisy_weights /= noisy_weights.sum()

    # Relative multiplicative noise on scores (±5%)
    noise_s = np.random.lognormal(mean=0, sigma=0.05, size=(n_options, n_factors))
    noisy_scores = base_scores * noise_s
    noisy_scores = np.maximum(noisy_scores, 1e-9)
    for j in range(n_factors):
        col_sum = noisy_scores[:, j].sum()
        if col_sum > 0:
            noisy_scores[:, j] /= col_sum

    sim_scores = noisy_scores @ noisy_weights
    all_scores[sim] = sim_scores
    win_counts[np.argmax(sim_scores)] += 1
    score_accumulator += sim_scores

avg_scores = score_accumulator / NUM_SIMULATIONS
win_rates = win_counts / NUM_SIMULATIONS * 100

# Step 4: Results
print("\nStep 4: Simulation Results")
print("-" * 40)
ranked_indices = np.argsort(-avg_scores)
rankings = []
for rank, idx in enumerate(ranked_indices):
    score = float(avg_scores[idx])
    wr = float(win_rates[idx])
    print(f"  Rank {rank+1}: {option_names[idx]} | Avg={score:.4f} | Win rate={wr:.1f}%")
    rankings.append({"rank": rank+1, "option": option_names[idx], "score": round(score, 4), "win_rate": round(wr, 1)})

# Confidence intervals (95%)
print("\nStep 5: 95% Confidence Intervals")
ci_data = []
for i, oname in enumerate(option_names):
    s = all_scores[:, i]
    mean_val = float(np.mean(s))
    std_val = float(np.std(s))
    ci_data.append({
        "option": oname,
        "mean": round(mean_val, 4),
        "ci_low": round(mean_val - 1.96 * std_val, 4),
        "ci_high": round(mean_val + 1.96 * std_val, 4),
        "std": round(std_val, 4),
    })
    print(f"  {oname}: [{ci_data[-1]['ci_low']:.4f}, {ci_data[-1]['ci_high']:.4f}]")

factor_weight_list = [{"factor": factor_names[i], "weight": round(float(base_weights[i]), 4)} for i in range(n_factors)]
contributions = {fname: [round(float(base_scores[i, j] * base_weights[j]), 4) for i in range(n_options)]
                 for j, fname in enumerate(factor_names)}
radar_datasets = [{"label": option_names[i], "values": [round(float(base_scores[i, j]), 4) for j in range(n_factors)]}
                  for i in range(n_options)]
results = {
    "rankings": rankings,
    "factor_weights": factor_weight_list,
    "num_simulations": NUM_SIMULATIONS,
    "confidence_intervals": ci_data,
    "chart_data": {
        "bar_chart": {"labels": [r["option"] for r in rankings], "values": [r["score"] for r in rankings]},
        "radar_chart": {"labels": factor_names, "datasets": radar_datasets},
        "stacked_bar": {"options": option_names, "factors": factor_names, "contributions": contributions},
        "confidence_interval": {
            "options": [d["option"] for d in ci_data],
            "means": [d["mean"] for d in ci_data],
            "ci_low": [d["ci_low"] for d in ci_data],
            "ci_high": [d["ci_high"] for d in ci_data],
        },
    },
    "summary": (
        (lambda top, ci0: (
            f"Monte Carlo ({NUM_SIMULATIONS} runs): '{top['option']}' is most robust "
            f"(avg={top['score']:.4f}, win rate={top.get('win_rate',0):.1f}%). "
            f"95% CI: [{ci0['ci_low']:.4f}, {ci0['ci_high']:.4f}]."
        ))(
            rankings[0] if rankings else {"option": option_names[0] if option_names else "N/A", "score": 0.0, "win_rate": 0.0},
            ci_data[0] if ci_data else {"ci_low": 0.0, "ci_high": 0.0},
        )
    ),
}
print("\nRESULT_JSON:" + _json_dumps(results))
'''

    elif algorithm == "vikor":
        return r'''
print("=" * 60)
print("VIKOR — VIseKriterijumska Optimizacija I Kompromisno Resenje")
print("=" * 60)

# Step 1: Factor weights
print("\nStep 1: Factor Weights (column-normalised AHP)")
print("-" * 40)
col_sums = factor_matrix.sum(axis=0)
col_sums = np.where(col_sums == 0, 1.0, col_sums)
factor_weights = (factor_matrix / col_sums).mean(axis=1)
factor_weights = np.maximum(factor_weights, 1e-9)
factor_weights = factor_weights / factor_weights.sum()
for i, name in enumerate(factor_names):
    print(f"  {name}: {factor_weights[i]:.4f}")

# Step 2: Decision matrix from option comparison matrices
print("\nStep 2: Decision Matrix (AHP priorities)")
print("-" * 40)
decision_matrix = np.zeros((n_options, n_factors))
for j, fname in enumerate(factor_names):
    decision_matrix[:, j] = _priority_vector(option_matrices_raw.get(fname, []), n_options)
    print(f"  {fname}: " + ", ".join(f"{option_names[i]}={decision_matrix[i,j]:.4f}" for i in range(n_options)))

# Step 3: Best (f*) and worst (f-) values — higher score = better
f_star = decision_matrix.max(axis=0)  # ideal best
f_minus = decision_matrix.min(axis=0)  # ideal worst
print(f"\n  f*: {[round(float(v), 4) for v in f_star]}")
print(f"  f-: {[round(float(v), 4) for v in f_minus]}")

# Step 4: Utility S (weighted sum of regrets) and Regret R (max weighted regret)
print("\nStep 3: VIKOR S and R measures")
print("-" * 40)
denom = f_star - f_minus
denom = np.where(np.abs(denom) < 1e-12, 1.0, denom)
# For each option: normalised regret per criterion
norm_regret = (f_star - decision_matrix) / denom  # (n_options, n_factors)
S = (factor_weights * norm_regret).sum(axis=1)    # utility measure
R = (factor_weights * norm_regret).max(axis=1)    # regret measure

for i in range(n_options):
    print(f"  {option_names[i]}: S={S[i]:.4f}, R={R[i]:.4f}")

# Step 5: Q compromise index (v=0.5 balanced)
print("\nStep 4: Q Compromise Index (v=0.5)")
print("-" * 40)
v = 0.5
S_star, S_minus = float(S.min()), float(S.max())
R_star, R_minus = float(R.min()), float(R.max())
S_range = S_minus - S_star if (S_minus - S_star) > 1e-12 else 1.0
R_range = R_minus - R_star if (R_minus - R_star) > 1e-12 else 1.0
Q = v * (S - S_star) / S_range + (1 - v) * (R - R_star) / R_range

for i in range(n_options):
    print(f"  {option_names[i]}: Q={Q[i]:.4f}")

# Step 6: Rankings (lower Q = better)
print("\nStep 5: Final Rankings (by Q, ascending)")
print("-" * 40)
ranked_indices = np.argsort(Q)
rankings = []
for rank, idx in enumerate(ranked_indices):
    score = round(1.0 - float(Q[idx]), 4)  # invert so higher = better for UI consistency
    q_val = round(float(Q[idx]), 4)
    print(f"  Rank {rank+1}: {option_names[idx]} (Q={q_val:.4f}, score={score:.4f})")
    rankings.append({"rank": rank+1, "option": option_names[idx], "score": score, "q_value": q_val})

factor_weight_list = [{"factor": factor_names[i], "weight": round(float(factor_weights[i]), 4)} for i in range(n_factors)]
contributions = {fname: [round(float(decision_matrix[i, j] * factor_weights[j]), 4) for i in range(n_options)]
                 for j, fname in enumerate(factor_names)}
radar_datasets = [{"label": option_names[i], "values": [round(float(decision_matrix[i, j]), 4) for j in range(n_factors)]}
                  for i in range(n_options)]
top = rankings[0] if rankings else {"option": option_names[0] if option_names else "N/A", "q_value": 0.0}
results = {
    "rankings": rankings,
    "factor_weights": factor_weight_list,
    "vikor_v": v,
    "chart_data": {
        "bar_chart": {"labels": [r["option"] for r in rankings], "values": [r["score"] for r in rankings]},
        "radar_chart": {"labels": factor_names, "datasets": radar_datasets},
        "stacked_bar": {"options": option_names, "factors": factor_names, "contributions": contributions},
    },
    "summary": f"VIKOR identifies '{top['option']}' as the compromise solution (Q={top['q_value']:.4f}, v=0.5 balanced strategy).",
}
print("\nRESULT_JSON:" + _json_dumps(results))
'''

    else:
        # Generic MCDM fallback for custom/unknown algorithms
        return r'''
print("=" * 60)
print(f"Weighted Sum Model (Generic MCDM — custom algorithm fallback)")
print("=" * 60)

col_sums = factor_matrix.sum(axis=0)
col_sums = np.where(col_sums == 0, 1, col_sums)
factor_weights = (factor_matrix / col_sums).mean(axis=1)
decision_matrix = np.zeros((n_options, n_factors))
for j, fname in enumerate(factor_names):
    decision_matrix[:, j] = _priority_vector(option_matrices_raw.get(fname, []), n_options)

scores = decision_matrix @ factor_weights
ranked = np.argsort(-scores)
rankings = [{"rank": r+1, "option": option_names[idx], "score": round(float(scores[idx]), 4)}
            for r, idx in enumerate(ranked)]
factor_weight_list = [{"factor": factor_names[i], "weight": round(float(factor_weights[i]), 4)} for i in range(n_factors)]
contributions = {fname: [round(float(decision_matrix[i, j] * factor_weights[j]), 4) for i in range(n_options)]
                 for j, fname in enumerate(factor_names)}
radar_datasets = [{"label": option_names[i], "values": [round(float(decision_matrix[i, j]), 4) for j in range(n_factors)]}
                  for i in range(n_options)]
results = {
    "rankings": rankings,
    "factor_weights": factor_weight_list,
    "chart_data": {
        "bar_chart": {"labels": [r["option"] for r in rankings], "values": [r["score"] for r in rankings]},
        "radar_chart": {"labels": factor_names, "datasets": radar_datasets},
        "stacked_bar": {"options": option_names, "factors": factor_names, "contributions": contributions},
    },
    "summary": (lambda top: f"Analysis recommends '{top['option']}' with score {top['score']:.4f}.")(rankings[0] if rankings else {"option": option_names[0] if option_names else "N/A", "score": 0.0}),
}
print("\nRESULT_JSON:" + _json_dumps(results))
'''


# ─── Fallback Static Data ──────────────────────────────────────────────────────

def _fallback_factors_and_options(num_factors: int, num_options: int) -> dict:
    factors = [
        {"name": "Cost", "description": "Total cost including initial and ongoing expenses"},
        {"name": "Quality", "description": "Overall quality and reliability of the option"},
        {"name": "Time Efficiency", "description": "Time required for implementation and operation"},
        {"name": "Scalability", "description": "Ability to scale up or adapt to changing needs"},
        {"name": "Risk", "description": "Associated risks and potential negative outcomes"},
        {"name": "User Satisfaction", "description": "Expected satisfaction of stakeholders"},
        {"name": "Environmental Impact", "description": "Environmental footprint and sustainability"},
        {"name": "Innovation", "description": "Degree of innovation and future-proofing"},
        {"name": "Compliance", "description": "Regulatory and compliance requirements"},
        {"name": "Strategic Fit", "description": "Alignment with organisational strategy"},
    ]
    options = [
        {"name": f"Option {chr(65+i)}", "description": f"Alternative {i+1} under consideration"}
        for i in range(10)
    ]
    return {"factors": factors[:num_factors], "options": options[:num_options]}


def _fallback_auto_fill(factors: list, options: list) -> dict:
    import random
    n_f = len(factors)
    n_o = len(options)

    def make_matrix(size: int) -> list[list[float]]:
        m = [[1.0] * size for _ in range(size)]
        scale = [1, 2, 3, 4, 5]
        for i in range(size):
            for j in range(i + 1, size):
                v = float(random.choice(scale))
                m[i][j] = v
                m[j][i] = round(1.0 / v, 4)
        return m

    option_matrices = {
        (f["name"] if isinstance(f, dict) else f): make_matrix(n_o)
        for f in factors
    }
    return {"factor_comparison_matrix": make_matrix(n_f), "option_comparison_matrices": option_matrices}


def _fallback_algorithms() -> list:
    return [
        {"id": "ahp", "name": "AHP (Analytic Hierarchy Process)", "is_custom": False,
         "description": "Eigenvalue method to derive priority weights from pairwise comparison matrices. Best for structured hierarchical decisions.",
         "recommended": True, "reason": "Ideal for pairwise comparison data"},
        {"id": "topsis", "name": "TOPSIS", "is_custom": False,
         "description": "Ranks alternatives by their distance from ideal and anti-ideal solutions.",
         "recommended": True, "reason": "Effective for quantitative multi-criteria ranking"},
        {"id": "wsm", "name": "Weighted Sum Model (WSM)", "is_custom": False,
         "description": "Simple additive weighting — transparent and easy to explain to stakeholders.",
         "recommended": False, "reason": "Good baseline method"},
        {"id": "monte_carlo", "name": "Monte Carlo Simulation", "is_custom": False,
         "description": "Probabilistic simulation modelling uncertainty in weights and scores.",
         "recommended": False, "reason": "Valuable when decision parameters are uncertain"},
    ]


def _fallback_use_case() -> dict:
    return {
        "title": "Global Manufacturing Network Optimisation",
        "description": (
            "A Fortune 500 manufacturer with $20B+ revenue must decide whether to consolidate, "
            "expand, or restructure its global production network amid supply-chain disruptions "
            "and shifting market demand."
        ),
        "use_case_details": (
            "The client, a leading global consumer goods manufacturer, faces mounting pressure to "
            "optimise its manufacturing footprint across 18 countries. Recent supply-chain "
            "disruptions, rising labour costs in traditional offshore locations, and new trade "
            "regulations have eroded margins by 3–4 percentage points.\n\n"
            "The executive team, advised by a Big Four consulting firm, must evaluate four "
            "strategic options: (1) consolidate to three regional mega-factories, "
            "(2) near-shore production to serve key markets locally, "
            "(3) adopt a hybrid asset-light contract-manufacturing model, or "
            "(4) maintain the status quo with targeted efficiency improvements.\n\n"
            "Key constraints include a $500M capital budget, a mandate to maintain 98% service "
            "levels, union agreements in six countries, and a corporate sustainability target of "
            "40% carbon reduction by 2030. Stakeholders include the CFO (cost focus), "
            "COO (operations resilience), Chief Sustainability Officer, and regional GMs.\n\n"
            "A successful outcome is defined as a decision that reduces total delivered cost by "
            "≥8%, maintains or improves supply reliability, meets sustainability targets, and "
            "can be implemented within 36 months."
        ),
        "suggested_factor_themes": [
            "Total Cost of Ownership", "Supply Chain Resilience", "Environmental Sustainability",
            "Implementation Complexity", "Workforce Impact", "Regulatory Compliance",
        ],
        "suggested_option_themes": [
            "Regional Mega-factory Consolidation", "Near-shoring Strategy",
            "Asset-light Contract Manufacturing", "Status Quo with Efficiency Gains",
        ],
    }


# ─── Public API ────────────────────────────────────────────────────────────────

async def generate_use_case_scenario(
    domain: Optional[str] = None, complexity: str = "medium"
) -> dict:
    """Generate a hypothetical enterprise B2B consulting scenario planning problem."""
    domain_hint = f" specifically in the {domain} sector" if domain else ""
    complexity_desc = {
        "low": "a focused 2-3 option decision with clear trade-offs",
        "medium": "a moderately complex multi-stakeholder decision with 4-5 strategic options",
        "high": "a highly complex, cross-functional strategic decision with 5-7 competing alternatives and significant uncertainty",
    }.get(complexity, "a moderately complex decision")

    prompt = f"""Generate a realistic, specific hypothetical enterprise B2B scenario planning and decision-making problem{domain_hint} — the kind a Big Four consulting firm (McKinsey, BCG, Deloitte, PwC-equivalent) would lead for a Fortune 500 client. It should be {complexity_desc}.

Make it grounded in real-world business dynamics: include industry context, stakeholder tensions, financial constraints, regulatory considerations, and a clear success definition.

Respond with ONLY a JSON object (no other text):
{{
  "title": "Concise experiment title (max 100 chars)",
  "description": "Single paragraph overview of the business problem and decision at stake",
  "use_case_details": "Detailed 3-5 paragraph description: business context, decision to be made, key constraints, stakeholder interests, evaluation criteria themes, and what a successful outcome looks like",
  "suggested_factor_themes": ["5-7 evaluation criterion themes most relevant to this problem"],
  "suggested_option_themes": ["4-6 strategic option themes to consider"]
}}"""

    try:
        response = await _call_llm(prompt)
        result = _extract_json(response)
        if isinstance(result, dict) and "title" in result and "use_case_details" in result:
            return result
        raise ValueError("Invalid response structure")
    except Exception as e:
        logger.warning(f"LLM failed for generate_use_case_scenario: {e}. Using fallback.")
        return _fallback_use_case()


async def generate_factors_and_options(
    use_case: str,
    num_factors: int = 5,
    num_options: int = 5,
    domain: Optional[str] = None,
    risk_tolerance: Optional[str] = None,
    decision_type: Optional[str] = None,
) -> dict:
    """Generate factors and options for a use case using LLM."""
    context_parts = []
    if domain:
        context_parts.append(f"Industry/domain: {domain}")
    if risk_tolerance:
        context_parts.append(f"Risk tolerance: {risk_tolerance}")
    if decision_type:
        context_parts.append(f"Decision type: {decision_type}")
    context_str = ("\nAdditional context: " + "; ".join(context_parts)) if context_parts else ""

    prompt = f"""You are a decision analysis expert. Given this use case, generate exactly {num_factors} evaluation factors/criteria and exactly {num_options} decision options/alternatives.{context_str}

Use Case: {use_case}

Requirements:
- Factors should be specific, measurable criteria relevant to this exact problem
- Options should be concrete, distinct strategic alternatives (not generic "Option A")
- Descriptions should be concise but informative (1-2 sentences)

Respond with ONLY a JSON object:
{{
  "factors": [{{"name": "Factor Name", "description": "What this factor measures and why it matters"}}],
  "options": [{{"name": "Specific Option Name", "description": "Brief description of this strategic alternative"}}]
}}

Generate exactly {num_factors} factors and {num_options} options."""

    try:
        response = await _call_llm(prompt)
        result = _extract_json(response)
        if isinstance(result, dict) and "factors" in result and "options" in result:
            return {
                "factors": result["factors"][:num_factors],
                "options": result["options"][:num_options],
            }
        raise ValueError("Invalid response structure")
    except Exception as e:
        logger.warning(f"LLM failed for generate_factors_and_options: {e}. Using fallback.")
        return _fallback_factors_and_options(num_factors, num_options)


async def generate_auto_fill_weights(factors: list, options: list, use_case: str) -> dict:
    """Generate suggested pairwise comparison matrices using LLM."""
    factor_names = [f["name"] if isinstance(f, dict) else f for f in factors]
    option_names = [o["name"] if isinstance(o, dict) else o for o in options]
    n_f, n_o = len(factor_names), len(option_names)

    prompt = f"""You are an AHP expert. Generate pairwise comparison matrices for this decision problem.

Use Case: {use_case}
Factors: {json.dumps(factor_names)}
Options: {json.dumps(option_names)}

Rules:
- AHP 1-9 scale: 1=equal, 3=moderate, 5=strong, 7=very strong, 9=extreme importance
- Diagonal = 1; if [i][j]=x then [j][i]=1/x (use decimal, e.g. 0.333 for 1/3)
- Base judgments on the use case context

Generate a {n_f}×{n_f} factor matrix and one {n_o}×{n_o} option matrix per factor.

Respond with ONLY a JSON object:
{{
  "factor_comparison_matrix": [[1, ...]],
  "option_comparison_matrices": {{"{factor_names[0] if factor_names else 'F1'}": [[1, ...]]}}
}}"""

    try:
        response = await _call_llm(prompt)
        result = _extract_json(response)
        if isinstance(result, dict) and "factor_comparison_matrix" in result:
            return result
        raise ValueError("Invalid response structure")
    except Exception as e:
        logger.warning(f"LLM failed for generate_auto_fill_weights: {e}. Using fallback.")
        return _fallback_auto_fill(factors, options)


async def recommend_algorithms(use_case: str, factors: list, options: list) -> list:
    """Recommend decision algorithms — including domain-specific custom algorithms."""
    factor_names = [f["name"] if isinstance(f, dict) else f for f in factors]
    option_names = [o["name"] if isinstance(o, dict) else o for o in options]

    prompt = f"""You are a decision science expert. Recommend decision analysis algorithms for this problem.

Use Case: {use_case}
Factors ({len(factor_names)}): {json.dumps(factor_names)}
Options ({len(option_names)}): {json.dumps(option_names)}

You MUST include these four standard algorithms and mark which ones you recommend:
1. ahp - AHP (Analytic Hierarchy Process) with Eigenvalue method
2. topsis - TOPSIS
3. wsm - Weighted Sum Model
4. monte_carlo - Monte Carlo Simulation

ADDITIONALLY, suggest 1-2 domain-specific algorithms (e.g. VIKOR, ELECTRE, PROMETHEE, ANP, MAUT, SAW, DEA) that are particularly well-suited to this specific problem. Give them lowercase IDs (e.g. "vikor", "electre"). Mark is_custom: true for these.

Respond with ONLY a JSON array:
[
  {{
    "id": "ahp",
    "name": "AHP (Analytic Hierarchy Process)",
    "description": "Description tailored to this use case",
    "recommended": true,
    "reason": "Why this fits this specific problem",
    "is_custom": false
  }}
]"""

    try:
        response = await _call_llm(prompt)
        result = _extract_json(response)
        if isinstance(result, list) and len(result) >= 4:
            return result
        raise ValueError("Invalid response structure")
    except Exception as e:
        logger.warning(f"LLM failed for recommend_algorithms: {e}. Using fallback.")
        return _fallback_algorithms()


async def generate_decision_code(
    algorithm: str, scenario_data: dict, use_case: str
) -> str:
    """
    Generate executable Python code for the decision algorithm.

    Approach:
    - Raw matrix data is NEVER sent to the LLM.
    - _build_scenario_metadata() extracts compact metadata (names, shapes, stats).
    - _build_data_injection_code() creates a Python header with actual data.
    - LLM generates only the algorithm logic using pre-defined variable names.
    - Final code = data header + LLM algorithm logic.
    """
    metadata = _build_scenario_metadata(scenario_data)
    data_code = _build_data_injection_code(scenario_data)
    fallback_logic = _fallback_algorithm_logic(algorithm)

    algo_names = {
        "ahp": "AHP (Analytic Hierarchy Process) using the Eigenvalue method",
        "topsis": "TOPSIS (Technique for Order of Preference by Similarity to Ideal Solution)",
        "wsm": "Weighted Sum Model (WSM)",
        "monte_carlo": "Monte Carlo Simulation",
    }
    algo_display = algo_names.get(algorithm, algorithm.replace("_", " ").upper())

    prompt = f"""You are an expert Python programmer and decision scientist.
Implement the {algo_display} algorithm for this decision problem.

Decision Context: {use_case}

The following Python variables are ALREADY DEFINED (do NOT redefine or import them):
  factor_names  = {metadata["factor_names"]}   ({metadata["num_factors"]} factors)
  option_names  = {metadata["option_names"]}   ({metadata["num_options"]} options)
  factor_matrix = numpy array, shape {metadata["factor_matrix_info"].get("shape","N×N")}, AHP reciprocal scale
  option_matrices_raw = dict: factor_name → numpy-compatible list, shape {metadata["num_options"]}×{metadata["num_options"]}
  n_factors, n_options = pre-computed integers
  numpy as np, math, random, statistics are imported
  _json_dumps(obj) is available — use this instead of json.dumps to safely serialize NumPy types

DO NOT write imports. DO NOT redefine factor_names, option_names, factor_matrix, option_matrices_raw, n_factors, n_options, _json_dumps.

Implement the full {algo_display} algorithm:
1. Print step-by-step computation with "-"*40 section dividers
2. Compute rankings — handle division-by-zero and zero-score edge cases
3. Include stacked_bar chart data showing each factor's contribution to each option's total score
4. At the very end output: print("RESULT_JSON:" + _json_dumps(results))
5. Results must contain:
   - rankings: [{{rank, option, score}}]
   - factor_weights: [{{factor, weight}}]
   - chart_data.bar_chart, chart_data.radar_chart, chart_data.stacked_bar
   - summary: brief recommendation text

Generate ONLY the algorithm implementation (no imports, no data definitions). Start directly with print statements."""

    # Standard algorithms have reliable, tested fallback implementations.
    # Small LLMs often generate code that passes basic validation but contains
    # subtle bugs (wrong shapes, index errors). Always use fallback for these.
    _STANDARD_ALGOS = {"ahp", "topsis", "wsm", "monte_carlo", "vikor"}
    if algorithm.lower() in _STANDARD_ALGOS:
        return data_code + fallback_logic

    # For custom / domain-specific algorithms, use LLM-generated code.
    try:
        response = await _call_llm(prompt)
        logic_code = _extract_code(response)
        has_result = bool(re.search(r'^print.*RESULT_JSON:', logic_code, re.MULTILINE))
        if has_result and len(logic_code.strip()) > 50:
            return data_code + logic_code
        logger.warning("LLM code validation failed — using fallback algorithm logic.")
    except Exception as e:
        logger.warning(f"LLM failed for generate_decision_code ({algorithm}): {e}. Using fallback.")

    return data_code + fallback_logic
