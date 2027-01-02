"""Build axiona_rag/curriculum.json from the course and syllabus mapping PDF.

    python scripts/build_curriculum.py "../Cource and syllabus maping.pdf"
"""

import json
import re
import sys
from pathlib import Path

import pymupdf

OUTPUT = Path(__file__).resolve().parent.parent / "axiona_rag" / "curriculum.json"
HEADER = re.compile(r"^(U[EZ]24\w+)\s*:\s*(.+)$")
UNIT = re.compile(r"^Unit\s*-?\s*([1-4])\b\s*:?\s*(.*)$", re.IGNORECASE)
NAVIGATION = {"Course Units", "Introduction", "Objectives", "Outcomes", "Outline", "Syllabus", "References"}

# Short name, and the other spellings found in the existing study materials.
COURSES = {
    "UE24CS242A": ("WT", ["Web Technology"]),
    "UE24CS243A": ("AFLL", ["Automata & Formal Language Theory", "Automata Formal Language and Logic"]),
    "UE24CS251A": ("DDCO", []),
    "UE24CS252A": ("DSA", ["Data Structures & Algorithms", "Data Structures"]),
    "UE24MA242A": ("MCSE", ["Mathematics for Computer Science Engineers"]),
    "UZ24UZ221A": ("EIE-1", ["Essentials of Innovation and Entrepreneurship", "Innovation and Entrepreneurship"]),
    "UE24CS241B": ("DAA", ["Design, Analysis, and Algorithm"]),
    "UE24CS242B": ("OS", ["Operating System"]),
    "UE24CS251B": ("MPCA", ["Microprocessor & Computer Architecture"]),
    "UE24CS252B": ("CN", ["Computer Network"]),
    "UE24MA241B": ("LA", ["Linear Algebra"]),
    "UZ24UZ221B": ("EIE-2", []),
    "UE24CS341A": ("SE", []),
    "UE24CS343AB2": ("BD", ["Big Data"]),
    "UE24CS351A": ("DBMS", ["Database Management Systems"]),
    "UE24CS352A": ("ML", []),
    "UE24CS342AA2": ("DA", []),
}

# Units the PDF titles without a "Unit N" label: the opening words of units 1 to 4.
UNLABELLED = {
    "UZ24UZ221A": ["Introduction to EIE", "Idea to Market, Opportunity", "Value Proposition, Business", "Finance, Digital Marketing"],
    "UE24CS241B": ["Introduction and Brute Force", "Decrease and Conquer &", "Transform-and-Conquer Space", "Limitations, Coping"],
    "UE24CS251B": ["Architecture and Assembly", "Pipelining", "Basics of Cache and Cache", "Advances in Architecture"],
    "UE24CS252B": ["Computer Networks and the Internet, Application", "Application Layer, Transport Layer UDP", "Transport Layer TCP, Network", "Network Layer and Internet Protocol, Link"],
    "UE24MA241B": ["Matrices, Gaussian Elimination", "Vector Spaces & Linear", "Orthogonalization, Eigenvalues", "Singular Value Decomposition"],
    "UZ24UZ221B": ["Introduction, Validation", "Customer Development (CD) & Startup", "Marketing", "Finance & IP for Startups"],
    "UE24CS352A": [None, "Artificial Neural Networks (ANN), Support", "Boosting, Bayesian Learning, HMM", "Unsupervised Learning, Ml deployment"],
}


# Words the syllabus uses as filler, which name nothing a student could be quizzed on.
GENERIC = {"introduction", "overview", "background", "definition", "properties", "no content", "applications", "extra"}


def clean(line: str) -> str:
    return re.sub(r"\s+", " ", re.sub("[\u200b\u25cf]", " ", line)).strip()


def pdf_lines(path: str) -> list[str]:
    with pymupdf.open(path) as pdf:
        return [line for page in pdf for raw in page.get_text(sort=True).splitlines() if (line := clean(raw))]


def split_courses(lines: list[str]) -> list[tuple[str, str, list[str]]]:
    sections = []
    for line in lines:
        if match := HEADER.match(line):
            sections.append((match[1], match[2], []))
        elif sections:
            sections[-1][2].append(line)
    return sections


def split_units(code: str, lines: list[str]) -> list[dict]:
    openings = UNLABELLED.get(code, [])
    units: list[dict] = []
    for line in lines:
        if line in NAVIGATION or line == "EXTRA":
            continue
        line = re.sub(r"\s*\b14\s*Hours\b|^Hours$", "", line).strip()
        if not line:
            continue
        upcoming = len(units)
        label = UNIT.match(line)
        if label and int(label[1]) == upcoming + 1:
            units.append({"unit": upcoming + 1, "lines": [label[2]] if label[2] else []})
        elif label and units and int(label[1]) == units[-1]["unit"]:
            units[-1]["lines"].append(label[2])  # DDCO repeats its unit label
        elif upcoming < len(openings) and openings[upcoming] and line.startswith(openings[upcoming]):
            units.append({"unit": upcoming + 1, "lines": [line]})
        elif units:
            units[-1]["lines"].append(line)
    return units


def split_topics(syllabus: str) -> list[str]:
    topics, depth, current = [], 0, ""
    for index, char in enumerate(syllabus):
        depth += (char == "(") - (char == ")")
        after = syllabus[index + 1 : index + 2]
        if depth <= 0 and (char in ",;:" or (char == "." and after in ("", " "))):
            topics.append(current)
            current, depth = "", 0
        else:
            current += char
    topics.append(current)
    return list(dict.fromkeys(t for topic in topics if len(t := topic.strip(" -–.")) > 1 and t.lower() not in GENERIC))


def split_title(lines: list[str]) -> tuple[str, list[str]]:
    """The unit's first line is its title when it is short and the next line starts a new sentence."""
    if len(lines) > 1 and len(lines[0]) < 80 and not lines[0].endswith(",") and lines[1][:1].isupper():
        return lines[0].rstrip(": ."), lines[1:]
    return "", lines


def data_analytics_units(tables: list[list[str]]) -> list[dict]:
    """Data Analytics lists its classes in a table per unit instead of a syllabus."""
    units = []
    for number, lines in enumerate(tables, start=1):
        body = lines[next(i for i, line in enumerate(lines) if line.startswith("Class")) + 1 :]
        classes: list[str] = []
        for line in body:
            if line.startswith("*") or "Applicable to whole unit" in line:
                continue
            starts_class = re.match(r"^(\d{1,2}[.:,]|\d{2}-\d{2}\.|\(Extra\)|\[extra\]|Experiential|The R )", line, re.I)
            words = " ".join(word for word in line.split() if not re.fullmatch(r"[\d*\-]+", word))
            if starts_class:
                classes.append(words)
            elif classes and words:
                classes[-1] += " " + words
        topics = [re.sub(r"^(\(Extra\)|\[extra\])?\s*[\d.:,\-\s]*", "", name, flags=re.I).strip() for name in classes]
        topics = [topic for topic in dict.fromkeys(topics) if not topic.lower().startswith(("experiential", "no content"))]
        units.append({"unit": number, "title": "", "syllabus": ". ".join(topics), "topics": topics})
    return units


def build(path: str) -> dict:
    courses: dict[str, dict] = {}
    tables = []
    for code, name, lines in split_courses(pdf_lines(path)):
        short, aliases = COURSES[code]
        course = courses.setdefault(code, {
            "code": code, "name": name, "short": short, "semester": semester(code), "aliases": aliases, "units": [],
        })
        if code == "UE24CS342AA2":
            tables.append(lines)
            course["units"] = data_analytics_units(tables)
            continue
        for unit in split_units(code, lines):
            title, body = split_title(unit["lines"])
            syllabus = " ".join(body)
            course["units"].append({"unit": unit["unit"], "title": title, "syllabus": syllabus, "topics": split_topics(syllabus)})
    for course in courses.values():
        if [unit["unit"] for unit in course["units"]] != [1, 2, 3, 4]:
            raise SystemExit(f"{course['code']} {course['name']}: expected units 1-4, check the PDF headings")
    return {"source": Path(path).name, "courses": list(courses.values())}


def semester(code: str) -> int:
    year, half = re.search(r"24(?:CS|MA|UZ)(\d)\d\d([AB])", code).groups()
    return int(year) * 2 - (half == "A")


if __name__ == "__main__":
    data = build(sys.argv[1])
    OUTPUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(data['courses'])} courses, {sum(len(c['units']) for c in data['courses'])} units -> {OUTPUT}")
