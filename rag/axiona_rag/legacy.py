"""Temporary bridge to the original agents in Pipline/.

It lets the app run without spawning scripts. Checkpoints B-D replace each call with
a module in this package, and then this file and Pipline/ go away.
"""

import os
import sys

from .settings import RAG_DIR, settings

PIPLINE_DIR = RAG_DIR.parent / "Pipline"
CACHE_DIR = RAG_DIR / ".cache"


def _import_pipline():
    # Pipline reads its config from the environment at import time and creates these folders.
    os.environ.update(
        MONGODB_URI=settings.mongodb_uri,
        MONGODB_DATABASE=settings.mongodb_database,
        DATA_DIR=str(CACHE_DIR / "data"),
        DOWNLOADS_DIR=str(CACHE_DIR / "downloads"),
        METADATA_DIR=str(CACHE_DIR / "metadata"),
        EMBEDDINGS_DIR=str(CACHE_DIR / "embeddings"),
        LOG_FILE=str(CACHE_DIR / "logs" / "pipeline.log"),
    )
    if str(PIPLINE_DIR) not in sys.path:
        sys.path.insert(0, str(PIPLINE_DIR))
    import complete_rag_system

    return complete_rag_system


async def _agents():
    system = _import_pipline().EducationalAgentSystem()
    system.llm_service.base_url = settings.ollama_base_url
    system.llm_service.model = settings.ollama_model
    await system.initialize()
    return system


async def interview_questions(domain: str) -> list[dict]:
    result = await (await _agents()).interview_agent(domain, domain)
    questions = []
    for number, item in enumerate(result.get("questions", [])[:5], start=1):
        text = item.get("question_text") or item.get("question")
        if text:
            questions.append({
                **item,
                "question_id": item.get("question_id") or f"q{number}",
                "question_text": text.replace("[SUBJECT]", domain),
                "question_type": item.get("question_type") or "open_ended",
            })
    return questions


async def roadmap(learning_goal: str, subject: str, hours_per_week: int, answers: list[dict]) -> dict:
    pipline = _import_pipline()
    return await pipline.generate_complete_educational_roadmap(
        learning_goal=learning_goal,
        subject=subject,
        hours_per_week=hours_per_week,
        user_answers=answers,
        agent_system=await _agents(),
    )
