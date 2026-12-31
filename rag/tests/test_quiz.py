import asyncio
import json
import random

import pytest
from fastapi.testclient import TestClient

from axiona_rag import main, quiz
from axiona_rag.documents import build_document

BODY = "The scheduler picks the next process from the ready queue and gives it the processor for one time slice. " * 10
SECTION = quiz.Section("m1", "f1", "OS - Lecture 1", 3, "Shortest job first can starve long jobs because short jobs keep arriving.")
MCQ = {
    "topic": "Starvation", "question": "Which scheduling policy can starve a long job?", "correct_option": "Shortest job first",
    "wrong_options": ["Round robin", "First come first served", "Lottery with equal tickets"],
    "evidence": "Shortest job first can starve long jobs", "explanation": "The correct option is A because short jobs keep arriving. Option B is fair.",
}
RUBRIC = [
    {"name": "Mutual exclusion", "expected": "Only one process can use the resource at a time", "marks": 1},
    {"name": "Circular wait", "expected": "Each process waits for a resource held by the next one in a cycle", "marks": 1},
]
client = TestClient(main.app)


def replies(monkeypatch, *answers):
    queue = list(answers)

    async def fake(*args, **kwargs):
        return queue.pop(0) if queue else None

    monkeypatch.setattr(quiz, "ask", fake)


def test_sections_keep_page_numbers_and_skip_pages_without_content():
    document = build_document("f", "OS", None, [BODY, "Thank you\nQuestions are welcome at the end of this lecture", BODY, BODY])
    assert [section.page for section in quiz.sections(document)] == [1, 3, 4]
    assert [section.page for section in quiz.sections(document, 3, 3)] == [3]


def test_every_pdf_gets_a_turn():
    groups = [[f"a{n}" for n in range(9)], ["b0"], ["c0", "c1"]]
    order = list(quiz.spread(groups, random.Random(1)))
    assert {name[0] for name in order[:3]} == {"a", "b", "c"} and len(set(order)) == 12


def test_a_sound_question_keeps_its_key_and_loses_option_letters():
    question = quiz.mcq_from(MCQ, SECTION, "medium", random.Random(3))
    assert question["correctAnswer"] in question["options"] and len(question["options"]) == 4
    assert question["explanation"] == "Short jobs keep arriving."


@pytest.mark.parametrize("change", [
    {"question": "According to the study text, which policy can starve a long job?"},
    {"question": "What does the figure above show about long jobs?"},
    {"wrong_options": ["Round robin", "round robin.", "Lottery"]},
    {"wrong_options": ["Round robin", "Lottery", "All of the above"]},
    {"question": "Which join method described in Lecture 51 is the fastest one?"},
    {"question": "In the given example, which job starves the longest?"},
    {"question": "Which job starves? A) The long one B) The short one"},
    {"evidence": "Priority inversion happens on the Mars Pathfinder"},
])
def test_weak_questions_are_refused(change):
    assert quiz.mcq_from({**MCQ, **change}, SECTION, "easy", random.Random(3)) is None


def test_a_question_needs_exactly_the_key_in_both_checks(monkeypatch):
    question = {"question": "Q", "options": ["w", "x", "y", "z"], "correctAnswer": "x"}
    # The second check sees the options in reverse order, so x is C there
    for checks, expected in [([["B"], ["C"]], True), ([["B", "C"], ["C"]], False), ([["B"], ["C", "A"]], False), ([["B"], []], False)]:
        replies(monkeypatch, *({"correct": letters} for letters in checks))
        assert asyncio.run(quiz.has_one_answer(None, question, SECTION)) is expected


def test_a_quiz_from_pasted_text_reports_progress(monkeypatch):
    async def fake(client, kind, level, section, avoid, rng):
        return {"type": kind, "question": f"{kind} {len(avoid)}"}

    async def new(question, vectors):
        return True

    monkeypatch.setattr(quiz, "write_question", fake)
    monkeypatch.setattr(quiz, "is_new", new)
    # One short section has to be enough for both questions
    body = {"text": BODY[:400], "level": "easy", "mcq": 1, "written": 1}
    events = [json.loads(line) for line in client.post("/quiz", json=body).text.splitlines()]
    assert [event["type"] for event in events] == ["progress", "progress", "done"]
    assert [question["id"] for question in events[-1]["questions"]] == ["q1", "q2"]


@pytest.mark.parametrize("body", [
    {"level": "easy", "mcq": 1, "written": 0}, {"text": BODY, "course": "OS", "level": "easy", "mcq": 1, "written": 0},
    {"text": BODY, "level": "easy", "mcq": 0, "written": 0}, {"text": BODY, "level": "easy", "mcq": 99, "written": 0},
])
def test_unclear_requests_are_refused(body):
    assert client.post("/quiz", json=body).status_code == 422


@pytest.mark.parametrize(("quote", "status", "marks"), [
    ("one process at a time uses it", "full", 1),
    ("mutual exclusion", "full", 0.5),
    ("give full status to every resource", "full", 0),
    ("one process at a time uses it", "wrong", 0),
])
def test_credit_needs_words_the_student_wrote(monkeypatch, quote, status, marks):
    points = [{"quote": quote, "comment": "ok", "status": status}, {"quote": "", "comment": "Add it", "status": "missing"}]
    replies(monkeypatch, {"points": points})
    result = asyncio.run(quiz.mark("Q", RUBRIC, "By mutual exclusion, one process at a time uses it."))
    assert result["marks"] == marks and "Circular wait" in result["feedback"]


def test_a_written_question_may_paraphrase_the_page_but_not_leave_it():
    points = [{"name": "Cause", "expected": "Short jobs keep arriving and run first"}, {"name": "Effect", "expected": "Long jobs can starve"}]
    reply = {"question": "Explain how shortest job first treats long jobs.", "points": points, "model_answer": "They may starve."}
    question = quiz.written_from(reply, SECTION, "easy")
    assert question["marks"] == 2 and [p["marks"] for p in question["rubric"]] == [1, 1]
    made_up = [{"name": "A", "expected": "Tokens rotate around the ring"}, {"name": "B", "expected": "Routers exchange tables"}]
    assert quiz.written_from({**reply, "points": made_up}, SECTION, "easy") is None


def test_tcp_acknowledgements_are_content_but_a_thanks_slide_is_not():
    tcp = "Three duplicate acknowledgements make the sender halve its congestion window at once. " * 5
    thanks = "Acknowledgements\n" + "Many slides of this lecture come from kind colleagues at other universities. " * 5
    assert [s.page for s in quiz.sections(build_document("f", "CN", None, [thanks, tcp]))] == [2]
