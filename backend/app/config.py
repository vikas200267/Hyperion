"""
Project Hyperion - Application Configuration
Reads settings from environment variables or .env file.
"""

import secrets
from typing import List, Union
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    ENVIRONMENT: str = "development"

    # API Keys
    OPENWEATHER_API_KEY: str = ""
    BLOCKFROST_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    ADMIN_API_KEY: str = ""

    # Cardano Oracle Signing Key (64-character hex Ed25519 seed/key)
    CARDANO_SK_HEX: str = ""

    # Database & Distributed Cache
    DATABASE_URL: str = "sqlite:///./hyperion.db"
    REDIS_URL: str = ""

    # CORS
    CORS_ORIGINS: Union[List[str], str] = ["http://localhost:3000"]

    # Weather
    WEATHER_CACHE_TTL: int = 60

    # FreeLLMAPI router
    FREELLM_BASE_URL: str = "http://localhost:3001/v1"
    FREELLM_API_KEY: str = "freellmapi-99b76f737e8084bfaa592e1c6e489a3ff2ff5666f92f6082"
    FREELLM_MODEL: str = "auto:smart"

    @field_validator("ADMIN_API_KEY", mode="after")
    @classmethod
    def ensure_admin_key(cls, v: str) -> str:
        # Generate an ephemeral random key if unset so privileged routes are never open
        return v or secrets.token_urlsafe(32)

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            return [origin.strip() for origin in v.split(",") if origin.strip()]
        return v


settings = Settings()
