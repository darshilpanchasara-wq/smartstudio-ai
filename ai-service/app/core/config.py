from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    AI_INTERNAL_SECRET: str = "dev-ai-internal-secret-change-me"
    AI_MODEL_VERSION: str = "insightface-buffalo_l-v1"
    AI_DEFAULT_MATCH_THRESHOLD: float = 0.40
    AI_STORAGE_DIR: str = "./ai_data"
    USE_INSIGHTFACE: bool = False

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
