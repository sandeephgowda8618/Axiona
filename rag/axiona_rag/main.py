import json
import logging

import httpx
from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from . import legacy, tutor
from .curriculum import find_course, load_curriculum
from .documents import DocumentNotFound, NoReadableText, library, store
from .settings import settings

logger = logging.getLogger(__name__)
app = FastAPI(title="Axiona RAG service")


class InterviewRequest(BaseModel):
    domain: str = Field(min_length=1, max_length=200)
    experience_level: str = Field(default="beginner", max_length=50)


class Answer(BaseModel):
    question_id: str = Field(max_length=100)
    question: str | None = Field(default=None, max_length=1000)
    answer: str = Field(max_length=5000)


class RoadmapRequest(BaseModel):
    learning_goal: str = Field(min_length=1, max_length=500)
    subject: str = Field(min_length=1, max_length=200)
    experience_level: str = Field(default="beginner", max_length=50)
    hours_per_week: int = Field(default=10, ge=1, le=80)
    answers: list[Answer] = Field(min_length=1, max_length=30)


class DocumentRequest(BaseModel):
    pdf_id: str = Field(min_length=1, max_length=200)


class Turn(BaseModel):
    question: str
    answer: str


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    pdf_id: str | None = Field(default=None, max_length=200)
    course: str | None = Field(default=None, max_length=50, description="Course code, to search the whole course")
    current_page: int = Field(default=1, ge=1)
    selection: str | None = Field(default=None, max_length=4000)
    history: list[Turn] = Field(default_factory=list, max_length=10)


def open_document(pdf_id: str):
    try:
        return store.get(pdf_id)
    except DocumentNotFound as error:
        raise HTTPException(404, "This PDF was not found in the library") from error
    except NoReadableText as error:
        raise HTTPException(
            409, "This file has no readable text, probably because it is scanned images, so the tutor cannot read it"
        ) from error


@app.get("/health")
async def health():
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            tags = (await client.get(f"{settings.ollama_base_url}/api/tags")).json()
        installed = {model["name"] for model in tags.get("models", [])}
        llm = "ok" if settings.ollama_model in installed else "model not installed"
    except (httpx.HTTPError, ValueError):
        llm = "unreachable"
    return {"status": "ok" if llm == "ok" else "degraded", "llm": llm, "model": settings.ollama_model}


@app.get("/curriculum")
def curriculum():
    return load_curriculum()


@app.post("/interview/questions")
async def interview_questions(request: InterviewRequest):
    try:
        return {"questions": await legacy.interview_questions(request.domain)}
    except Exception as error:
        logger.exception("Interview generation failed")
        raise HTTPException(502, "Could not generate interview questions") from error


@app.post("/roadmap")
async def roadmap(request: RoadmapRequest):
    course = find_course(request.subject)
    answers = [answer.model_dump(exclude_none=True) for answer in request.answers]
    answers.append({"question_id": "experience_level", "answer": request.experience_level})
    try:
        result = await legacy.roadmap(
            request.learning_goal,
            course["name"] if course else request.subject,
            request.hours_per_week,
            answers,
        )
    except Exception as error:
        logger.exception("Roadmap generation failed")
        raise HTTPException(502, "Could not generate the roadmap") from error
    # Mongo ids and dates inside the resources become strings
    return json.loads(json.dumps(result, default=str))


@app.post("/documents/open")
def open_pdf(request: DocumentRequest, background: BackgroundTasks):
    """Read the PDF ahead of the first question, and build its vectors in the background."""
    document = open_document(request.pdf_id)
    background.add_task(store.add_vectors, document)
    course = find_course(document.subject)
    return {
        "title": document.title,
        "pages": len(document.pages),
        "course": {"code": course["code"], "name": course["name"]} if course else None,
    }


def open_course(code: str):
    course = find_course(code)
    if not course:
        raise HTTPException(404, "This course is not in the syllabus")
    try:
        return course, library.get(course)
    except DocumentNotFound as error:
        raise HTTPException(404, f"There are no readable PDFs for {course['name']} yet") from error


@app.post("/courses/{code}/open")
def prepare_course(code: str, background: BackgroundTasks):
    course, index = open_course(code)
    background.add_task(library.add_vectors, course)
    return {"name": course["name"], "pdfs": len({p.pdf_id for p in index.passages})}


@app.post("/chat")
def chat(request: ChatRequest):
    course = open_course(request.course)[1] if request.course else None
    document = open_document(request.pdf_id) if request.pdf_id else None
    history = [turn.model_dump() for turn in request.history]
    return StreamingResponse(
        tutor.answer(document, request.question, request.current_page, request.selection, history, course),
        media_type="application/x-ndjson",
    )
