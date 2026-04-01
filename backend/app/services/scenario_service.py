"""Service for computing scenario weighted scores and AHP analysis."""

import numpy as np
from typing import Any


def compute_weighted_scores(
    factors: list,
    options: list,
    factor_matrix: list[list[float]],
    option_matrices: dict[str, list[list[float]]],
) -> dict[str, Any]:
    """
    Compute AHP weighted scores from pairwise comparison matrices.
    Returns factor weights, option priorities, final scores, rankings, and chart data.
    """
    factor_names = [f["name"] if isinstance(f, dict) else f for f in factors]
    option_names = [o["name"] if isinstance(o, dict) else o for o in options]
    n_factors = len(factor_names)
    n_options = len(option_names)

    # Factor weights via normalised column sum (AHP approximation)
    fm = np.array(factor_matrix, dtype=float)
    col_sums = fm.sum(axis=0)
    col_sums = np.where(col_sums == 0, 1, col_sums)
    factor_weights = (fm / col_sums).mean(axis=1)

    consistency_ratio = _compute_consistency_ratio(fm)

    # Option priorities per factor
    option_scores = np.zeros((n_options, n_factors))
    for j, fname in enumerate(factor_names):
        if fname in option_matrices and option_matrices[fname]:
            om = np.array(option_matrices[fname], dtype=float)
            cs = om.sum(axis=0)
            cs = np.where(cs == 0, 1, cs)
            priorities = (om / cs).mean(axis=1)
            priorities = np.maximum(priorities, 1e-9)
            priorities /= priorities.sum()
            option_scores[:, j] = priorities
        else:
            option_scores[:, j] = 1.0 / n_options

    # Final composite scores
    final_scores = option_scores @ factor_weights
    ranked_indices = list(np.argsort(-final_scores))
    rankings = [
        {"rank": r + 1, "option": option_names[i], "score": round(float(final_scores[i]), 4)}
        for r, i in enumerate(ranked_indices)
    ]

    # ── Chart data ────────────────────────────────────────────────────────────

    # Bar chart (ranked order)
    bar_labels = [option_names[i] for i in ranked_indices]
    bar_values = [round(float(final_scores[i]), 4) for i in ranked_indices]

    # Radar chart
    radar_datasets = [
        {
            "label": option_names[i],
            "values": [round(float(option_scores[i, j]), 4) for j in range(n_factors)],
        }
        for i in range(n_options)
    ]

    # Heatmap: options × factors
    heatmap_values = [
        [round(float(option_scores[i, j]), 4) for j in range(n_factors)]
        for i in range(n_options)
    ]

    # Stacked bar: factor contributions (option_score × factor_weight per factor)
    contributions: dict[str, list[float]] = {}
    for j, fname in enumerate(factor_names):
        contributions[fname] = [
            round(float(option_scores[i, j] * factor_weights[j]), 4)
            for i in range(n_options)
        ]

    # Pie / donut: factor weights
    factor_weight_pie = [
        {"name": factor_names[i], "value": round(float(factor_weights[i]), 4)}
        for i in range(n_factors)
    ]

    return {
        "factor_weights": {
            factor_names[i]: round(float(factor_weights[i]), 4) for i in range(n_factors)
        },
        "option_scores": {
            option_names[i]: {
                factor_names[j]: round(float(option_scores[i, j]), 4)
                for j in range(n_factors)
            }
            for i in range(n_options)
        },
        "final_scores": {
            option_names[i]: round(float(final_scores[i]), 4) for i in range(n_options)
        },
        "rankings": rankings,
        "consistency_ratio": consistency_ratio,
        "chart_data": {
            "bar_chart": {"labels": bar_labels, "values": bar_values},
            "radar_chart": {"labels": factor_names, "datasets": radar_datasets},
            "heatmap": {
                "rows": option_names,
                "columns": factor_names,
                "values": heatmap_values,
            },
            "stacked_bar": {
                "options": option_names,
                "factors": factor_names,
                "contributions": contributions,
            },
            "factor_pie": factor_weight_pie,
        },
    }


def _compute_consistency_ratio(matrix: np.ndarray) -> float | None:
    """Compute the AHP consistency ratio for a pairwise comparison matrix."""
    try:
        n = matrix.shape[0]
        if n < 2:
            return 0.0
        eigenvalues, _ = np.linalg.eig(matrix)
        max_eigenvalue = float(np.real(np.max(eigenvalues)))
        ci = (max_eigenvalue - n) / (n - 1)
        ri_table = {1: 0, 2: 0, 3: 0.58, 4: 0.90, 5: 1.12, 6: 1.24, 7: 1.32, 8: 1.41, 9: 1.45, 10: 1.49}
        ri = ri_table.get(n, 1.49)
        cr = float(ci / ri) if ri > 0 else 0.0
        return round(cr, 4)
    except Exception:
        return None


def initialize_matrix(size: int) -> list[list[float]]:
    """Initialize an identity pairwise comparison matrix."""
    return [[1.0 if i == j else 0.0 for j in range(size)] for i in range(size)]
