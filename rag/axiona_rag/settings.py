from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

RAG_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=RAG_DIR / ".env", extra="ignore")

    mongodb_uri: str = "mongodb://127.0.0.1:27017"
    mongodb_database: str = "educational_content"
    app_database: str = "axiona"
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "qwen2.5:7b"
    embedding_model: str = "nomic-embed-text"
    reranker_model: str = "Xenova/ms-marco-MiniLM-L-6-v2"


settings = Settings()
