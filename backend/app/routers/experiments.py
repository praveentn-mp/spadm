"""Experiments router: CRUD, LLM analysis, scenario planning, decision making."""

import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import get_current_user
from app.database import get_db
from app.models import DecisionRun, Experiment, Scenario, User
from app.schemas import (
    AlgorithmInfo,
    AlgorithmListResponse,
    AutoFillResponse,
    DecisionRunCreate,
    DecisionRunResponse,
    ExperimentCreate,
    ExperimentListItem,
    ExperimentResponse,
    ExperimentUpdate,
    ExportData,
    FactorsAndOptions,
    GenerateCodeResponse,
    GenerateUseCaseBody,
    GenerateUseCaseResponse,
    ScenarioCreate,
    ScenarioResponse,
)
from app.services import execution_service, llm_service, scenario_service

router = APIRouter()


# ─── Helpers ──────────────────────────────────────────────────────────────────

async def _get_experiment_or_404(
    experiment_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession
) -> Experiment:
    result = await db.execute(
        select(Experiment)
        .where(Experiment.id == experiment_id, Experiment.user_id == user_id)
        .options(
            selectinload(Experiment.scenarios),
            selectinload(Experiment.decision_runs),
        )
    )
    exp = result.scalar_one_or_none()
    if not exp:
        raise HTTPException(status_code=404, detail="Experiment not found.")
    return exp


def _latest_scenario(experiment: Experiment) -> Optional[Scenario]:
    if experiment.scenarios:
        return sorted(experiment.scenarios, key=lambda s: s.created_at, reverse=True)[0]
    return None


def _exp_to_response(exp: Experiment) -> ExperimentResponse:
    scenario = _latest_scenario(exp)
    return ExperimentResponse(
        id=exp.id,
        user_id=exp.user_id,
        title=exp.title,
        description=exp.description,
        use_case_details=exp.use_case_details,
        status=exp.status,
        config=exp.config,
        created_at=exp.created_at,
        updated_at=exp.updated_at,
        scenario=ScenarioResponse.model_validate(scenario) if scenario else None,
        decision_runs=[DecisionRunResponse.model_validate(r) for r in exp.decision_runs],
    )


async def _get_and_return(
    experiment_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession
) -> ExperimentResponse:
    exp = await _get_experiment_or_404(experiment_id, user_id, db)
    return _exp_to_response(exp)


# ─── CRUD ─────────────────────────────────────────────────────────────────────

@router.get("", response_model=list[ExperimentListItem])
async def list_experiments(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Experiment)
        .where(Experiment.user_id == current_user.id)
        .order_by(Experiment.updated_at.desc())
    )
    experiments = result.scalars().all()
    return [ExperimentListItem.model_validate(e) for e in experiments]


@router.post("", response_model=ExperimentResponse, status_code=status.HTTP_201_CREATED)
async def create_experiment(
    payload: ExperimentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    exp = Experiment(
        user_id=current_user.id,
        title=payload.title,
        description=payload.description,
        use_case_details=payload.use_case_details,
        status="draft",
        config=payload.config.model_dump() if payload.config else None,
    )
    db.add(exp)
    await db.flush()
    await db.refresh(exp)
    return await _get_and_return(exp.id, current_user.id, db)


@router.get("/{experiment_id}", response_model=ExperimentResponse)
async def get_experiment(
    experiment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)
    return _exp_to_response(exp)


@router.put("/{experiment_id}", response_model=ExperimentResponse)
async def update_experiment(
    experiment_id: uuid.UUID,
    payload: ExperimentUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)
    update_data = payload.model_dump(exclude_none=True)
    if "config" in update_data and isinstance(update_data["config"], dict):
        exp.config = update_data.pop("config")
    for field, value in update_data.items():
        setattr(exp, field, value)
    await db.flush()
    return _exp_to_response(exp)


@router.delete("/{experiment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_experiment(
    experiment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)
    await db.delete(exp)


# ─── AI: Generate Scenario Use Case ───────────────────────────────────────────

@router.post("/generate-use-case", response_model=GenerateUseCaseResponse)
async def generate_use_case(
    body: GenerateUseCaseBody,
    _current_user: User = Depends(get_current_user),
):
    """Ask LLM to generate a hypothetical enterprise B2B consulting scenario problem."""
    result = await llm_service.generate_use_case_scenario(
        domain=body.domain,
        complexity=body.complexity,
    )
    return GenerateUseCaseResponse(**result)


# ─── LLM: Generate Factors & Options ─────────────────────────────────────────

class GenerateFactorsBody(BaseModel):
    num_factors: int = 5
    num_options: int = 5
    domain: Optional[str] = None
    risk_tolerance: Optional[str] = None
    decision_type: Optional[str] = None


@router.post("/{experiment_id}/generate-factors", response_model=FactorsAndOptions)
async def generate_factors(
    experiment_id: uuid.UUID,
    body: GenerateFactorsBody,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Use LLM to generate relevant factors and options and persist them in a draft scenario."""
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)
    use_case = exp.use_case_details or exp.description or exp.title

    result = await llm_service.generate_factors_and_options(
        use_case=use_case,
        num_factors=body.num_factors,
        num_options=body.num_options,
        domain=body.domain,
        risk_tolerance=body.risk_tolerance,
        decision_type=body.decision_type,
    )

    # Persist factors/options in a draft scenario so they survive page refresh
    existing = _latest_scenario(exp)
    if existing:
        existing.factors = result["factors"]
        existing.options = result["options"]
        # Clear matrices if factors/options changed
        existing.factor_comparison_matrix = None
        existing.option_comparison_matrices = None
        existing.weighted_scores = None
    else:
        draft_scenario = Scenario(
            experiment_id=experiment_id,
            factors=result["factors"],
            options=result["options"],
        )
        db.add(draft_scenario)

    exp.status = "factors_generated"
    # Persist config from body if provided
    cfg = {}
    if body.num_factors:
        cfg["num_factors"] = body.num_factors
    if body.num_options:
        cfg["num_options"] = body.num_options
    if body.domain:
        cfg["domain"] = body.domain
    if body.risk_tolerance:
        cfg["risk_tolerance"] = body.risk_tolerance
    if body.decision_type:
        cfg["decision_type"] = body.decision_type
    if cfg:
        exp.config = {**(exp.config or {}), **cfg}

    await db.flush()
    return FactorsAndOptions(**result)


# ─── Scenario: Save & Compute ─────────────────────────────────────────────────

@router.put("/{experiment_id}/scenario", response_model=ScenarioResponse)
async def save_scenario(
    experiment_id: uuid.UUID,
    payload: ScenarioCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Save/update the scenario (matrices) and compute weighted scores."""
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)

    weighted_scores = None
    if payload.factor_comparison_matrix and payload.option_comparison_matrices:
        try:
            weighted_scores = scenario_service.compute_weighted_scores(
                factors=[f.model_dump() for f in payload.factors],
                options=[o.model_dump() for o in payload.options],
                factor_matrix=payload.factor_comparison_matrix,
                option_matrices=payload.option_comparison_matrices,
            )
        except Exception:
            weighted_scores = None

    existing = _latest_scenario(exp)
    if existing:
        existing.factors = [f.model_dump() for f in payload.factors]
        existing.options = [o.model_dump() for o in payload.options]
        existing.factor_comparison_matrix = payload.factor_comparison_matrix
        existing.option_comparison_matrices = payload.option_comparison_matrices
        existing.weighted_scores = weighted_scores
        scen = existing
    else:
        scen = Scenario(
            experiment_id=experiment_id,
            factors=[f.model_dump() for f in payload.factors],
            options=[o.model_dump() for o in payload.options],
            factor_comparison_matrix=payload.factor_comparison_matrix,
            option_comparison_matrices=payload.option_comparison_matrices,
            weighted_scores=weighted_scores,
        )
        db.add(scen)

    if weighted_scores:
        exp.status = "planning_complete"
    await db.flush()
    await db.refresh(scen)
    return ScenarioResponse.model_validate(scen)


# ─── Auto-Fill Weights ────────────────────────────────────────────────────────

class AutoFillBody(BaseModel):
    factors: list[dict[str, Any]]
    options: list[dict[str, Any]]


@router.post("/{experiment_id}/auto-fill-weights", response_model=AutoFillResponse)
async def auto_fill_weights(
    experiment_id: uuid.UUID,
    body: AutoFillBody,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)
    use_case = exp.use_case_details or exp.description or exp.title

    result = await llm_service.generate_auto_fill_weights(
        factors=body.factors,
        options=body.options,
        use_case=use_case,
    )
    return AutoFillResponse(
        factor_comparison_matrix=result["factor_comparison_matrix"],
        option_comparison_matrices=result["option_comparison_matrices"],
    )


# ─── Algorithms ───────────────────────────────────────────────────────────────

@router.get("/{experiment_id}/algorithms", response_model=AlgorithmListResponse)
async def get_algorithms(
    experiment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get recommended (and domain-specific) decision algorithms via LLM."""
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)
    use_case = exp.use_case_details or exp.description or exp.title
    scenario = _latest_scenario(exp)
    factors = scenario.factors if scenario else []
    options = scenario.options if scenario else []

    algorithms_raw = await llm_service.recommend_algorithms(
        use_case=use_case, factors=factors, options=options
    )
    algorithms = [AlgorithmInfo(**{**a, "is_custom": a.get("is_custom", False)}) for a in algorithms_raw]
    return AlgorithmListResponse(algorithms=algorithms)


# ─── Decision Runs ────────────────────────────────────────────────────────────

@router.post("/{experiment_id}/generate-code", response_model=GenerateCodeResponse)
async def generate_code_preview(
    experiment_id: uuid.UUID,
    payload: DecisionRunCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate decision algorithm code via LLM (preview only — does NOT execute or save)."""
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)
    scenario = _latest_scenario(exp)

    if not scenario:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No scenario saved. Complete the scenario planning step first.",
        )

    scenario_data: dict[str, Any] = {
        "factors": scenario.factors or [],
        "options": scenario.options or [],
        "factor_comparison_matrix": scenario.factor_comparison_matrix or [],
        "option_comparison_matrices": scenario.option_comparison_matrices or {},
    }

    generated_code = await llm_service.generate_decision_code(
        algorithm=payload.algorithm,
        scenario_data=scenario_data,
        use_case=exp.use_case_details or exp.description or exp.title,
    )

    return GenerateCodeResponse(
        algorithm=payload.algorithm,
        algorithm_name=payload.algorithm.replace("_", " ").upper(),
        code=generated_code,
    )


@router.post("/{experiment_id}/decision-runs", response_model=DecisionRunResponse)
async def run_decision(
    experiment_id: uuid.UUID,
    payload: DecisionRunCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate code, execute the decision algorithm, and store results."""
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)
    scenario = _latest_scenario(exp)

    if not scenario:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No scenario saved. Complete the scenario planning step first.",
        )

    scenario_data: dict[str, Any] = {
        "factors": scenario.factors or [],
        "options": scenario.options or [],
        "factor_comparison_matrix": scenario.factor_comparison_matrix or [],
        "option_comparison_matrices": scenario.option_comparison_matrices or {},
    }
    use_case = exp.use_case_details or exp.description or exp.title

    generated_code = payload.code or await llm_service.generate_decision_code(
        algorithm=payload.algorithm,
        scenario_data=scenario_data,
        use_case=use_case,
    )

    exec_result = execution_service.execute_code(generated_code)

    algo_descriptions = {
        "ahp": "AHP (Analytic Hierarchy Process) using the Eigenvalue method to derive priority weights from pairwise comparison matrices.",
        "topsis": "TOPSIS ranks alternatives based on their geometric distance from the ideal best and ideal worst solutions.",
        "wsm": "Weighted Sum Model computes a weighted sum of performance scores for each alternative.",
        "monte_carlo": "Monte Carlo Simulation models uncertainty by running thousands of iterations to produce probability distributions.",
    }
    algo_description = algo_descriptions.get(
        payload.algorithm,
        f"{payload.algorithm.replace('_', ' ').title()} — custom decision algorithm.",
    )

    error_detail = exec_result.get("error")
    warnings = exec_result.get("warnings", [])
    if warnings:
        error_detail = (error_detail or "") + "\nWarnings: " + "; ".join(warnings)

    run = DecisionRun(
        experiment_id=experiment_id,
        scenario_id=scenario.id,
        algorithm=payload.algorithm,
        algorithm_description=algo_description,
        parameters=payload.parameters or {},
        generated_code=generated_code,
        raw_output=exec_result.get("stdout", ""),
        result=exec_result.get("result"),
        status="completed" if not exec_result.get("error") else "failed",
    )
    db.add(run)

    if not exec_result.get("error"):
        exp.status = "decision_complete"

    await db.flush()
    await db.refresh(run)

    run_response = DecisionRunResponse.model_validate(run)
    run_response.error_detail = error_detail
    return run_response


@router.get("/{experiment_id}/decision-runs", response_model=list[DecisionRunResponse])
async def list_decision_runs(
    experiment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _get_experiment_or_404(experiment_id, current_user.id, db)
    result = await db.execute(
        select(DecisionRun)
        .where(DecisionRun.experiment_id == experiment_id)
        .order_by(DecisionRun.created_at.desc())
    )
    runs = result.scalars().all()
    return [DecisionRunResponse.model_validate(r) for r in runs]


# ─── Export ───────────────────────────────────────────────────────────────────

@router.get("/{experiment_id}/export", response_model=ExportData)
async def export_experiment(
    experiment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Export the full experiment data as a structured JSON payload."""
    exp = await _get_experiment_or_404(experiment_id, current_user.id, db)
    scenario = _latest_scenario(exp)

    exp_dict = {
        "id": str(exp.id),
        "title": exp.title,
        "description": exp.description,
        "use_case_details": exp.use_case_details,
        "status": exp.status,
        "config": exp.config,
        "created_at": exp.created_at.isoformat(),
        "updated_at": exp.updated_at.isoformat(),
    }

    scenario_dict = None
    if scenario:
        scenario_dict = {
            "id": str(scenario.id),
            "factors": scenario.factors,
            "options": scenario.options,
            "factor_comparison_matrix": scenario.factor_comparison_matrix,
            "option_comparison_matrices": scenario.option_comparison_matrices,
            "weighted_scores": scenario.weighted_scores,
        }

    runs_list = [
        {
            "id": str(r.id),
            "algorithm": r.algorithm,
            "algorithm_description": r.algorithm_description,
            "status": r.status,
            "result": r.result,
            "generated_code": r.generated_code,
            "raw_output": r.raw_output,
            "created_at": r.created_at.isoformat(),
        }
        for r in sorted(exp.decision_runs, key=lambda r: r.created_at)
    ]

    return ExportData(
        experiment=exp_dict,
        scenario=scenario_dict,
        decision_runs=runs_list,
        exported_at=datetime.now(timezone.utc).isoformat(),
    )
