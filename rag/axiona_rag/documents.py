"""Load one PDF by id, split it into page-numbered passages and search it."""

import logging
import math
import re
import threading
import time
from collections import Counter, OrderedDict
from dataclasses import dataclass, field

import gridfs
import httpx
import numpy as np
import pymupdf
from bson import ObjectId
from bson.errors import InvalidId
from pymongo import MongoClient

from .settings import RAG_DIR, settings

logger = logging.getLogger(__name__)

PASSAGE_CHARS = 900
OVERLAP_CHARS = 150
RRF_K = 60
VECTOR_DIR = RAG_DIR / ".cache" / "vectors"
STOPWORDS = set(
    "a an and are as at be by can do does for from has have how i in is it its me my of on or so that the their them "
    "then there these they this to was we what when where which who why will with you your explain describe define "
    "tell give about please".split()
)


class DocumentNotFound(Exception):
    pass


class NoReadableText(Exception):
    pass


@dataclass
class Passage:
    page: int
    text: str


@dataclass
class Document:
    key: str
    title: str
    subject: str | None
    pages: list[str]
    passages: list[Passage]
    words: list[Counter] = field(default_factory=list)
    document_frequency: Counter = field(default_factory=Counter)
    vectors: np.ndarray | None = None

    def page_text(self, number: int) -> str:
        return self.pages[number - 1] if 1 <= number <= len(self.pages) else ""


def tokens(text: str) -> list[str]:
    found = re.findall(r"[a-z0-9]+(?:[+#]+)?", text.lower())
    return [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in found if w not in STOPWORDS]


def clean_pages(raw_pages: list[str]) -> list[str]:
    """Drop headers and footers, meaning short lines that repeat on over 40% of the pages."""
    lines = [[re.sub(r"[ \t]+", " ", line).strip() for line in page.splitlines()] for page in raw_pages]
    seen = Counter(line for page in lines for line in set(page) if 0 < len(line) < 80)
    limit = max(3, 0.4 * len(raw_pages))
    return ["\n".join(line for line in page if line and seen[line] <= limit) for page in lines]


def split_page(number: int, text: str) -> list[Passage]:
    passages, start = [], 0
    while start < len(text):
        end = min(start + PASSAGE_CHARS, len(text))
        if end < len(text):
            boundary = max(text.rfind("\n", start, end), text.rfind(". ", start, end))
            if boundary > start + PASSAGE_CHARS // 2:
                end = boundary + 1
        passages.append(Passage(number, text[start:end].strip()))
        if end >= len(text):
            break
        start = end - OVERLAP_CHARS
    return [p for p in passages if len(p.text) > 20]


def build_document(key: str, title: str, subject: str | None, raw_pages: list[str]) -> Document:
    pages = clean_pages(raw_pages)
    passages = [passage for number, text in enumerate(pages, start=1) for passage in split_page(number, text)]
    if not passages:
        raise NoReadableText(title)
    document = Document(key, title, subject, pages, passages)
    document.words = [Counter(tokens(p.text)) for p in passages]
    document.document_frequency = Counter(word for words in document.words for word in words)
    return document


def keyword_ranking(document: Document, query: str) -> list[int]:
    """BM25 over the passages of this document, best first. Passages with no shared word are left out."""
    total = len(document.words)
    lengths = [sum(words.values()) for words in document.words]
    average = sum(lengths) / total or 1
    scores = []
    for index, words in enumerate(document.words):
        score = 0.0
        for word in set(tokens(query)):
            count = words.get(word, 0)
            if count:
                df = document.document_frequency[word]
                idf = math.log(1 + (total - df + 0.5) / (df + 0.5))
                score += idf * count * 2.2 / (count + 1.2 * (0.25 + 0.75 * lengths[index] / average))
        scores.append(score)
    return [i for i in sorted(range(total), key=lambda i: -scores[i]) if scores[i] > 0]


def embed(texts: list[str], attempts: int = 1) -> np.ndarray:
    for attempt in range(1, attempts + 1):
        try:
            response = httpx.post(
                f"{settings.ollama_base_url}/api/embed",
                json={"model": settings.embedding_model, "input": texts},
                timeout=120,
            )
            response.raise_for_status()
            break
        except httpx.HTTPError:
            # Ollama can fail briefly while it swaps models in a full memory
            if attempt == attempts:
                raise
            time.sleep(2 * attempt)
    vectors = np.array(response.json()["embeddings"], dtype=np.float32)
    return vectors / np.linalg.norm(vectors, axis=1, keepdims=True)


def search(document: Document, query: str, limit: int = 6) -> list[Passage]:
    """Fuse keyword and meaning rankings. Keyword search alone works while vectors are being built."""
    rankings = [keyword_ranking(document, query)[:30]]
    if document.vectors is not None:
        try:
            similarity = document.vectors @ embed([f"search_query: {query}"])[0]
            rankings.append([int(i) for i in np.argsort(-similarity)[:30]])
        except httpx.HTTPError as error:
            logger.warning("Searching by keyword only, embedding failed: %s", error)
    fused: Counter = Counter()
    for ranking in rankings:
        for rank, index in enumerate(ranking):
            fused[index] += 1 / (RRF_K + rank)
    return [document.passages[index] for index, _ in fused.most_common(limit)]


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
            if found := course[name].find_one({"_id": pdf_id}, {"title": 1, "subject": 1, "gridfs_id": 1}):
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
        document = build_document(str(file_id), info.get("title") or "Untitled", info.get("subject"), raw_pages)
        with self._lock:
            self._documents[pdf_id] = document
            while len(self._documents) > self._capacity:
                self._documents.popitem(last=False)
        return document

    def add_vectors(self, document: Document) -> None:
        """Build or load the vectors. One document at a time, so the Mac is not overloaded."""
        with self._embedding:
            if document.vectors is not None:
                return
            path = VECTOR_DIR / f"{document.key}-{settings.embedding_model.replace(':', '_')}-{len(document.passages)}.npy"
            if path.exists():
                document.vectors = np.load(path).astype(np.float32)
                return
            try:
                texts = [f"search_document: {p.text}" for p in document.passages]
                vectors = np.vstack([embed(texts[i : i + 32], attempts=4) for i in range(0, len(texts), 32)])
            except httpx.HTTPError as error:
                logger.warning("No vectors for %s: %s", document.title, error)
                return
            path.parent.mkdir(parents=True, exist_ok=True)
            np.save(path, vectors.astype(np.float16))
            document.vectors = vectors


store = DocumentStore()
