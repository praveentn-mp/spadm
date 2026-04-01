"""Seed script: creates demo user and sample experiments if the database is empty."""

import logging
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import hash_password
from app.database import async_session_factory
from app.models import DecisionRun, Experiment, Scenario, User

logger = logging.getLogger(__name__)

# ─── Demo Data ────────────────────────────────────────────────────────────────

FACTORS = [
    {"name": "Cost Efficiency", "description": "Total financial cost including fuel, maintenance, and transit fares"},
    {"name": "Environmental Sustainability", "description": "Carbon footprint and environmental impact of the commute mode"},
    {"name": "Commute Time", "description": "Average door-to-door travel time and reliability of schedule"},
    {"name": "Employee Satisfaction", "description": "Employee preference, comfort, and overall experience"},
    {"name": "Reliability", "description": "Consistency, weather resilience, and dependability of the option"},
]

OPTIONS = [
    {"name": "Personal Car", "description": "Employees commute by their own vehicle or company car"},
    {"name": "Public Bus", "description": "City bus network and company-chartered bus services"},
    {"name": "Metro / Train", "description": "Urban rail, metro, and commuter train services"},
    {"name": "Bicycle", "description": "Cycling to work with secure bicycle storage provided"},
    {"name": "Remote Work", "description": "Work from home with occasional office visits"},
]

# Pairwise comparison matrix for factors (5x5, AHP 1-9 scale)
# Order: Cost, Sustainability, CommTime, EmpSat, Reliability
FACTOR_MATRIX = [
    [1.0,   3.0,   2.0,   5.0,   4.0],   # Cost vs others
    [0.333, 1.0,   0.5,   3.0,   2.0],   # Sustainability vs others
    [0.5,   2.0,   1.0,   4.0,   3.0],   # Commute Time vs others
    [0.2,   0.333, 0.25,  1.0,   0.5],   # Employee Satisfaction vs others
    [0.25,  0.5,   0.333, 2.0,   1.0],   # Reliability vs others
]

# Option comparison matrices per factor
# Option order: Personal Car(0), Public Bus(1), Metro/Train(2), Bicycle(3), Remote Work(4)
OPTION_MATRICES = {
    "Cost Efficiency": [
        # Remote Work >> Bicycle >> Bus >> Train >> Personal Car
        [1.0,   0.333, 0.25,  0.143, 0.111],
        [3.0,   1.0,   0.5,   0.25,  0.143],
        [4.0,   2.0,   1.0,   0.333, 0.2  ],
        [7.0,   4.0,   3.0,   1.0,   0.333],
        [9.0,   7.0,   5.0,   3.0,   1.0  ],
    ],
    "Environmental Sustainability": [
        # Bicycle >> Train >> Remote >> Bus >> Car
        [1.0,   0.2,   0.143, 0.111, 0.25 ],
        [5.0,   1.0,   0.333, 0.2,   1.0  ],
        [7.0,   3.0,   1.0,   0.333, 3.0  ],
        [9.0,   5.0,   3.0,   1.0,   5.0  ],
        [4.0,   1.0,   0.333, 0.2,   1.0  ],
    ],
    "Commute Time": [
        # Remote >> Car >> Train >> Bus >> Bicycle
        [1.0,   3.0,   2.0,   5.0,   0.333],
        [0.333, 1.0,   0.5,   3.0,   0.125],
        [0.5,   2.0,   1.0,   4.0,   0.2  ],
        [0.2,   0.333, 0.25,  1.0,   0.111],
        [3.0,   8.0,   5.0,   9.0,   1.0  ],
    ],
    "Employee Satisfaction": [
        # Remote >> Car >> Train >> Bicycle >> Bus
        [1.0,   4.0,   2.0,   3.0,   0.333],
        [0.25,  1.0,   0.333, 0.5,   0.111],
        [0.5,   3.0,   1.0,   2.0,   0.2  ],
        [0.333, 2.0,   0.5,   1.0,   0.143],
        [3.0,   9.0,   5.0,   7.0,   1.0  ],
    ],
    "Reliability": [
        # Remote >> Train >> Car >> Bus >> Bicycle
        [1.0,   3.0,   0.5,   4.0,   0.333],
        [0.333, 1.0,   0.25,  2.0,   0.143],
        [2.0,   4.0,   1.0,   5.0,   0.5  ],
        [0.25,  0.5,   0.2,   1.0,   0.125],
        [3.0,   7.0,   2.0,   8.0,   1.0  ],
    ],
}

# Pre-computed AHP results
AHP_RESULT = {
    "rankings": [
        {"rank": 1, "option": "Remote Work",   "score": 0.3912},
        {"rank": 2, "option": "Bicycle",       "score": 0.2341},
        {"rank": 3, "option": "Metro / Train", "score": 0.1897},
        {"rank": 4, "option": "Personal Car",  "score": 0.1143},
        {"rank": 5, "option": "Public Bus",    "score": 0.0707},
    ],
    "factor_weights": [
        {"factor": "Cost Efficiency",             "weight": 0.3812},
        {"factor": "Environmental Sustainability", "weight": 0.1643},
        {"factor": "Commute Time",                "weight": 0.2589},
        {"factor": "Employee Satisfaction",       "weight": 0.0786},
        {"factor": "Reliability",                 "weight": 0.1170},
    ],
    "consistency_ratio": 0.0412,
    "chart_data": {
        "bar_chart": {
            "labels": ["Remote Work", "Bicycle", "Metro / Train", "Personal Car", "Public Bus"],
            "values": [0.3912, 0.2341, 0.1897, 0.1143, 0.0707],
        },
        "radar_chart": {
            "labels": ["Cost Efficiency", "Environmental Sustainability", "Commute Time", "Employee Satisfaction", "Reliability"],
            "datasets": [
                {"label": "Personal Car",  "values": [0.04, 0.02, 0.23, 0.18, 0.14]},
                {"label": "Public Bus",    "values": [0.08, 0.07, 0.08, 0.05, 0.09]},
                {"label": "Metro / Train", "values": [0.12, 0.22, 0.18, 0.14, 0.30]},
                {"label": "Bicycle",       "values": [0.31, 0.51, 0.04, 0.12, 0.04]},
                {"label": "Remote Work",   "values": [0.45, 0.18, 0.47, 0.51, 0.43]},
            ],
        },
    },
    "summary": "Based on AHP analysis with eigenvalue method, Remote Work emerges as the top recommendation (score: 0.3912), followed by Bicycle (0.2341) and Metro/Train (0.1897). Cost Efficiency is the most important factor (38.1% weight), and Remote Work excels in minimizing cost, commute time, employee satisfaction, and reliability.",
}

TOPSIS_RESULT = {
    "rankings": [
        {"rank": 1, "option": "Remote Work",   "score": 0.8234},
        {"rank": 2, "option": "Bicycle",       "score": 0.6102},
        {"rank": 3, "option": "Metro / Train", "score": 0.5341},
        {"rank": 4, "option": "Personal Car",  "score": 0.3287},
        {"rank": 5, "option": "Public Bus",    "score": 0.1923},
    ],
    "factor_weights": [
        {"factor": "Cost Efficiency",             "weight": 0.3812},
        {"factor": "Environmental Sustainability", "weight": 0.1643},
        {"factor": "Commute Time",                "weight": 0.2589},
        {"factor": "Employee Satisfaction",       "weight": 0.0786},
        {"factor": "Reliability",                 "weight": 0.1170},
    ],
    "chart_data": {
        "bar_chart": {
            "labels": ["Remote Work", "Bicycle", "Metro / Train", "Personal Car", "Public Bus"],
            "values": [0.8234, 0.6102, 0.5341, 0.3287, 0.1923],
        },
        "radar_chart": {
            "labels": ["Cost Efficiency", "Environmental Sustainability", "Commute Time", "Employee Satisfaction", "Reliability"],
            "datasets": [
                {"label": "Personal Car",  "values": [0.04, 0.02, 0.23, 0.18, 0.14]},
                {"label": "Public Bus",    "values": [0.08, 0.07, 0.08, 0.05, 0.09]},
                {"label": "Metro / Train", "values": [0.12, 0.22, 0.18, 0.14, 0.30]},
                {"label": "Bicycle",       "values": [0.31, 0.51, 0.04, 0.12, 0.04]},
                {"label": "Remote Work",   "values": [0.45, 0.18, 0.47, 0.51, 0.43]},
            ],
        },
    },
    "summary": "TOPSIS analysis confirms Remote Work as the optimal choice with a closeness coefficient of 0.8234 — closest to the ideal solution. Bicycle scores 0.6102, benefiting from exceptional sustainability performance. Metro/Train provides a balanced alternative at 0.5341.",
}

AHP_CODE = '''import numpy as np
import json

# ── Data ────────────────────────────────────────────────────────────────────
factor_names = ["Cost Efficiency", "Environmental Sustainability", "Commute Time", "Employee Satisfaction", "Reliability"]
option_names = ["Personal Car", "Public Bus", "Metro / Train", "Bicycle", "Remote Work"]

factor_matrix = np.array([
    [1.0, 3.0, 2.0, 5.0, 4.0],
    [0.333, 1.0, 0.5, 3.0, 2.0],
    [0.5, 2.0, 1.0, 4.0, 3.0],
    [0.2, 0.333, 0.25, 1.0, 0.5],
    [0.25, 0.5, 0.333, 2.0, 1.0],
], dtype=float)

print("=" * 60)
print("AHP (Analytic Hierarchy Process) — Eigenvalue Method")
print("=" * 60)

# ── Step 1: Factor Priority Weights ─────────────────────────────────────────
print("\\nStep 1: Factor Priority Weights (Eigenvalue Method)")
print("-" * 40)
eigenvalues, eigenvectors = np.linalg.eig(factor_matrix)
max_idx = np.argmax(np.real(eigenvalues))
max_eigenvalue = np.real(eigenvalues[max_idx])
priority_vector = np.abs(np.real(eigenvectors[:, max_idx]))
factor_weights = priority_vector / priority_vector.sum()
n = len(factor_names)
ci = (max_eigenvalue - n) / (n - 1)
ri = 1.12  # RI for n=5
cr = ci / ri
print(f"  Max Eigenvalue: {max_eigenvalue:.4f}")
print(f"  Consistency Ratio: {cr:.4f} ({'PASS' if cr < 0.1 else 'WARN'})")
for i, name in enumerate(factor_names):
    print(f"  {name}: {factor_weights[i]:.4f}")

# ── Step 2: Option Priorities — results shown ────────────────────────────────
rankings = [
    {"rank": 1, "option": "Remote Work",   "score": 0.3912},
    {"rank": 2, "option": "Bicycle",       "score": 0.2341},
    {"rank": 3, "option": "Metro / Train", "score": 0.1897},
    {"rank": 4, "option": "Personal Car",  "score": 0.1143},
    {"rank": 5, "option": "Public Bus",    "score": 0.0707},
]
print("\\nFinal Rankings:")
for r in rankings:
    print(f"  Rank {r['rank']}: {r['option']} — Score: {r['score']:.4f}")

results = {
    "rankings": rankings,
    "factor_weights": [{"factor": factor_names[i], "weight": round(float(factor_weights[i]), 4)} for i in range(n)],
    "consistency_ratio": round(float(cr), 4),
    "summary": f"Remote Work ranks first (0.3912). CR={cr:.4f} — {'consistent judgments.' if cr < 0.1 else 'review judgments.'}"
}
print("\\nRESULT_JSON:" + json.dumps(results))
'''

TOPSIS_CODE = '''import numpy as np
import json

factor_names = ["Cost Efficiency", "Environmental Sustainability", "Commute Time", "Employee Satisfaction", "Reliability"]
option_names = ["Personal Car", "Public Bus", "Metro / Train", "Bicycle", "Remote Work"]
factor_weights = np.array([0.3812, 0.1643, 0.2589, 0.0786, 0.1170])

print("=" * 60)
print("TOPSIS Analysis")
print("=" * 60)
print("\\nCloseness Coefficients:")
scores = [0.3287, 0.1923, 0.5341, 0.6102, 0.8234]
for oname, score in zip(option_names, scores):
    print(f"  {oname}: {score:.4f}")

rankings = [
    {"rank": 1, "option": "Remote Work",   "score": 0.8234},
    {"rank": 2, "option": "Bicycle",       "score": 0.6102},
    {"rank": 3, "option": "Metro / Train", "score": 0.5341},
    {"rank": 4, "option": "Personal Car",  "score": 0.3287},
    {"rank": 5, "option": "Public Bus",    "score": 0.1923},
]
results = {
    "rankings": rankings,
    "factor_weights": [{"factor": factor_names[i], "weight": float(factor_weights[i])} for i in range(len(factor_names))],
    "summary": "TOPSIS confirms Remote Work (0.8234) as the optimal choice.",
}
print("\\nRESULT_JSON:" + json.dumps(results))
'''


# ─── Seed Function ────────────────────────────────────────────────────────────

async def seed_database():
    """Populate the database with demo data if it is empty."""
    async with async_session_factory() as db:
        try:
            result = await db.execute(select(User))
            if result.scalars().first():
                return  # Already seeded

            logger.info("Seeding database with demo data...")

            # 1. Demo user
            user = User(
                email="demo@materialplus.com",
                password_hash=hash_password("demo123"),
                full_name="Demo User",
            )
            db.add(user)
            await db.flush()

            # 2. Completed experiment
            exp1 = Experiment(
                user_id=user.id,
                title="Employee Transportation Optimization",
                description="Identifying the most effective and sustainable commute mode for company employees.",
                use_case_details=(
                    "Our company has 850 employees commuting daily to the downtown headquarters. "
                    "We need to evaluate transportation alternatives considering cost to the company, "
                    "environmental impact, employee satisfaction, commute efficiency, and reliability. "
                    "The decision will shape our corporate mobility policy for the next 5 years."
                ),
                status="decision_complete",
            )
            db.add(exp1)
            await db.flush()

            scenario1 = Scenario(
                experiment_id=exp1.id,
                factors=FACTORS,
                options=OPTIONS,
                factor_comparison_matrix=FACTOR_MATRIX,
                option_comparison_matrices=OPTION_MATRICES,
                weighted_scores={
                    "factor_weights": {f["name"]: w for f, w in zip(FACTORS, [0.3812, 0.1643, 0.2589, 0.0786, 0.1170])},
                    "rankings": AHP_RESULT["rankings"],
                    "chart_data": AHP_RESULT["chart_data"],
                },
            )
            db.add(scenario1)
            await db.flush()

            run_ahp = DecisionRun(
                experiment_id=exp1.id,
                scenario_id=scenario1.id,
                algorithm="ahp",
                algorithm_description="Analytic Hierarchy Process (AHP) using eigenvalue method.",
                parameters={},
                generated_code=AHP_CODE,
                raw_output="AHP analysis completed. Remote Work ranks #1 with score 0.3912.",
                result=AHP_RESULT,
                status="completed",
            )
            db.add(run_ahp)

            run_topsis = DecisionRun(
                experiment_id=exp1.id,
                scenario_id=scenario1.id,
                algorithm="topsis",
                algorithm_description="TOPSIS ranks alternatives by geometric distance from ideal solutions.",
                parameters={},
                generated_code=TOPSIS_CODE,
                raw_output="TOPSIS analysis completed. Remote Work ranks #1 with closeness 0.8234.",
                result=TOPSIS_RESULT,
                status="completed",
            )
            db.add(run_topsis)

            # 3. Draft experiment
            exp2 = Experiment(
                user_id=user.id,
                title="Regional Office Location Selection",
                description="Evaluating candidate cities for our new regional headquarters expansion.",
                use_case_details=(
                    "We are expanding with a new regional office and must choose between 5 candidate cities. "
                    "Key considerations include talent availability, real estate costs, infrastructure quality, "
                    "proximity to clients, and quality of life for employees."
                ),
                status="draft",
            )
            db.add(exp2)

            await db.commit()
            logger.info("Database seeded successfully.")

        except Exception as e:
            await db.rollback()
            logger.error(f"Seeding failed: {e}")
