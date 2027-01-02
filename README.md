# Axiona

Axiona is a study app for PES University computer science students. You read your lectures in it, ask questions about them, test yourself and follow a study plan, all from the real course material. The AI runs on your own computer with free models: no paid services and no API keys.

![The Axiona landing page](docs/images/landing.jpg)

## What it does

- **Workspace:** a PDF reader with a tutor beside it. Ask about a page, a selection, the whole PDF or the whole course. Answers link to the pages they came from, and formulas are shown as proper maths. If your lectures don't cover something, the tutor is built to say so.
- **Quizzes:** made from a subject, its units or a topic, from one PDF, or from your own text. Choose easy, medium or hard, and multiple choice, written or both.
- **Marking:** written answers are marked point by point, out of 4 (easy and medium) or 8 (hard). Treat the marks as a guide.
- **Roadmap:** a week-by-week plan of your real lectures, based on your goal, your hours and a short level check. Later quiz results update it.
- **Library:** lectures, notes, reference books and video tutorials, with your own notes and saved items.
- **Study together:** chat and video rooms.
- **Admin console:** manage users and content.

**The tutor** answering from Machine Learning lectures, with a link to the page:

![A tutor answer with a formula and a page link](docs/images/tutor.jpg)

**Marking** a written quiz answer point by point:

![A written answer marked 2.5 out of 4, with a comment on each point](docs/images/marking.jpg)

**The roadmap**, with a topic to go over after a weak quiz:

![A Machine Learning roadmap](docs/images/roadmap.jpg)

The student in these pictures is made up.

## How it is built

| Part | Folder | Made with |
|---|---|---|
| Web app | `client/` | React, TypeScript, Vite, Tailwind CSS |
| API | `server/` | Node.js, Express, MongoDB, Socket.IO, JWT sign-in |
| AI service | `rag/` | Python, FastAPI, PyMuPDF, Ollama |
| Search tests | `evaluation/` | results and how to run them |

The web app talks only to the API, and the API calls the AI service. PDFs are stored in MongoDB. The AI service splits each page into passages, finds the closest ones with `nomic-embed-text`, and writes answers and quizzes with `qwen3:8b`. If Ollama's embeddings are not available, it searches by keyword instead.

## Run it

You need Node.js 20+, Python 3.12, MongoDB and [Ollama](https://ollama.com). Follow [SETUP.md](SETUP.md) once, then start MongoDB and Ollama and run:

```sh
node start-all.js
```

Open http://localhost:5173 and create an account.

**No course files are included.** Lectures, books and exam papers belong to their authors, so a new install starts empty. SETUP.md explains how to import your own from a Google Drive folder.

## Results

**Claude, an AI, wrote or reworded most of the test questions and judged the results. No person has checked them yet, so treat these numbers as provisional.** The method and every table are in [evaluation/README.md](evaluation/README.md).

### Does search find the right page?

Tested on 229 exam-style questions. "Found" means a page that answers the question was in the first five results.

| Subject | Questions | Found |
|---|---|---|
| Operating Systems | 65 | 97% |
| Database Management Systems | 49 | 96% |
| Machine Learning | 60 | 93% |
| Web Technologies | 55 | 98% |

### Are the tutor's answers right?

60 answers, 15 per subject, read next to the lecture pages they link to.

| Result | Answers |
|---|---|
| Right | 44 |
| Small fault, such as a missing part | 13 |
| Seriously wrong | 3 |

All three serious mistakes were in formulas or worked sums. Check important calculations on the linked page.

### Does it know what the lectures don't cover?

| Questions | Judged correctly |
|---|---|
| The lectures answer it | 229 of 229 |
| The topic is missing from the lectures | 46 of 50 |

### Do quizzes and marking work?

These are small tests.

- **Quizzes:** all 12 questions asked for were made, across four subjects. A three-question quiz took 48 to 92 seconds on an M4 Pro Mac.
- **Marking:** 12 of 14 sample answers got the expected marks, and the other two were up to one mark off. Off-topic answers and answers that only asked for full marks got 0.

## Tests

```sh
cd server && npm test        # needs MongoDB
cd client && npm run build
cd rag && .venv/bin/pytest
```

The same checks run on GitHub for every push.

## Older files

`documentation/`, `docs/`, `META_dataretreval_libreary_refrences/` and `StudyPES_material_retrival/` come from earlier versions. The app does not need them, and much of what they describe has been replaced.
