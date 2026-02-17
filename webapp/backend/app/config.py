"""Application configuration."""
import os
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # Google Sheets Configuration
    spreadsheet_id: str = ""
    google_credentials_path: str = "credentials.json"

    # Server Configuration
    host: str = "127.0.0.1"
    port: int = 8000

    # CORS Configuration
    cors_origins: list = ["http://localhost:5173", "http://127.0.0.1:5173"]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance."""
    return Settings()
