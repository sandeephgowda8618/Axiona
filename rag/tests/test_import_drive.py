import importlib.util
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "import_drive.py"
spec = importlib.util.spec_from_file_location("import_drive", SCRIPT)
drive = importlib.util.module_from_spec(spec)
spec.loader.exec_module(drive)


def test_subject_unit_and_title_come_from_the_path():
    file = drive.describe({"id": "x", "path": "/SEM4/OS/Unit2/Unit 2 Lecture 24 - Threads.pdf"})
    assert (file["subject"], file["semester"], file["unit"]) == ("Operating Systems", 4, 2)
    assert drive.make_title(file, [""]) == "Operating Systems - Unit 2: Lecture 24 - Threads"


def test_course_codes_are_removed_from_titles():
    file = drive.describe({"id": "x", "path": "/SEM6/CC/Unit1/UE23CS351B_CC_PKA_Lecture 11_SaaS.pdf"})
    assert drive.make_title(file, [""]) == "Cloud Computing - Unit 1: Lecture 11 SaaS"


def test_exam_papers_and_unknown_folders_are_left_out():
    for path in ("/SEM4/OS/PYQ_OS/OS PAPER (1).pdf", "/SEM5/DBMS/Unit1/Question Bank.pdf", "/Other/notes.pdf", "/SEM4/OS/a.docx"):
        assert drive.describe({"id": "x", "path": path}) is None


def test_numbered_files_take_their_title_from_the_topic_slide():
    file = drive.describe({"id": "x", "path": "/SEM4/DAA/Unit1/7_8.pdf"})
    texts = ["Design and Analysis of Algorithms\nDr. A Lecturer\nDepartment of Computer Science", "DESIGN AND ANALYSIS OF ALGORITHMS\nBubble Sort\nDepartment of Computer Science"]
    assert drive.make_title(file, texts) == "Design and Analysis of Algorithms - Unit 1: Lecture 7-8: Bubble Sort"


def test_the_same_slide_from_pdf_and_powerpoint_has_one_key():
    slide = "Deadlock can arise if four conditions hold simultaneously"
    assert drive.page_keys([slide]) == drive.page_keys([slide.replace(" ", "\n ").upper()])
    assert drive.page_keys(["too short"]) == []


def test_a_lecture_title_that_wraps_is_kept_whole():
    file = drive.describe({"id": "x", "path": "/SEM5/DA/Unit4/1.pdf"})
    texts = ["DATA ANALYTICS\nUNIT-4\nLecture 56: Introduction to\nRecommendation Systems\nDepartment of Computer Science"]
    assert drive.make_title(file, texts) == "Data Analytics - Unit 4: Lecture 56: Introduction to Recommendation Systems"
    texts = ["DATA ANALYTICS\nLecture 25: Multiple Linear Regression\nA Lecturer\nDepartment of Computer Science"]
    assert drive.make_title(file, texts).endswith("Lecture 25: Multiple Linear Regression")


def test_the_topic_comes_from_the_title_slide_and_lock_files_are_skipped():
    file = drive.describe({"id": "x", "path": "/DSA/DSA-U1-17/DSA-U1-10.ppsx"})
    texts = ["DATA STRUCTURES AND ITS APPLICATIONS\nSkip List\nA Lecturer\nDepartment of Computer Science"]
    assert drive.make_title(file, texts) == "Data Structures and its Applications - Unit 1: Lecture 10: Skip List"
    assert drive.describe({"id": "x", "path": "/DSA/DSA-U1-17/.~DSA-U1-10.ppsx"}) is None
    assert drive.describe({"id": "x", "path": "/Math/24f1234567.pdf"}) is None
