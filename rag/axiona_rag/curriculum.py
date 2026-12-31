"""Courses, units and topics from the university syllabus (see scripts/build_curriculum.py)."""

import json
import re
from functools import lru_cache
from pathlib import Path

CURRICULUM_FILE = Path(__file__).with_name("curriculum.json")
# Semester 6 and the electives are not in the syllabus PDF. Their names and codes come from the slides;
# only Compiler Design has its units here.
EXTRA_FILE = Path(__file__).with_name("curriculum_extra.json")


@lru_cache
def load_curriculum() -> dict:
    data = json.loads(CURRICULUM_FILE.read_text(encoding="utf-8"))
    data["courses"] += json.loads(EXTRA_FILE.read_text(encoding="utf-8"))
    return data


def _key(name: str) -> str:
    words = re.findall(r"[a-z0-9]+", name.lower().replace("&", " and "))
    return " ".join(word for word in words if word not in {"and", "its", "the"})


@lru_cache
def _course_index() -> dict[str, dict]:
    index = {}
    for course in load_curriculum()["courses"]:
        for name in (course["code"], course["name"], course["short"], *course["aliases"]):
            index[_key(name)] = course
    return index


def find_course(name: str | None) -> dict | None:
    """Resolve a course from its code, name or any known spelling."""
    return _course_index().get(_key(name)) if name else None
