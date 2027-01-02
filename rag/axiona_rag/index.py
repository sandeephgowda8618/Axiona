"""Search over page-numbered passages. Used for one PDF and for a whole course."""

import logging
import math
import re
import threading
import time
from collections import Counter, defaultdict
from dataclasses import dataclass
from functools import lru_cache

import httpx
import numpy as np

from .settings import settings

logger = logging.getLogger(__name__)

RRF_K = 60
CANDIDATES = 30
STRATEGIES = ("keyword", "dense", "hybrid", "hybrid+rerank")
STOPWORDS = set(
    "a an and are as at be by can do does for from has have how i in is it its me my of on or so that the their them "
    "then there these they this to was we what when where which who why will with you your explain describe define "
    "tell give about please".split()
)


@dataclass(frozen=True)
class Passage:
    page: int
    text: str
    pdf_id: str = ""
    title: str = ""
    file_id: str = ""


def tokens(text: str) -> list[str]:
    found = re.findall(r"[a-z0-9]+(?:[+#]+)?", text.lower())
    return [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in found if w not in STOPWORDS]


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


@lru_cache(maxsize=2)
def _local_embedder(name: str):
    from fastembed import TextEmbedding

    return TextEmbedding(name)


def embed_passages(texts: list[str]) -> np.ndarray:
    """Models named like "BAAI/bge-small-en-v1.5" run through fastembed, others through Ollama."""
    if "/" in settings.embedding_model:
        return np.vstack(list(_local_embedder(settings.embedding_model).passage_embed(texts))).astype(np.float32)
    texts = [f"search_document: {text}" for text in texts]
    return np.vstack([embed(texts[i : i + 32], attempts=4) for i in range(0, len(texts), 32)])


def embed_query(query: str) -> np.ndarray:
    if "/" in settings.embedding_model:
        return next(iter(_local_embedder(settings.embedding_model).query_embed(query))).astype(np.float32)
    return embed([f"search_query: {query}"])[0]


_reranker_lock = threading.Lock()


@lru_cache(maxsize=1)
def _reranker():
    from fastembed.rerank.cross_encoder import TextCrossEncoder

    return TextCrossEncoder(settings.reranker_model)


def rerank(query: str, texts: list[str]) -> list[float]:
    with _reranker_lock:
        return list(_reranker().rerank(query, texts))


class Index:
    def __init__(self, passages: list[Passage], vectors: np.ndarray | None = None):
        self.passages = passages
        self.vectors = vectors
        self._postings: dict[str, list[tuple[int, int]]] = defaultdict(list)
        self._lengths = []
        for index, passage in enumerate(passages):
            words = Counter(tokens(passage.text))
            self._lengths.append(sum(words.values()))
            for word, count in words.items():
                self._postings[word].append((index, count))
        self._average = sum(self._lengths) / max(1, len(passages)) or 1

    def keyword(self, query: str) -> list[int]:
        """BM25, best first. Passages that share no word with the query are left out."""
        scores: Counter = Counter()
        for word in set(tokens(query)):
            postings = self._postings.get(word, [])
            idf = math.log(1 + (len(self.passages) - len(postings) + 0.5) / (len(postings) + 0.5))
            for index, count in postings:
                scores[index] += idf * count * 2.2 / (count + 1.2 * (0.25 + 0.75 * self._lengths[index] / self._average))
        return [index for index, _ in scores.most_common(CANDIDATES)]

    def dense(self, query: str) -> list[int]:
        similarity = self.vectors @ embed_query(query)
        return [int(index) for index in np.argsort(-similarity)[:CANDIDATES]]

    def closeness(self, query: str) -> float:
        """Similarity of the best passage, or 0 when it can't be measured."""
        if self.vectors is None:
            return 0.0
        try:
            return float((self.vectors @ embed_query(query)).max())
        except httpx.HTTPError:
            return 0.0

    def search(self, query: str, limit: int = 6, strategy: str = "dense") -> list[Passage]:
        """Searches by meaning, the best strategy in evaluation/. Falls back to keywords while vectors are being built or when Ollama is down."""
        if strategy not in STRATEGIES:
            raise ValueError(f"Unknown strategy: {strategy}")
        rankings = [] if strategy == "dense" else [self.keyword(query)]
        if strategy != "keyword" and self.vectors is not None:
            try:
                rankings.append(self.dense(query))
            except httpx.HTTPError as error:
                logger.warning("Searching by keyword only, embedding failed: %s", error)
        if not rankings:
            rankings = [self.keyword(query)]
        fused: Counter = Counter()
        for ranking in rankings:
            for rank, index in enumerate(ranking):
                fused[index] += 1 / (RRF_K + rank)
        order = [index for index, _ in fused.most_common(CANDIDATES)]
        if strategy == "hybrid+rerank" and order:
            scores = rerank(query, [self.passages[index].text for index in order])
            order = [index for _, index in sorted(zip(scores, order, strict=True), key=lambda pair: -pair[0])]
        return [self.passages[index] for index in order[:limit]]
