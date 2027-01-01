# Retrieval benchmark: Operating Systems

Which search method finds the right slide for a real exam question?

- **Questions:** 65, reworded or shortened from PES end-semester papers (2023-2024). The papers are not in the search index and are not published here.
- **Material:** the 57 Operating Systems PDFs from the Drive, 966 pages, 974 passages.
- **Relevant pages:** 221, chosen by Claude from the text of the pages before any search was run. **They have not been checked by a person yet**, so treat the numbers as provisional. An earlier version used other slides, was rejected on review and has been replaced.
- **hit@5:** share of questions with a relevant slide in the first five. **95% range:** bootstrap interval for NDCG@10.

| strategy | hit@1 | hit@5 | recall@5 | MRR | NDCG@10 | 95% range | median ms |
|---|---|---|---|---|---|---|---|
| keyword | 0.61 | 0.91 | 0.67 | 0.74 | 0.67 | 0.60–0.73 | 0 |
| dense (nomic-embed-text) | 0.75 | 0.97 | 0.80 | 0.86 | 0.80 | 0.75–0.84 | 20 |
| hybrid (nomic-embed-text) | 0.72 | 0.98 | 0.80 | 0.83 | 0.77 | 0.71–0.82 | 20 |
| hybrid+rerank (nomic-embed-text) | 0.77 | 0.92 | 0.76 | 0.84 | 0.78 | 0.71–0.84 | 100 |
| dense (bge-small-en-v1.5) | 0.63 | 0.89 | 0.68 | 0.74 | 0.68 | 0.60–0.74 | 2 |
| hybrid (bge-small-en-v1.5) | 0.75 | 0.94 | 0.73 | 0.84 | 0.74 | 0.68–0.81 | 2 |
| hybrid+rerank (bge-small-en-v1.5) | 0.77 | 0.92 | 0.76 | 0.84 | 0.79 | 0.72–0.85 | 81 |

## Reading it

- The app uses **hybrid search with `nomic-embed-text`**: it has the highest hit@5, and its keyword half still works while vectors are being built.
- Dense search with the same model is as good. 65 questions cannot separate the best rows, whose ranges overlap.
- Keyword search alone is weaker.
- The cross-encoder reranker (`ms-marco-MiniLM-L-6-v2`) gave no measurable gain and is several times slower, so the app does not use it.
- Two ideas were tried and left out: dropping title and "Thank you" slides, and adding the lecture's name to every passage. Each moved NDCG@10 by 0.02 or less.

## Limits

One subject, slides only, search only: answer quality is not measured here.

## Run it again

```sh
cd rag
.venv/bin/pip install -e '.[research]'
.venv/bin/python scripts/evaluate.py ../evaluation/questions/os.json --embedding nomic-embed-text BAAI/bge-small-en-v1.5
```

Ollama has to be running: the script stops if it is not. The question file is kept in the git-ignored `evaluation/questions/` folder.
