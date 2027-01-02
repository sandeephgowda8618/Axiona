"""Does the tutor notice when the lectures do not cover a question?

    .venv/bin/python scripts/evaluate_coverage.py ../evaluation/questions/missing-topics.json ../evaluation/questions/{os,dbms,ml,wt}.json

The first file maps a course to questions on topics its lectures never mention. The others are the
search benchmark's questions, which the lectures do answer. Ollama has to be running.
"""

import asyncio
import json
import sys
from pathlib import Path

import httpx

# macOS can hide the installed link to this package, which makes Python skip it
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from axiona_rag import tutor
from axiona_rag.curriculum import find_course
from axiona_rag.documents import CourseLibrary, DocumentStore


async def answers_from_lectures(client: httpx.AsyncClient, index, question: str) -> bool:
    if index.closeness(question) >= tutor.CLEARLY_COVERED:
        return True
    passages = tutor.choose_passages(None, question, 1, None, [], index)
    return await tutor.is_covered(client, tutor.build_messages(None, passages, question, 1, None, [], True, check=True))


async def main() -> None:
    missing = json.loads(Path(sys.argv[1]).read_text())
    known = {d["course"]: [q["question"] for q in d["questions"]] for d in (json.loads(Path(f).read_text()) for f in sys.argv[2:])}
    async with httpx.AsyncClient(timeout=120) as client:
        for code in known:
            course, library = find_course(code), CourseLibrary(DocumentStore())
            library.add_vectors(course)
            index = library.get(course)
            if index.vectors is None:
                raise SystemExit("No vectors. Is Ollama running?")
            for name, questions, expected in (("missing", missing.get(code, []), False), ("covered", known[code], True)):
                wrong = [q for q in questions if await answers_from_lectures(client, index, q) != expected]
                print(f"{course['name']}: {len(questions) - len(wrong)} of {len(questions)} {name} questions judged correctly", flush=True)
                for question in wrong:
                    print(f"  wrong: {question}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
