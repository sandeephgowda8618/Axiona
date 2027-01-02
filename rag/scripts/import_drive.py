"""Import course material from a shared Google Drive folder into the app's database.

    .venv/bin/python scripts/import_drive.py FOLDER_ID              list what would be imported
    .venv/bin/python scripts/import_drive.py FOLDER_ID --apply      import it

The folder must be shared as "Anyone with the link". PowerPoint files are saved as the PDF that
Google makes from them, so the viewer and the tutor can open them. The same lecture often exists as a
PDF, a PowerPoint and part of a merged deck: a file is skipped when its pages were already imported.
Slides that are only pictures are read with Tesseract when it is installed (brew install tesseract).
Older materials of an imported subject are hidden, not deleted. Safe to run again.
"""

import argparse
import hashlib
import html
import json
import re
import shutil
import subprocess
import sys
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import gridfs
import pymupdf
from pymongo import MongoClient

# macOS can hide the installed link to this package, which makes Python skip it
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from axiona_rag.curriculum import find_course
from axiona_rag.settings import settings

CACHE = Path(__file__).resolve().parents[1] / ".cache" / "drive"
COVERED = 0.8

# Folder in the Drive -> subject and semester. Folders that are not listed are not imported.
SUBJECTS = {
    "WT": ("Web Technologies", 3),
    "AFLL": ("Automata Formal Languages and Logic", 3),
    "DSA": ("Data Structures and its Applications", 3),
    "DDCO": ("Digital Design and Computer Organization", 3),
    "Math": ("Mathematics for Computer Science and Engineering", 3),
    "CN": ("Computer Networks", 4),
    "DAA": ("Design and Analysis of Algorithms", 4),
    "LA": ("Linear Algebra and Its Applications", 4),
    "MPCA": ("Microprocessor and Computer Architecture", 4),
    "OS": ("Operating Systems", 4),
    "CIE": ("Essentials of Innovation & Entrepreneurship - II", 4),
    "DBMS": ("Database Management System", 5),
    "ML": ("Machine Learning", 5),
    "SE": ("Software Engineering", 5),
    "BD": ("Big data", 5),
    "DA": ("Data Analytics", 5),
    "CC": ("Cloud Computing", 6),
    "CD": ("Compiler Design", 6),
    "OOAD": ("Object Oriented Analysis and Design", 6),
    # Electives
    "ADA": ("Advanced Data Analytics", 5),
    "AFML": ("Advanced Foundations for Machine Learning", 5),
    "AC": ("Applied Cryptography", 5),
    "CNS": ("Computer Network Security", 5),
    "GTA": ("Graph Theory and its Applications", 5),
    "HCI": ("Human Computer Interaction", 5),
    "IOT": ("Internet of Things", 5),
    "ExplainableAI": ("Explainable AI", 6),
    "LLM": ("Large Language Models and their Applications", 6),
    "Block_Chain": ("Blockchain", 6),
    "DBT": ("Database Technologies", 6),
    "Digital_Forensics": ("Digital Forensics", 6),
    "Digital_Twin": ("Digital Twin and Extended Reality", 6),
    "GenAI": ("Generative AI and its Applications", 6),
    "Info_Sec": ("Information Security", 6),
    "MAR": ("Mobile and Autonomous Robots", 6),
    "TDL": ("Topics in Deep Learning", 6),
}
# Exam papers would let the search find the question instead of the answer. "PES1UG..." is a student's own work,
# "24f2001816.pdf" a personal form, and "nbsped" a downloaded textbook.
SKIP = re.compile(
    r"pyq|question|sample paper|guidelines|syllabus|lesson.?plan|course.?(info|plan)|eval(uation)?[ _]policy|textbook|"
    r"deleted_slides|/pdfslidesunit3print|quiz|mcq|chatgpt|pes\dug|/\.|/\d\df\d{7}|nbsped", re.I)
MERGED = re.compile(r"merge|combined", re.I)
FOUR_PER_PAGE = re.compile(r"merge\w*?_?4(page)?\.pdf$", re.I)
# Lecturers' names on title slides, by title or initials, and the ones written without either
PERSON = re.compile(r"\b(Prof|Dr|Mrs?|Ms)\b\.?|\b[A-Z]\.? ?[A-Z]\.?$|^[A-Z]\. [A-Z][a-z]+$|Hebbi|Vandana|Kanwal|Mamatha|Srinivasa|Shylaja|Dinesh Singh|Badri Prasad|Balasubramanyam|Upadhyaya|Radhakrishnan|Jadon"
                    r"|[a-z][A-Z].*[a-z][A-Z]")  # or garbled text from a picture
BOILERPLATE = re.compile(r"department|dept\.|^welcome|course code|ring road|^unit \d+ ?:? ?$|pes univ|^elective|^lecture ?#? ?\d+$|^agenda|^contents|^\(?ue\d\d|slides|courtesy|engineering|university|professor|^dr\b|^ue\d\d|textbook|notebook|@|http|coordinator|^team\b|acknowledg|^course outline|^in this unit|^(table of|topics to)|associate", re.I)


def read_url(url: str) -> bytes:
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=120) as response:
                return response.read()
        except OSError:
            if attempt == 2:
                raise


def list_folder(folder: tuple[str, str]) -> list[tuple[bool, str, str]]:
    folder_id, path = folder
    try:
        page = read_url(f"https://drive.google.com/embeddedfolderview?id={folder_id}#list").decode()
    except OSError as error:
        print(f"  cannot open the folder {path or folder_id}: {error}")
        return []
    entries = []
    for entry in page.split('class="flip-entry"')[1:]:
        title = html.unescape(html.unescape(re.search(r'flip-entry-title">([^<]*)', entry)[1]))
        link = re.search(r'href="([^"]+)', entry)[1]
        entry_id = re.search(r"(?:folders/|/d/|id=)([\w-]{15,})", link)[1]
        entries.append(("/folders/" in link, entry_id, f"{path}/{title}"))
    return entries


def list_files(root: str) -> list[dict]:
    todo, files = [(root, "")], []
    with ThreadPoolExecutor(6) as pool:
        while todo:
            found = [entry for entries in pool.map(list_folder, todo) for entry in entries]
            todo = [(entry_id, path) for is_folder, entry_id, path in found if is_folder and not SKIP.search(path)]
            files += [{"id": entry_id, "path": path} for is_folder, entry_id, path in found if not is_folder]
    return files


def describe(file: dict) -> dict | None:
    """Subject, unit and title from the path, or None when the file is not study material."""
    path = file["path"]
    extension = path.rsplit(".", 1)[-1].lower()
    subject = next((SUBJECTS[part] for part in path.split("/")[:-1] if part in SUBJECTS), None)
    if extension not in {"pdf", "pptx", "ppt", "ppsx", "pps"} or not subject or SKIP.search(path):
        return None
    name = path.rsplit("/", 1)[1]
    folders = path.rsplit("/", 1)[0]
    unit = re.search(r"(?:unit|_u)[ _-]?(\d)", folders, re.I) or re.search(r"(?:unit|\bu)[ _-]?(\d)", name, re.I)
    return {**file, "extension": extension, "subject": subject[0], "semester": subject[1],
            "unit": int(unit[1]) if unit else None, "name": name}


def clean_name(name: str) -> str:
    text = re.sub(r"(\.(pdf|pptx?|ppsx?))+", " ", name, flags=re.I).replace("_", " ")
    text = re.sub(r"\bUE\d\d\w+\b|\bCS\d{3}\w?\b|\bPKA\b|\bbullshit\d?\b|\(\d\)|\[\d\]|[–—-]\s*lecture$", " ", text, flags=re.I)
    text = re.sub(r"^\W*(SE |DAA |BD |OS )?\W*(unit|u) ?\d ?", "", text.strip(), flags=re.I)
    text = re.sub(r"^\W*CC +(?=\w)", "", text)
    text = re.sub(r"^(Copy of )+", "", text.strip(), flags=re.I)
    text = re.sub(r"^S(\d+)((?: S?\d+)*) ", lambda m: "Lecture " + ", ".join(re.findall(r"\d+", m[0])) + ": ", text)
    return re.sub(r"\s+", " ", text).strip(" -.,")


def read_pages(data: bytes) -> tuple[list[str], dict[str, str]]:
    """The text of every page, and separately the part that had to be read from pictures."""
    with pymupdf.open(stream=data, filetype="pdf") as pdf:
        texts = [page.get_text(sort=True) for page in pdf]
        empty = [i for i, text in enumerate(texts) if len(re.sub(r"\W", "", text)) < 30]
        if not empty or not shutil.which("tesseract"):
            return texts, {}
        pictures = [pdf[i].get_pixmap(dpi=150).tobytes("png") for i in empty]
    with ThreadPoolExecutor(4) as pool:
        found = list(pool.map(ocr, pictures))
    scanned = {str(i + 1): text for i, text in zip(empty, found) if len(re.sub(r"\W", "", text)) >= 30}
    return [scanned.get(str(i), text) for i, text in enumerate(texts, start=1)], scanned


def ocr(picture: bytes) -> str:
    result = subprocess.run(["tesseract", "-", "-", "-l", "eng"], input=picture, capture_output=True, timeout=60,
                            env={"OMP_THREAD_LIMIT": "1", "PATH": str(Path(shutil.which("tesseract")).parent)})
    # Pictures without real text give a few random letters. Keep only output that has words.
    text = result.stdout.decode(errors="ignore")
    return text if len(re.findall(r"\b[A-Za-z]{4,}\b", text)) >= 4 else ""


def heading(texts: list[str], subject: str) -> str | None:
    """The topic from the second slide, for files that are only called "12.pdf"."""
    # First letters only: "Organisation" and "Organization", "Engineers" and "Engineering"
    course = {word[:5] for word in re.findall(r"[a-z]{3,}", subject.lower())}
    for text in texts[:2]:
        lines = [" ".join(line.split()) for line in text.splitlines() if line.strip()]
        for line, following, third in zip(lines, [*lines[1:], ""], [*lines[2:], "", ""]):
            if numbered := re.match(r"\W*Lectures? (\d+(?: ?[-–&,] ?\d+)*) ?[:–-] ?(\S.{3,})", line):
                topic = numbered[2]
                # A long topic goes on in the next line. The line above the department is the lecturer's name.
                unfinished = re.search(r"(\b(to|of|and|for|other)|[-–,:&])$", topic, re.I)
                wrapped = len(topic) > 20 and not re.search("department", third, re.I)
                if following and not BOILERPLATE.search(following) and (unfinished or wrapped):
                    topic = f"{topic} {following}"
                return f"Lecture {'-'.join(re.findall(r'[0-9]+', numbered[1]))}: {topic[:90].strip()}"
    names = set()
    if titled := re.match(r"\s*Title: *(\S.+)", texts[0] if texts else ""):
        return " ".join(titled[1].split())[:90]
    # Some lectures open with a welcome slide and a classroom safety slide
    for text in [text for text in texts[:6] if not re.search("emergency exit|disclaimer|a note on security", text, re.I)][:4]:
        lines = [" ".join(line.split()) for line in text.splitlines() if line.strip()][:7]
        end = next((i for i, line in enumerate(lines) if BOILERPLATE.search(line)), None)
        topic = [re.sub(r"^unit ?-? ?\d+ ?[-–:]* ?", "", line, flags=re.I) for line in lines[:end] if not PERSON.search(line)]
        topic = [line for line in topic if {w[:5] for w in re.findall(r"[a-z]{3,}", line.lower())} - course]
        # Below the topic, the last line above "Department of ..." is the lecturer's name
        if text is texts[0] and len(topic) > 1 and re.search(r"department|dept\.", lines[end] if end else "", re.I) and topic[-1] == lines[end - 1]:
            names.add(topic.pop())
        topic = [line for line in topic if line not in names]
        if topic:
            title = topic[0]
            if len(topic) > 1 and end and (len(title) > 20 or re.search(r"[:,&]$", title)):
                title = f"{title} {topic[1]}"
            return title[:90].title() if title.isupper() else title[:90]
    return None


def make_title(file: dict, texts: list[str]) -> str:
    name = clean_name(file["name"])
    if not re.search(r"[A-Za-z]{2}", name) or re.fullmatch(r"(slide|lecture|gta|uni?n?t? ?\d|dsa-u\d?|uint\d)[ -]*\d*(\(i+\))?", name, re.I):
        numbers = re.findall(r"\d+", re.sub(r"^(uni?n?t?|uint|dsa-u) ?\d(?=\D)", "", name, flags=re.I))
        # A long row of digits is a download name, not a lecture number
        number = "-".join(numbers) if len(numbers) < 5 and all(len(n) < 4 for n in numbers) else ""
        topic = heading(texts, file["subject"]) or ""
        name = topic if not number or topic.startswith("Lecture ") else f"Lecture {number}: {topic}".strip(" :")
    unit = f"Unit {file['unit']}: " if file["unit"] else ""
    return f"{file['subject']} - {unit}{name}"


def page_keys(texts: list[str]) -> list[str]:
    """One key per page that has text, the same for a slide saved as PDF or as PowerPoint."""
    letters = ["".join(sorted(re.sub(r"[^a-z0-9]", "", text.lower()))) for text in texts]
    return [hashlib.md5(page.encode()).hexdigest() for page in letters if len(page) > 30]


def download(file: dict) -> bytes | None:
    path = CACHE / f"{file['id']}.pdf"
    if not path.exists():
        url = (f"https://drive.usercontent.google.com/download?id={file['id']}&export=download&confirm=t"
               if file["extension"] == "pdf" else f"https://docs.google.com/presentation/d/{file['id']}/export/pdf")
        try:
            data = read_url(url)
        except OSError as error:
            # Google does not convert slide shows (.ppsx, .pps). Save them as PDF under this name to import them.
            print(f"  cannot download {file['path']}: {error}. To add it by hand: {path}")
            return None
        if not data.startswith(b"%PDF"):
            print(f"  not a PDF: {file['path']}")
            return None
        path.write_bytes(data)
    return path.read_bytes()


def import_course(subject: str, files: list[dict], database, bucket: gridfs.GridFSBucket) -> Counter:
    materials = database["pes_materials"]
    count = Counter()
    # Single lectures first, so merged decks are the ones found to be repeats
    files.sort(key=lambda f: (bool(MERGED.search(f["path"])), bool(FOUR_PER_PAGE.search(f["path"])), f["extension"] != "pdf", "/reference" in f["path"].lower(), f["path"]))
    imported = {m["_id"]: m for m in materials.find({"source": "google_drive", "subject": subject}, {"page_keys": 1, "unit": 1, "fileName": 1})}
    seen = {key for material in imported.values() for key in material.get("page_keys", [])}
    hashes = set()
    names = {(m["unit"], clean_name(m["fileName"]).lower()) for m in imported.values()}
    lectures = Counter(m["unit"] for m in imported.values() if not MERGED.search(m["fileName"]))
    merged_units = {m["unit"] for m in imported.values() if MERGED.search(m["fileName"])}
    with ThreadPoolExecutor(6) as pool:
        for start in range(0, len(files), 12):
            batch = []
            for file in files[start : start + 12]:
                key = (file["unit"], clean_name(file["name"]).lower())
                is_merged = bool(MERGED.search(file["path"]))
                is_copy = key in names and re.search("[a-z]{3}", key[1])
                if f"drive_{file['id']}" in imported:
                    count["already there"] += 1
                elif is_copy or (is_merged and (lectures[file["unit"]] >= 4 or (FOUR_PER_PAGE.search(file["path"]) and file["unit"] in merged_units))):
                    count["repeats skipped"] += 1
                else:
                    batch.append(file)
                    names.add(key)
                    if is_merged:
                        merged_units.add(file["unit"])
            for file, data in zip(batch, pool.map(download, batch)):
                if not data:
                    count["failed"] += 1
                    continue
                texts, scanned = read_pages(data)
                keys = page_keys(texts)
                digest = hashlib.md5(data).hexdigest()
                if digest in hashes or (keys and sum(key in seen for key in keys) / len(keys) >= COVERED):
                    count["repeats skipped"] += 1
                    continue
                hashes.add(digest)
                seen.update(keys)
                file_id = bucket.upload_from_stream(file["name"], data, metadata={"source": "google_drive", "drive_id": file["id"]})
                materials.insert_one({
                    "_id": f"drive_{file['id']}", "title": make_title(file, texts), "subject": subject, "semester": file["semester"],
                    "unit": file["unit"], "fileName": file["name"], "drive_path": file["path"], "pages": len(texts),
                    "content": " ".join(" ".join(texts[:3]).split())[:1000], "ocr_pages": scanned, "content_type": "pes_material", "source": "google_drive", "has_text": bool(keys),
                    "page_keys": keys, "gridfs_id": str(file_id), "has_pdf": True,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                })
                count["imported"] += 1
                count["pictures read"] += len(scanned)
                if not MERGED.search(file["path"]):
                    lectures[file["unit"]] += 1
                if not keys:
                    count["without any text"] += 1
    course = find_course(subject)
    replaced = materials.count_documents({"source": "google_drive", "subject": subject}) > 0
    for old in materials.find({"source": {"$ne": "google_drive"}, "hidden": {"$ne": True}}, {"subject": 1}):
        if old.get("subject") == subject or (course and find_course(old.get("subject")) is course):
            materials.update_one({"_id": old["_id"]}, {"$set": {"subject": subject, "hidden": replaced}})
            count["older copies hidden"] += replaced
    return count


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--only", nargs="+", metavar="FOLDER", help=f"import only these: {' '.join(SUBJECTS)}")
    args = parser.parse_args()
    pymupdf.TOOLS.mupdf_display_errors(False)
    CACHE.mkdir(parents=True, exist_ok=True)

    listing = CACHE / f"{args.folder}.json"
    if listing.exists():
        files = json.loads(listing.read_text())
    else:
        files = list_files(args.folder)
        listing.write_text(json.dumps(files))
    wanted = {SUBJECTS[name][0] for name in args.only or SUBJECTS}
    courses: dict[str, list[dict]] = {}
    for file in files:
        if (info := describe(file)) and info["subject"] in wanted:
            courses.setdefault(info["subject"], []).append(info)

    database = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=5000)[settings.mongodb_database]
    bucket = gridfs.GridFSBucket(database, "fs")
    for subject, items in courses.items():
        if args.apply:
            print(f"{subject}: {dict(import_course(subject, items, database, bucket))}", flush=True)
        else:
            print(f"{subject}: {len(items)} files, units {sorted({i['unit'] or 0 for i in items})}")
    if args.apply:
        # Older materials of the other subjects stay, under one spelling per course
        for name in database.pes_materials.distinct("subject"):
            if (course := find_course(name)) and course["name"] != name:
                database.pes_materials.update_many({"subject": name}, {"$set": {"subject": course["name"]}})


if __name__ == "__main__":
    main()
