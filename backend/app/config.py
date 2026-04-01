"""Application configuration loaded from environment variables."""

from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    """Application settings read from .env file."""

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/spadm"
    DATABASE_URL_SYNC: str = "postgresql://postgres:postgres@localhost:5432/spadm"

    # Server
    BACKEND_PORT: int = 7776
    FRONTEND_PORT: int = 7777

    # JWT
    SECRET_KEY: str = "spadm-secret-key-change-in-production-2024"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480

    # LLM Provider: "azure_openai" or "ollama"
    LLM_PROVIDER: str = "ollama"

    # Ollama
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "gemma3:1b"

    # Azure OpenAI
    AZURE_OPENAI_API_KEY: Optional[str] = None
    AZURE_OPENAI_ENDPOINT: str = "https://transcription-agent.openai.azure.com/"
    AZURE_DEPLOYMENT: str = "gpt-asr-4o"
    API_VERSION: str = "2024-05-01-preview"

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }


settings = Settings()
