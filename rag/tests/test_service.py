import pytest
from bson import ObjectId
from fastapi.testclient import TestClient

from axiona_rag import legacy
from axiona_rag.curriculum import find_course, load_curriculum
from axiona_rag.main import app

client = TestClient(app)


def test_every_course_has_four_units_with_topics():
    courses = load_curriculum()["courses"]
    assert len(courses) == 37
    # Semester 6 and the electives are not in the syllabus PDF, so only their names are known
    without_units = {course["short"] for course in courses if not course["units"]}
    assert len(without_units) == 19 and "OS" not in without_units
    for course in courses:
        if course["short"] in without_units:
            continue
        assert [unit["unit"] for unit in course["units"]] == [1, 2, 3, 4], course["code"]
        assert all(unit["topics"] for unit in course["units"]), course["code"]


@pytest.mark.parametrize(
    ("name", "code"),
    [
        ("os", "UE24CS242B"),
        ("Web Technology", "UE24CS242A"),
        ("DIGITAL DESIGN AND COMPUTER ORGANIZATION", "UE24CS251A"),
        ("Digital Design & Computer Organization", "UE24CS251A"),
        ("Automata & Formal Language Theory", "UE24CS243A"),
        ("Database Management Systems", "UE24CS351A"),
    ],
)
def test_course_aliases(name, code):
    assert find_course(name)["code"] == code


def test_unknown_course():
    assert find_course("Chemistry") is None
    assert find_course(None) is None


def test_roadmap_passes_on_the_real_answers(monkeypatch):
    seen = {}

    async def fake_roadmap(goal, subject, hours, answers):
        seen.update(subject=subject, hours=hours, answers=answers)
        return {"phases": [{"material": ObjectId("6916bc14dee8997f4e43d0f5")}]}

    monkeypatch.setattr(legacy, "roadmap", fake_roadmap)
    body = {
        "learning_goal": "Pass OS", "subject": "OS", "hours_per_week": 6,
        "answers": [{"question_id": "q1", "answer": "I know nothing about paging"}],
    }
    response = client.post("/roadmap", json=body)
    assert response.json() == {"phases": [{"material": "6916bc14dee8997f4e43d0f5"}]}
    assert seen["subject"] == "Operating Systems"
    assert seen["hours"] == 6
    assert seen["answers"][0]["answer"] == "I know nothing about paging"


def test_roadmap_requires_answers():
    body = {"learning_goal": "Pass OS", "subject": "OS", "answers": []}
    assert client.post("/roadmap", json=body).status_code == 422
