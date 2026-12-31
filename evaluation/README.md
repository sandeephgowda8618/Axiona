# Retrieval benchmark: Operating Systems

> **Withdrawn, 31 December 2026.** The slides marked as correct were reviewed and rejected, and the course
> material has since been replaced by the individual lectures from the Drive. The numbers below are kept only
> as a record. Do not use or quote them. New labels and a new run are needed.

Which search method finds the right slide for a real exam question?

- **Questions:** 65, reworded or shortened from PES end-semester papers (2023-2024). The papers are not in the search index and are not published here.
- **Material:** the four Operating Systems unit PDFs, 962 slides, 969 passages.
- **Relevant slides:** chosen by Claude from the slide titles before any search was run. **They have not been checked by a person yet**, so treat the numbers as provisional.
- **hit@5:** share of questions with a relevant slide in the first five. **95% range:** bootstrap interval for NDCG@10.

| strategy | hit@1 | hit@5 | recall@5 | MRR | NDCG@10 | 95% range | median ms |
|---|---|---|---|---|---|---|---|
| keyword | 0.61 | 0.91 | 0.66 | 0.75 | 0.67 | 0.60–0.73 | 0 |
| dense (nomic-embed-text) | 0.77 | 0.95 | 0.78 | 0.86 | 0.79 | 0.74–0.84 | 27 |
| hybrid (nomic-embed-text) | 0.72 | 0.98 | 0.80 | 0.84 | 0.78 | 0.72–0.83 | 27 |
| hybrid+rerank (nomic-embed-text) | 0.77 | 0.92 | 0.75 | 0.84 | 0.78 | 0.72–0.84 | 151 |
| dense (bge-small-en-v1.5) | 0.66 | 0.88 | 0.69 | 0.75 | 0.67 | 0.59–0.74 | 4 |
| hybrid (bge-small-en-v1.5) | 0.74 | 0.94 | 0.73 | 0.84 | 0.75 | 0.69–0.81 | 4 |
| hybrid+rerank (bge-small-en-v1.5) | 0.77 | 0.92 | 0.76 | 0.84 | 0.78 | 0.71–0.84 | 132 |

## Reading it

- The app uses **hybrid search with `nomic-embed-text`**: it has the highest hit@5 and needs no extra model.
- Keyword search alone is weaker, but it is what the app falls back to while vectors are being built.
- The cross-encoder reranker (`ms-marco-MiniLM-L-6-v2`) gave no measurable gain and is several times slower, so the app does not use it.
- The ranges of the best four or five rows overlap. 65 questions cannot separate them.

## Limits

One subject, slides only, search only: answer quality is not measured here.

## Run it again

```sh
cd rag
.venv/bin/pip install -e '.[research]'
.venv/bin/python scripts/evaluate.py ../materials/eval/os.json --embedding nomic-embed-text BAAI/bge-small-en-v1.5
```

The question file is kept in the git-ignored `materials/` folder.
