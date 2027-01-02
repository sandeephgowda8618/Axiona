import asyncio
import json

import httpx
import numpy as np
import pytest
from fastapi.testclient import TestClient

from axiona_rag import main, tutor
from axiona_rag.documents import DocumentNotFound, NoReadableText, build_document, unshift
from axiona_rag.index import Index, Passage

PAGES = [
    "OPERATING SYSTEMS\nIntroduction to the course and the staff who teach it.",
    "OPERATING SYSTEMS\nThe scheduler picks the next process from the ready queue.",
    "OPERATING SYSTEMS\nPaging divides physical memory into fixed-size frames.",
    "OPERATING SYSTEMS\nThe bounded buffer is shared by a producer and a consumer.",
    "OPERATING SYSTEMS\nA file system stores directories and inodes on the disk.",
]


@pytest.fixture
def document():
    return build_document("k", "OS", "Operating Systems", PAGES)


def test_search_covers_the_whole_pdf_and_keeps_page_numbers(document):
    assert document.index.search("What is paging?")[0].page == 3
    assert document.index.search("producers and consumers")[0].page == 4


def test_repeated_headers_are_removed(document):
    assert "OPERATING SYSTEMS" not in document.page_text(3)


def test_pdf_without_text_is_reported():
    with pytest.raises(NoReadableText):
        build_document("k", "Scan", None, ["", "  "])


def test_open_page_is_always_offered(document):
    pages = [p.page for p in tutor.choose_passages(document, "What is paging?", 5, None, [])]
    assert pages[0] == 3 and 5 in pages


def test_this_page_uses_the_open_page_first(document):
    assert tutor.choose_passages(document, "Explain this page", 4, None, [])[0].page == 4


def test_summary_spans_the_pdf(document):
    assert [p.page for p in tutor.choose_passages(document, "Summarise this PDF", 1, None, [])] == [1, 2, 3, 4, 5]


def test_follow_up_searches_with_the_previous_question(document):
    history = [{"question": "What is paging?", "answer": "..."}]
    assert tutor.choose_passages(document, "Give an example of it", 1, None, history)[0].page == 3


def test_invented_pages_are_removed():
    text, pages = tutor.check_citations("A [p. 3]. B [p. 99]. C [pp. 3-4].", [Passage(3, "x"), Passage(4, "y")])
    assert pages == [3, 4]
    assert "99" not in text and "[p. 3] [p. 4]" in text


def run(document, question="What is paging?"):
    async def collect():
        return [json.loads(line) async for line in tutor.answer(document, question, 1, None, [])]

    return asyncio.run(collect())


def fake_ollama(monkeypatch, handler, covered="Yes"):
    """Answers the coverage check itself and sends the real request to the handler."""
    def route(request):
        if not json.loads(request.content)["stream"]:
            return httpx.Response(200, json={"message": {"content": covered}})
        return handler(request)

    real = httpx.AsyncClient
    monkeypatch.setattr(tutor.httpx, "AsyncClient", lambda **_: real(transport=httpx.MockTransport(route)))


def test_answer_streams_then_reports_sources(monkeypatch, document):
    words = ["Memory is split ", "into frames [p. 3]."]
    body = "\n".join(json.dumps({"message": {"content": w}}) for w in words)
    fake_ollama(monkeypatch, lambda _: httpx.Response(200, text=body))
    *tokens, done = run(document)
    assert [t["text"] for t in tokens] == words
    assert done["cited"] and done["covered"] and done["sources"][0]["page"] == 3


def test_not_in_pdf_has_no_sources(monkeypatch, document):
    body = json.dumps({"message": {"content": f"{tutor.NOT_IN_PDF} In general, memory frames hold process pages."}})
    fake_ollama(monkeypatch, lambda _: httpx.Response(200, text=body))
    done = run(document)[-1]
    assert done["covered"] is False and done["sources"] == []


@pytest.mark.parametrize("opening", ["This PDF doesn't.", "This PDF does not cover paging.", "Your course material doesn't cover that."])
def test_shortened_refusals_count_as_not_covered(monkeypatch, document, opening):
    body = json.dumps({"message": {"content": f"{opening} In general, paging helps [p. 3]."}})
    fake_ollama(monkeypatch, lambda _: httpx.Response(200, text=body))
    done = run(document)[-1]
    assert done["answer"] == f"{tutor.NOT_IN_PDF} In general, paging helps."
    assert done["covered"] is False and done["sources"] == []


def test_missing_topic_is_refused_before_the_model_answers(monkeypatch, document):
    def general(request):
        assert "frames" not in request.content.decode()
        return httpx.Response(200, text=json.dumps({"message": {"content": "In general, it is a ledger [p. 3]."}}))

    fake_ollama(monkeypatch, general, covered="No.")
    first, *_, done = run(document, "What is a blockchain?")
    assert first["text"].startswith(tutor.NOT_IN_PDF)
    assert done["covered"] is False and done["sources"] == [] and "[p." not in done["answer"]


def test_clear_matches_skip_the_check(monkeypatch, document):
    monkeypatch.setattr(document.index, "closeness", lambda _: 0.9)
    body = json.dumps({"message": {"content": "Frames [p. 3]."}})
    fake_ollama(monkeypatch, lambda _: httpx.Response(200, text=body), covered="No")
    assert run(document)[-1]["covered"]


def test_model_failure_is_an_error_event(monkeypatch, document):
    fake_ollama(monkeypatch, lambda _: httpx.Response(500))
    assert [event["type"] for event in run(document)] == ["error"]


@pytest.mark.parametrize(("error", "status"), [(DocumentNotFound, 404), (NoReadableText, 409)])
def test_unreadable_pdf_is_not_answered(monkeypatch, error, status):
    def fail(_):
        raise error("x")

    monkeypatch.setattr(main.store, "get", fail)
    assert TestClient(main.app).post("/chat", json={"question": "Hi", "pdf_id": "x"}).status_code == status


def course_index():
    notes = build_document("f1", "Unit 1", "OS", PAGES, "pdf1").index.passages
    book = build_document("f2", "Unit 3", "OS", ["Nothing here to see at all.", "Swapping moves a process to the backing store."], "pdf2")
    return Index([*notes, *book.index.passages])


def test_course_search_covers_every_pdf():
    found = tutor.choose_passages(None, "What is swapping?", 1, None, [], course_index())
    assert (found[0].pdf_id, found[0].page) == ("pdf2", 2)


def test_course_citations_name_the_pdf():
    passages = [Passage(2, "a", "pdf2", "Unit 3"), Passage(3, "b", "pdf1", "Unit 1"), Passage(2, "c", "pdf2", "Unit 3")]
    text, sources = tutor.check_numbers("X [2]. Y [1, 3]. Z [9].", passages)
    assert text == "X [S1]. Y [S2]. Z."
    assert [(s.pdf_id, s.page) for s in sources] == [("pdf1", 3), ("pdf2", 2)]


def test_unknown_course_is_404():
    assert TestClient(main.app).post("/chat", json={"question": "Hi", "course": "NOPE"}).status_code == 404


def test_shifted_notes_are_repaired():
    broken = "What is paging?   9KGXIN\x033KZNUJ\n:NK\x03MUGR\x03OY\x0e狤\x0f  F\x03e  PLAIN TEXT"
    assert unshift(broken) == "What is paging?   Search Method\nThe goal is(2)  F\x03e  PLAIN TEXT"


def test_search_by_meaning_is_the_default(monkeypatch):
    index = Index([Passage(1, "paging tables"), Passage(2, "something else")], np.array([[0.0, 1.0], [1.0, 0.0]]))
    monkeypatch.setattr("axiona_rag.index.embed_query", lambda query: np.array([1.0, 0.0]))
    assert index.search("paging")[0].page == 2


def test_repeated_labels_are_shown_once():
    passages = [Passage(1, "a", "x"), Passage(1, "b", "x"), Passage(2, "c", "x")]
    assert tutor.check_numbers("Yes [1][3][2] so. No [2].", passages)[0] == "Yes [S1] [S2] so. No [S1]."


def test_the_check_ignores_earlier_questions(monkeypatch, document):
    checks = []

    def route(request):
        body = json.loads(request.content)
        if body["stream"]:
            return httpx.Response(200, text=json.dumps({"message": {"content": "Frames [p. 3]."}}))
        checks.append(body["messages"])
        return httpx.Response(200, json={"message": {"content": "yes"}})

    real = httpx.AsyncClient
    monkeypatch.setattr(tutor.httpx, "AsyncClient", lambda **_: real(transport=httpx.MockTransport(route)))
    history = [{"question": "What is a deadlock?", "answer": "A cycle of waiting."}]

    async def ask():
        return [line async for line in tutor.answer(document, "How does paging work?", 1, None, history)]

    asyncio.run(ask())
    assert len(checks) == 1 and "deadlock" not in json.dumps(checks)
