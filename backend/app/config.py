"""Settings read from environment variables (see docs/architecture/backend-design.md section 3)."""
from __future__ import annotations

import secrets
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", populate_by_name=True)

    database_url: str = Field("sqlite:///./aura.db", alias="DATABASE_URL")
    storage_dir: str = Field("./storage", alias="STORAGE_DIR")
    cors_origins: str = Field("http://localhost:3000", alias="CORS_ORIGINS")
    allow_demo_auth: bool = Field(True, alias="ALLOW_DEMO_AUTH")
    supabase_jwt_secret: str = Field("", alias="SUPABASE_JWT_SECRET")
    seed_demo_subject: bool = Field(True, alias="SEED_DEMO_SUBJECT")
    ai_provider: str = Field("auto", alias="AI_PROVIDER")  # auto | nim | heuristic
    nvidia_api_key: str = Field("", alias="NVIDIA_API_KEY")
    nim_model: str = Field("meta/llama-3.1-8b-instruct", alias="NIM_MODEL")
    nim_base_url: str = Field("https://integrate.api.nvidia.com/v1", alias="NIM_BASE_URL")
    # 0 = run processing inline (tests); otherwise size of the thread pool.
    workers: int = Field(2, alias="WORKERS")
    image_signing_secret: str = Field(default_factory=lambda: secrets.token_hex(32), alias="IMAGE_SIGNING_SECRET")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def storage_path(self) -> Path:
        return Path(self.storage_dir).resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()
