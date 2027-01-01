"""Compare search strategies on questions whose evidence pages are known.

    .venv/bin/python scripts/evaluate.py ../evaluation/questions/os.json --out ../evaluation/os-retrieval.json

A result counts as relevant when its (PDF, page) is listed as evidence. Several passages from
one page count once. The question papers themselves must never be in the index.
"""

import argparse
import json
import math
import random
import sys
import time
from datetime import date
from pathlib import Path
from statistics import mean, median

import httpx

# macOS can hide the installed link to this package, which makes Python skip it
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from axiona_rag.curriculum import find_course
from axiona_rag.documents import CourseLibrary, DocumentStore
from axiona_rag.index import STRATEGIES, rerank
from axiona_rag.settings import settings

DEPTH = 10


def ranked_pages(passages) -> list[tuple[str, int]]:
    return list(dict.fromkeys((p.pdf_id, p.page) for p in passages))[:DEPTH]


def score(pages: list[tuple[str, int]], relevant: set[tuple[str, int]]) -> dict[str, float]:
    hits = [page in relevant for page in pages]
    first = next((rank for rank, hit in enumerate(hits, start=1) if hit), None)
    gain = sum(1 / math.log2(rank + 1) for rank, hit in enumerate(hits, start=1) if hit)
    ideal = sum(1 / math.log2(rank + 1) for rank in range(1, min(len(relevant), DEPTH) + 1))
    return {
        "hit@1": float(any(hits[:1])),
        "hit@5": float(any(hits[:5])),
        # out of the 5 places available, so questions with many evidence pages can still reach 1
        "recall@5": sum(hits[:5]) / min(5, len(relevant)),
        "mrr@10": 1 / first if first else 0.0,
        "ndcg@10": gain / ideal,
    }


def interval(values: list[float], rounds: int = 2000) -> list[float]:
    """95% bootstrap interval of the mean."""
    rng = random.Random(0)
    means = sorted(mean(rng.choices(values, k=len(values))) for _ in range(rounds))
    return [round(means[int(rounds * 0.025)], 3), round(means[int(rounds * 0.975)], 3)]


def strict(search):
    """The app falls back to keywords when embedding fails. Here that would give a wrong row without a word."""
    def wrapped(query: str) -> list[int]:
        try:
            return search(query)
        except httpx.HTTPError as error:
            raise SystemExit(f"Embedding failed, is Ollama running? {error}") from error
    return wrapped


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("dataset")
    parser.add_argument("--embedding", nargs="+", default=[settings.embedding_model])
    parser.add_argument("--out")
    parser.add_argument("--misses", action="store_true", help="show the top pages for questions with no hit in 5")
    args = parser.parse_args()

    dataset = json.loads(Path(args.dataset).read_text())
    course = find_course(dataset["course"])
    rerank("warm up", ["warm up"])
    rows, per_question = [], {}
    for number, model in enumerate(args.embedding):
        settings.embedding_model = model
        library = CourseLibrary(DocumentStore())
        library.add_vectors(course)
        index = library.get(course)
        if index.vectors is None:
            raise SystemExit(f"No vectors for {model}")
        index.dense = strict(index.dense)
        for strategy in STRATEGIES:
            if strategy == "keyword" and number:
                continue
            name = strategy if strategy == "keyword" else f"{strategy} ({model.split('/')[-1]})"
            index.search("warm up", strategy=strategy)
            results, times = [], []
            for item in dataset["questions"]:
                relevant = {(pdf, page) for pdf, pages in item["evidence"].items() for page in pages}
                start = time.perf_counter()
                found = index.search(item["question"], limit=30, strategy=strategy)
                times.append((time.perf_counter() - start) * 1000)
                pages = ranked_pages(found)
                results.append(score(pages, relevant))
                if args.misses and not results[-1]["hit@5"]:
                    print(f"miss [{name}] {item['id']} {item['question']} -> {pages[:5]}, expected {sorted(relevant)[:6]}")
            metrics = {key: round(mean(r[key] for r in results), 3) for key in results[0]}
            rows.append({"strategy": name, **metrics, "ndcg@10_95%": interval([r["ndcg@10"] for r in results]),
                         "median_ms": round(median(times), 1), "max_ms": round(max(times), 1)})
            per_question[name] = [round(r["ndcg@10"], 3) for r in results]
    report = {
        "date": date.today().isoformat(), "course": course["name"], "labels": dataset["status"],
        "questions": len(dataset["questions"]), "passages": len(index.passages), "results": rows,
        "ndcg@10_per_question": per_question,
    }
    print("| strategy | hit@1 | hit@5 | recall@5 | MRR | NDCG@10 | 95% range | median ms |\n|---|---|---|---|---|---|---|---|")
    for r in rows:
        print(f"| {r['strategy']} | {r['hit@1']:.2f} | {r['hit@5']:.2f} | {r['recall@5']:.2f} | {r['mrr@10']:.2f} "
              f"| {r['ndcg@10']:.2f} | {r['ndcg@10_95%'][0]:.2f}–{r['ndcg@10_95%'][1]:.2f} | {r['median_ms']:.0f} |")
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(json.dumps(report, indent=1) + "\n")


if __name__ == "__main__":
    main()
