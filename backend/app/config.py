"""Settings read from environment variables (see docs/architecture/backend-design.md section 3)."""
from __future__ import annotations

import logging
import secrets
from functools import lru_cache
from pathlib import Path

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", populate_by_name=True)

    database_url: str = Field("sqlite:///./aura.db", alias="DATABASE_URL")
    storage_dir: str = Field("./storage", alias="STORAGE_DIR")
    cors_origins: str = Field("http://localhost:3000", alias="CORS_ORIGINS")
    allow_demo_auth: bool = Field(False, alias="ALLOW_DEMO_AUTH")  # fails closed; dev.sh, make and tests set it true
    allow_demo_auth_in_prod: bool = Field(False, alias="ALLOW_DEMO_AUTH_IN_PROD")
    supabase_jwt_secret: str = Field("", alias="SUPABASE_JWT_SECRET")
    seed_demo_subject: bool = Field(False, alias="SEED_DEMO_SUBJECT")  # dev.sh, make and the tests set it true
    ai_provider: str = Field("auto", alias="AI_PROVIDER")  # auto | nim | heuristic
    nvidia_api_key: str = Field("", alias="NVIDIA_API_KEY")
    nim_model: str = Field("meta/llama-3.1-8b-instruct", alias="NIM_MODEL")
    nim_base_url: str = Field("https://integrate.api.nvidia.com/v1", alias="NIM_BASE_URL")
    # 0 = run processing inline (tests); otherwise size of the thread pool.
    workers: int = Field(2, alias="WORKERS")
    image_signing_secret: str = Field("", alias="IMAGE_SIGNING_SECRET")  # empty -> random per process
    max_request_bytes: int = Field(200 * 1024 * 1024, alias="MAX_REQUEST_BYTES")
    max_json_bytes: int = Field(64 * 1024, alias="MAX_JSON_BYTES")
    processing_timeout_s: float = Field(300.0, alias="PROCESSING_TIMEOUT_S")

    @model_validator(mode="after")
    def _check(self) -> "Settings":
        if self.supabase_jwt_secret and self.allow_demo_auth and not self.allow_demo_auth_in_prod:
            raise ValueError("Refusing to start: ALLOW_DEMO_AUTH is on while SUPABASE_JWT_SECRET is set. "
                             "Turn demo auth off, or set ALLOW_DEMO_AUTH_IN_PROD=true to override.")
        if not self.image_signing_secret:
            self.image_signing_secret = secrets.token_hex(32)
            logging.getLogger("aura").warning(
                "IMAGE_SIGNING_SECRET is not set: using a random secret, so image URLs stop working after a restart.")
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def storage_path(self) -> Path:
        return Path(self.storage_dir).resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()
