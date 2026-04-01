"""SQLAlchemy ORM models for the SPADM application."""

import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow():
    """Return current UTC time."""
    return datetime.now(timezone.utc)


class User(Base):
    """User account model."""

    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    experiments = relationship("Experiment", back_populates="user", cascade="all, delete-orphan")


class Experiment(Base):
    """Experiment model representing a decision-making scenario."""

    __tablename__ = "experiments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(500), nullable=False)
    description = Column(Text, nullable=True)
    use_case_details = Column(Text, nullable=True)
    status = Column(String(50), default="draft", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    config = Column(JSONB, nullable=True)  # {num_factors, num_options, domain, risk_tolerance, decision_type}

    user = relationship("User", back_populates="experiments")
    scenarios = relationship("Scenario", back_populates="experiment", cascade="all, delete-orphan")
    decision_runs = relationship("DecisionRun", back_populates="experiment", cascade="all, delete-orphan")


class Scenario(Base):
    """Scenario model containing factors, options, and comparison matrices."""

    __tablename__ = "scenarios"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    experiment_id = Column(UUID(as_uuid=True), ForeignKey("experiments.id", ondelete="CASCADE"), nullable=False)
    factors = Column(JSONB, nullable=True)
    options = Column(JSONB, nullable=True)
    factor_comparison_matrix = Column(JSONB, nullable=True)
    option_comparison_matrices = Column(JSONB, nullable=True)
    weighted_scores = Column(JSONB, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    experiment = relationship("Experiment", back_populates="scenarios")
    decision_runs = relationship("DecisionRun", back_populates="scenario", cascade="all, delete-orphan")


class DecisionRun(Base):
    """Decision run model storing algorithm execution results."""

    __tablename__ = "decision_runs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    experiment_id = Column(UUID(as_uuid=True), ForeignKey("experiments.id", ondelete="CASCADE"), nullable=False)
    scenario_id = Column(UUID(as_uuid=True), ForeignKey("scenarios.id", ondelete="CASCADE"), nullable=False)
    algorithm = Column(String(100), nullable=False)
    algorithm_description = Column(Text, nullable=True)
    parameters = Column(JSONB, nullable=True)
    generated_code = Column(Text, nullable=True)
    raw_output = Column(Text, nullable=True)
    result = Column(JSONB, nullable=True)
    status = Column(String(50), default="pending", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    experiment = relationship("Experiment", back_populates="decision_runs")
    scenario = relationship("Scenario", back_populates="decision_runs")
