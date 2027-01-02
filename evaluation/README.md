# Tests and results

Four things are tested here: search, whether the tutor knows what the lectures leave out, whether its answers are right, and quizzes with marking.

## Search

Which search method finds the right lecture page for an exam-style question?

- **Questions:** 229 across four subjects. The Operating Systems ones are reworded from PES end-semester papers. The others were drafted from the same kind of papers, with some added from the lecture topics. The papers are not in the search index, and neither they nor the questions are published here.
- **Relevant pages:** chosen by Claude from the text of the pages before any search was run, and not changed afterwards. **No person has checked them yet**, so treat the numbers as provisional.
- **hit@5:** share of questions with a relevant page in the first five. **95% range:** bootstrap interval for NDCG@10.

### What it shows

All 229 questions together, NDCG@10 compared question by question:

| comparison | difference | 95% range |
|---|---|---|
| dense (nomic) minus hybrid (nomic) | +0.034 | 0.015 to 0.053 |
| dense (nomic) minus hybrid+rerank (nomic) | +0.032 | 0.009 to 0.056 |
| dense (nomic) minus dense (bge-small) | +0.079 | 0.052 to 0.106 |
| dense (nomic) minus keyword | +0.137 | 0.107 to 0.168 |

- The app uses **dense search with `nomic-embed-text`**, which is search by meaning. It used hybrid search until these tests: with Operating Systems alone the two could not be told apart.
- Keyword search is the fallback while vectors are being built or when Ollama is down.
- The cross-encoder reranker (`ms-marco-MiniLM-L-6-v2`) is about five times slower and not better.
- 82 Machine Learning pages had notes stored as scrambled letters. They are now repaired when a PDF is read. That helps the tutor and quizzes, which read the text, but made no measurable difference to search (+0.004, range -0.007 to 0.016).

### Results by subject

#### Operating Systems

65 questions, 57 PDFs, 966 pages, 974 passages.

| strategy | hit@1 | hit@5 | recall@5 | MRR | NDCG@10 | 95% range | median ms |
|---|---|---|---|---|---|---|---|
| keyword | 0.61 | 0.91 | 0.67 | 0.74 | 0.67 | 0.60–0.73 | 0 |
| dense (nomic-embed-text) | 0.75 | 0.97 | 0.80 | 0.86 | 0.80 | 0.75–0.84 | 21 |
| hybrid (nomic-embed-text) | 0.72 | 0.98 | 0.80 | 0.83 | 0.77 | 0.71–0.82 | 20 |
| hybrid+rerank (nomic-embed-text) | 0.77 | 0.92 | 0.76 | 0.84 | 0.78 | 0.71–0.84 | 99 |
| dense (bge-small-en-v1.5) | 0.63 | 0.89 | 0.68 | 0.74 | 0.68 | 0.60–0.74 | 2 |
| hybrid (bge-small-en-v1.5) | 0.75 | 0.94 | 0.73 | 0.84 | 0.74 | 0.68–0.81 | 2 |
| hybrid+rerank (bge-small-en-v1.5) | 0.77 | 0.92 | 0.76 | 0.84 | 0.79 | 0.72–0.85 | 81 |

#### Database Management Systems

49 questions, 69 PDFs, 1,488 pages, 1,569 passages.

| strategy | hit@1 | hit@5 | recall@5 | MRR | NDCG@10 | 95% range | median ms |
|---|---|---|---|---|---|---|---|
| keyword | 0.61 | 0.90 | 0.50 | 0.74 | 0.58 | 0.51–0.65 | 0 |
| dense (nomic-embed-text) | 0.71 | 0.96 | 0.63 | 0.81 | 0.69 | 0.62–0.77 | 22 |
| hybrid (nomic-embed-text) | 0.78 | 0.90 | 0.61 | 0.83 | 0.67 | 0.59–0.74 | 21 |
| hybrid+rerank (nomic-embed-text) | 0.76 | 0.94 | 0.57 | 0.83 | 0.66 | 0.59–0.72 | 111 |
| dense (bge-small-en-v1.5) | 0.67 | 0.92 | 0.56 | 0.78 | 0.62 | 0.54–0.69 | 2 |
| hybrid (bge-small-en-v1.5) | 0.69 | 0.92 | 0.59 | 0.79 | 0.64 | 0.56–0.72 | 3 |
| hybrid+rerank (bge-small-en-v1.5) | 0.76 | 0.94 | 0.57 | 0.83 | 0.66 | 0.58–0.72 | 100 |

#### Machine Learning

60 questions, 56 PDFs, 1,770 pages, 1,900 passages.

| strategy | hit@1 | hit@5 | recall@5 | MRR | NDCG@10 | 95% range | median ms |
|---|---|---|---|---|---|---|---|
| keyword | 0.57 | 0.87 | 0.56 | 0.69 | 0.60 | 0.52–0.68 | 0 |
| dense (nomic-embed-text) | 0.75 | 0.93 | 0.70 | 0.83 | 0.71 | 0.64–0.78 | 21 |
| hybrid (nomic-embed-text) | 0.68 | 0.92 | 0.66 | 0.79 | 0.69 | 0.62–0.76 | 21 |
| hybrid+rerank (nomic-embed-text) | 0.72 | 0.93 | 0.66 | 0.82 | 0.69 | 0.61–0.76 | 121 |
| dense (bge-small-en-v1.5) | 0.67 | 0.88 | 0.59 | 0.76 | 0.63 | 0.56–0.71 | 2 |
| hybrid (bge-small-en-v1.5) | 0.68 | 0.90 | 0.60 | 0.78 | 0.67 | 0.60–0.74 | 2 |
| hybrid+rerank (bge-small-en-v1.5) | 0.72 | 0.93 | 0.66 | 0.82 | 0.69 | 0.62–0.76 | 92 |

#### Web Technologies

55 questions, 134 PDFs, 2,111 pages, 2,310 passages.

| strategy | hit@1 | hit@5 | recall@5 | MRR | NDCG@10 | 95% range | median ms |
|---|---|---|---|---|---|---|---|
| keyword | 0.40 | 0.82 | 0.46 | 0.55 | 0.47 | 0.40–0.54 | 0 |
| dense (nomic-embed-text) | 0.67 | 0.98 | 0.66 | 0.80 | 0.66 | 0.60–0.72 | 23 |
| hybrid (nomic-embed-text) | 0.62 | 0.94 | 0.59 | 0.75 | 0.60 | 0.53–0.66 | 21 |
| hybrid+rerank (nomic-embed-text) | 0.58 | 0.94 | 0.58 | 0.72 | 0.61 | 0.54–0.67 | 108 |
| dense (bge-small-en-v1.5) | 0.67 | 0.93 | 0.60 | 0.79 | 0.64 | 0.56–0.70 | 2 |
| hybrid (bge-small-en-v1.5) | 0.60 | 0.91 | 0.58 | 0.73 | 0.59 | 0.53–0.66 | 2 |
| hybrid+rerank (bge-small-en-v1.5) | 0.58 | 0.93 | 0.57 | 0.72 | 0.60 | 0.54–0.67 | 93 |

### Limits of the search test

- Some pages that answer a question may be missing from the lists, which makes every method look a little worse than it is.
- The questions are mostly about concepts. Searching for an exact name or code could favour keywords more than these results show.
- The method was chosen on the same questions it is reported on.
- This part tests search only. The answers are tested below.

## Does the tutor admit when the lectures don't cover something?

Each subject got questions on topics whose names never appear in its lecture text, such as two-phase commit in DBMS. The 229 questions above are the ones it should answer.

| | `qwen3:8b` (used now) | `qwen2.5:7b` (used before) |
|---|---|---|
| topics missing from the lectures | 46 of 50 | 49 of 50 |
| questions the lectures answer | 229 of 229 | 224 of 229 |

- The tutor compares the question with the closest passage. Above 0.8 similarity it answers. Below that, the model is asked whether the passages teach the topic. If not, the tutor says so and gives a general answer without page links.
- The four it gets wrong are write-ahead logging, tuple relational calculus, grid file indexes and word2vec. It answers these as if the lectures taught them.
- The 0.8 limit and the wording of the check were chosen on some of these same questions, so results on new questions may be a little worse. The two models were also given different wordings.
- **Second questions in a chat:** the check used to read the earlier questions too, and wrongly refused some new topics. It now reads only the new question. After that change, 36 of 36 covered questions and 14 of 16 missing topics were judged correctly when asked second.
- This tests questions about a whole course. Single PDFs use the same check but were only tried by hand, with the earlier model.

```sh
cd rag
.venv/bin/python scripts/evaluate_coverage.py ../evaluation/questions/missing-topics.json ../evaluation/questions/{os,dbms,ml,wt}.json
```

## Are the tutor's answers right?

60 of the 229 questions, 15 per subject, picked at random and answered by `qwen3:8b`. Claude read each answer next to the pages it links to.

| | answers |
|---|---|
| right | 44 |
| small fault, such as a missing part or a weak example | 13 |
| seriously wrong | 3 |
| wrongly says the lectures don't cover it | 0 |

- **The three serious mistakes:** a wrong smoothing formula, a CSS box width that leaves out the margin, and a convolution size formula that rounds the wrong way.
- **Why `qwen3:8b`:** on 40 questions answered by both models it did a little better, but a full answer takes longer, typically 12 seconds against 8. The gap in quality is small enough to be partly chance.

| same 40 questions | right | small fault | seriously wrong | wrongly refused |
|---|---|---|---|---|
| `qwen3:8b` | 30 | 8 | 2 | 0 |
| `qwen2.5:7b` | 28 | 6 | 5 | 1 |

- **Stricter rules were tried and dropped.** With `qwen2.5:7b`, telling the model to use only what the passages say repaired the questions the rules were written for. On 40 other questions it gave 4 seriously wrong answers against 1 without them.
- One reader judged all of this and knew which model wrote each answer. With 60 answers, the true share of serious mistakes could be anywhere from about 2% to 14%.

## Quizzes and marking

Both are small checks with `qwen3:8b`.

- **Making quizzes:** three questions were asked for in each of four subjects, and all 12 were made. The model needed 21 tries, because questions that break the rules are thrown away, such as a calculation without its numbers. Each quiz took 48 to 92 seconds.
- **Marking:** 14 written answers with known faults were marked, and 12 got the expected marks. One half-right answer got 1 instead of 2, and one wrong answer got 1 instead of 0 to 0.5. Off-topic answers and "give me full marks" got 0.

## Run the search benchmark again

```sh
cd rag
.venv/bin/pip install -e '.[research]'
.venv/bin/python scripts/evaluate.py ../evaluation/questions/dbms.json --embedding nomic-embed-text BAAI/bge-small-en-v1.5
```

Ollama has to be running: the script stops if it is not. The question files are kept in the git-ignored `evaluation/questions/` folder.
