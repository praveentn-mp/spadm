"""Pydantic v2 schemas for request/response validation."""

import uuid
from datetime import datetime
from typing import Optional, Any
from pydantic import BaseModel, Field, ConfigDict


# ─── Auth Schemas ───────────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    """Schema for user registration."""
    email: str = Field(..., description="User email address", examples=["user@example.com"])
    password: str = Field(..., min_length=4, description="User password", examples=["password123"])
    full_name: str = Field(..., min_length=1, description="User full name", examples=["John Doe"])


class UserLogin(BaseModel):
    """Schema for user login."""
    email: str = Field(..., description="User email address", examples=["user@example.com"])
    password: str = Field(..., description="User password", examples=["password123"])


class UserResponse(BaseModel):
    """Schema for user response."""
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str
    created_at: datetime


class Token(BaseModel):
    """Schema for JWT token response."""
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# ─── Factor & Option Schemas ───────────────────────────────────────────────────

class FactorItem(BaseModel):
    """A single factor with name, description, and optional weight."""
    name: str = Field(..., description="Factor name")
    description: str = Field("", description="Factor description")
    weight: Optional[float] = Field(None, description="Factor weight (0-1)")


class OptionItem(BaseModel):
    """A single option/alternative."""
    name: str = Field(..., description="Option name")
    description: str = Field("", description="Option description")


class FactorsAndOptions(BaseModel):
    """LLM-generated factors and options for an experiment."""
    factors: list[FactorItem]
    options: list[OptionItem]


# ─── Experiment Config Schema ───────────────────────────────────────────────────

class ExperimentConfig(BaseModel):
    """User-configurable settings captured before factor generation."""
    num_factors: int = Field(5, ge=2, le=50)
    num_options: int = Field(5, ge=2, le=50)
    domain: Optional[str] = None          # e.g. "supply chain", "IT procurement"
    risk_tolerance: Optional[str] = None  # "low" | "medium" | "high"
    decision_type: Optional[str] = None   # "strategic" | "tactical" | "operational"
    time_horizon: Optional[str] = None    # "short" | "medium" | "long"


# ─── Experiment Schemas ────────────────────────────────────────────────────────

class ExperimentCreate(BaseModel):
    """Schema for creating a new experiment."""
    title: str = Field(..., min_length=1, max_length=500, description="Experiment title")
    description: Optional[str] = Field(None, description="Brief description")
    use_case_details: Optional[str] = Field(None, description="Detailed use case description for LLM analysis")
    config: Optional[ExperimentConfig] = None


class ExperimentUpdate(BaseModel):
    """Schema for updating an experiment."""
    title: Optional[str] = Field(None, min_length=1, max_length=500)
    description: Optional[str] = None
    use_case_details: Optional[str] = None
    status: Optional[str] = None
    config: Optional[ExperimentConfig] = None


class ScenarioResponse(BaseModel):
    """Schema for scenario response."""
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    experiment_id: uuid.UUID
    factors: Optional[list[dict[str, Any]]] = None
    options: Optional[list[dict[str, Any]]] = None
    factor_comparison_matrix: Optional[list[list[float]]] = None
    option_comparison_matrices: Optional[dict[str, list[list[float]]]] = None
    weighted_scores: Optional[dict[str, Any]] = None
    created_at: datetime


class DecisionRunResponse(BaseModel):
    """Schema for decision run response."""
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    experiment_id: uuid.UUID
    scenario_id: uuid.UUID
    algorithm: str
    algorithm_description: Optional[str] = None
    parameters: Optional[dict[str, Any]] = None
    generated_code: Optional[str] = None
    raw_output: Optional[str] = None
    result: Optional[dict[str, Any]] = None
    status: str
    error_detail: Optional[str] = None
    created_at: datetime


class ExperimentResponse(BaseModel):
    """Schema for experiment response with related data."""
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    description: Optional[str] = None
    use_case_details: Optional[str] = None
    status: str
    config: Optional[dict[str, Any]] = None
    created_at: datetime
    updated_at: datetime
    scenario: Optional[ScenarioResponse] = None
    decision_runs: list[DecisionRunResponse] = []


class ExperimentListItem(BaseModel):
    """Schema for experiment list item (without nested data)."""
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    description: Optional[str] = None
    use_case_details: Optional[str] = None
    status: str
    config: Optional[dict[str, Any]] = None
    created_at: datetime
    updated_at: datetime


# ─── Scenario Schemas ──────────────────────────────────────────────────────────

class ScenarioCreate(BaseModel):
    """Schema for creating/saving a scenario."""
    factors: list[FactorItem]
    options: list[OptionItem]
    factor_comparison_matrix: Optional[list[list[float]]] = None
    option_comparison_matrices: Optional[dict[str, list[list[float]]]] = None


# ─── Auto Fill Schemas ─────────────────────────────────────────────────────────

class AutoFillRequest(BaseModel):
    """Schema for auto-fill request."""
    factors: list[FactorItem]
    options: list[OptionItem]


class AutoFillResponse(BaseModel):
    """Schema for auto-fill response with generated matrices."""
    factor_comparison_matrix: list[list[float]]
    option_comparison_matrices: dict[str, list[list[float]]]


# ─── Algorithm Schemas ─────────────────────────────────────────────────────────

class AlgorithmInfo(BaseModel):
    """Information about a decision algorithm."""
    id: str = Field(..., description="Algorithm identifier")
    name: str = Field(..., description="Algorithm display name")
    description: str = Field(..., description="Algorithm description")
    recommended: bool = Field(False, description="Whether LLM recommends this algorithm")
    reason: Optional[str] = Field(None, description="Reason for recommendation")
    is_custom: bool = Field(False, description="Whether this is an LLM-suggested custom algorithm")


class AlgorithmListResponse(BaseModel):
    """Response containing available algorithms."""
    algorithms: list[AlgorithmInfo]


# ─── Decision Run Schemas ──────────────────────────────────────────────────────

class DecisionRunCreate(BaseModel):
    """Schema for creating a decision run."""
    algorithm: str = Field(..., description="Algorithm identifier")
    parameters: Optional[dict[str, Any]] = Field(None, description="Additional algorithm parameters")
    code: Optional[str] = Field(None, description="Pre-generated code to execute (skips LLM generation)")


class GenerateCodeResponse(BaseModel):
    """Response containing generated algorithm code for preview."""
    algorithm: str
    algorithm_name: str
    code: str


# ─── Use Case Generation Schemas ───────────────────────────────────────────────

class GenerateUseCaseBody(BaseModel):
    """Body for AI use-case generation."""
    domain: Optional[str] = None        # e.g. "supply chain", "digital transformation"
    complexity: str = "medium"          # "low" | "medium" | "high"


class GenerateUseCaseResponse(BaseModel):
    """AI-generated scenario planning problem."""
    title: str
    description: str
    use_case_details: str
    suggested_factor_themes: list[str] = []
    suggested_option_themes: list[str] = []


# ─── Export Schema ─────────────────────────────────────────────────────────────

class ExportData(BaseModel):
    """Full experiment export payload."""
    experiment: dict[str, Any]
    scenario: Optional[dict[str, Any]] = None
    decision_runs: list[dict[str, Any]] = []
    exported_at: str
