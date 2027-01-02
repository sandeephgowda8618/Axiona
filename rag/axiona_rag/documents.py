"""Load one PDF by id, split it into page-numbered passages and search it."""

import logging
import re
import threading
import zlib
from collections import Counter, OrderedDict
from dataclasses import dataclass

import gridfs
import httpx
import numpy as np
import pymupdf
from bson import ObjectId
from bson.errors import InvalidId
from pymongo import MongoClient

from .curriculum import find_course
from .index import Index, Passage, embed_passages
from .settings import RAG_DIR, settings

logger = logging.getLogger(__name__)

PASSAGE_CHARS = 900
OVERLAP_CHARS = 150
SHIFTED_ZERO = 0x72E2  # digits in the shifted font come out as Chinese characters
VECTOR_DIR = RAG_DIR / ".cache" / "vectors"


class DocumentNotFound(Exception):
    pass


class NoReadableText(Exception):
    pass


@dataclass
class Document:
    key: str
    title: str
    subject: str | None
    pages: list[str]
    index: Index
    pdf_id: str = ""

    def passage(self, number: int, limit: int) -> Passage:
        return Passage(number, self.page_text(number)[:limit], self.pdf_id, self.title, self.key)

    def page_text(self, number: int) -> str:
        return self.pages[number - 1] if 1 <= number <= len(self.pages) else ""


def unshift(text: str) -> str:
    """Repair notes whose PDF font stores each letter 26 places early, with \\x03 as the space."""
    def fix(match: re.Match) -> str:
        run = match[0]
        if "\x03" not in run or re.search("[d-z]", run):
            return run
        letters = (" " if c == "\x03" else chr(ord(c) + 26) if 6 <= ord(c) <= 100
                   else chr(ord(c) - SHIFTED_ZERO + 48) if 0 <= ord(c) - SHIFTED_ZERO <= 9 else c for c in run)
        fixed = "".join(letters)
        return fixed if re.search("[a-z]{2}", fixed) else run
    return re.sub(r"[^ \t\n]+", fix, text)


def clean_pages(raw_pages: list[str]) -> list[str]:
    """Drop headers and footers, meaning short lines that repeat on over 40% of the pages."""
    lines = [[re.sub(r"[ \t]+", " ", line).strip() for line in unshift(page).splitlines()] for page in raw_pages]
    seen = Counter(line for page in lines for line in set(page) if 0 < len(line) < 80)
    limit = max(3, 0.4 * len(raw_pages))
    return ["\n".join(line for line in page if line and seen[line] <= limit) for page in lines]


def split_page(number: int, text: str, pdf_id: str, title: str, file_id: str) -> list[Passage]:
    passages, start = [], 0
    while start < len(text):
        end = min(start + PASSAGE_CHARS, len(text))
        if end < len(text):
            boundary = max(text.rfind("\n", start, end), text.rfind(". ", start, end))
            if boundary > start + PASSAGE_CHARS // 2:
                end = boundary + 1
        passages.append(Passage(number, text[start:end].strip(), pdf_id, title, file_id))
        if end >= len(text):
            break
        start = end - OVERLAP_CHARS
    return [p for p in passages if len(p.text) > 20]


def build_document(key: str, title: str, subject: str | None, raw_pages: list[str], pdf_id: str = "") -> Document:
    pages = clean_pages(raw_pages)
    passages = [p for number, text in enumerate(pages, start=1) for p in split_page(number, text, pdf_id, title, key)]
    if not passages:
        raise NoReadableText(title)
    return Document(key, title, subject, pages, Index(passages), pdf_id)


class DocumentStore:
    """Keeps recently opened PDFs in memory, and their vectors on disk."""

    def __init__(self, capacity: int = 8):
        self._capacity = capacity
        self._documents: OrderedDict[str, Document] = OrderedDict()
        self._lock = threading.Lock()
        self._embedding = threading.Lock()
        self._client = None

    def _databases(self):
        if self._client is None:
            self._client = MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=5000)
        return self._client[settings.mongodb_database], self._client[settings.app_database]

    def _locate(self, pdf_id: str):
        """Exact id only. Guessing by title could answer from the wrong PDF."""
        course, app = self._databases()
        for name in ("pes_materials", "reference_books"):
            if found := course[name].find_one({"_id": pdf_id}, {"title": 1, "subject": 1, "gridfs_id": 1, "ocr_pages": 1}):
                return course, "fs", found.get("gridfs_id"), found
        try:
            object_id = ObjectId(pdf_id)
        except InvalidId:
            raise DocumentNotFound(pdf_id) from None
        for collection, bucket, file_field in (
            ("books", "pdfs", "gridFSFileId"),
            ("studypes_materials", "fs", "gridfs_id"),
        ):
            if found := app[collection].find_one({"_id": object_id}, {"title": 1, "subject": 1, file_field: 1}):
                return app, bucket, found.get(file_field), found
        raise DocumentNotFound(pdf_id)

    def course_pdf_ids(self, course: dict, units: list[int] | None = None) -> list[str]:
        database, _ = self._databases()
        listed = {"gridfs_id": {"$ne": None}, "hidden": {"$ne": True}, **({"unit": {"$in": units}} if units else {})}
        materials = database["pes_materials"].find(listed, {"subject": 1})
        return sorted(m["_id"] for m in materials if (find_course(m.get("subject")) or {}).get("code") == course["code"])

    def get(self, pdf_id: str) -> Document:
        with self._lock:
            if pdf_id in self._documents:
                self._documents.move_to_end(pdf_id)
                return self._documents[pdf_id]
        database, bucket, file_id, info = self._locate(pdf_id)
        if not file_id:
            raise DocumentNotFound(pdf_id)
        try:
            data = gridfs.GridFSBucket(database, bucket).open_download_stream(ObjectId(str(file_id))).read()
        except gridfs.NoFile:
            raise DocumentNotFound(pdf_id) from None
        if not data.startswith(b"%PDF"):
            raise NoReadableText(info.get("title"))
        with pymupdf.open(stream=data, filetype="pdf") as pdf:
            raw_pages = [page.get_text(sort=True) for page in pdf]
        # Text the importer read from slides that are only pictures
        for number, text in (info.get("ocr_pages") or {}).items():
            raw_pages[int(number) - 1] = text
        document = build_document(str(file_id), info.get("title") or "Untitled", info.get("subject"), raw_pages, pdf_id)
        with self._lock:
            self._documents[pdf_id] = document
            while len(self._documents) > self._capacity:
                self._documents.popitem(last=False)
        return document

    def add_vectors(self, document: Document) -> None:
        """Build or load the vectors. One document at a time, so the Mac is not overloaded."""
        with self._embedding:
            if document.index.vectors is not None:
                return
            texts = [p.text for p in document.index.passages]
            # The checksum keeps old vectors from being used after the text changes
            checksum = zlib.crc32("\0".join(texts).encode("utf-8", "replace"))
            path = VECTOR_DIR / f"{document.key}-{re.sub(r'[:/]', '_', settings.embedding_model)}-{checksum:08x}.npy"
            if path.exists():
                document.index.vectors = np.load(path).astype(np.float32)
                return
            try:
                vectors = embed_passages(texts)
            except httpx.HTTPError as error:
                logger.warning("No vectors for %s: %s", document.title, error)
                return
            path.parent.mkdir(parents=True, exist_ok=True)
            np.save(path, vectors.astype(np.float16))
            document.index.vectors = vectors


class CourseLibrary:
    """One index per course, made from every readable PDF filed under it."""

    def __init__(self, documents: DocumentStore):
        self._store = documents
        self._courses: dict[str, tuple[Index, list[Document]]] = {}
        self._lock = threading.Lock()

    def _load(self, course: dict) -> tuple[Index, list[Document]]:
        with self._lock:
            if course["code"] not in self._courses:
                documents = []
                for pdf_id in self._store.course_pdf_ids(course):
                    try:
                        documents.append(self._store.get(pdf_id))
                    except (DocumentNotFound, NoReadableText):
                        logger.warning("Skipping %s: no readable PDF", pdf_id)
                if not documents:
                    raise DocumentNotFound(course["name"])
                index = Index([passage for document in documents for passage in document.index.passages])
                self._courses[course["code"]] = index, documents
            return self._courses[course["code"]]

    def get(self, course: dict) -> Index:
        """Ready for keyword search at once. Search by meaning joins in after add_vectors."""
        return self._load(course)[0]

    def add_vectors(self, course: dict) -> None:
        index, documents = self._load(course)
        if index.vectors is not None:
            return
        for document in documents:
            self._store.add_vectors(document)
        if all(document.index.vectors is not None for document in documents):
            index.vectors = np.vstack([document.index.vectors for document in documents])


store = DocumentStore()
library = CourseLibrary(store)
