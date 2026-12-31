# Axiona setup

You need Node.js 20+, Python 3.12, MongoDB and [Ollama](https://ollama.com).

## 1. API (`server/`)

```sh
cd server
npm ci
cp .env.example .env    # then set JWT_SECRET to the output of: openssl rand -hex 32
```

The API won't start without a `JWT_SECRET` of at least 32 characters.

## 2. AI service (`rag/`)

```sh
cd rag
python3.12 -m venv .venv
.venv/bin/pip install -e '.[dev]'
cp .env.example .env    # optional, the defaults match a local install
ollama pull qwen2.5:7b
ollama pull nomic-embed-text
```

It runs on port 8010.

## 3. Web app (`client/`)

```sh
cd client
npm ci
```

## Run everything

Start MongoDB and Ollama, then from the repository root:

```sh
node start-all.js
```

Open http://localhost:5173 and create an account.

## Tests

```sh
cd server && npm test       # needs MongoDB; uses its own temporary databases
cd client && npm run build
cd rag && .venv/bin/pytest
```

## Syllabus

Courses, units and topics live in `rag/axiona_rag/curriculum.json`. After changing the mapping PDF, rebuild it:

```sh
cd rag
.venv/bin/python scripts/build_curriculum.py "../Cource and syllabus maping.pdf"
```

## Metadata scripts

`StudyPES_material_retrival/` and `META_dataretreval_libreary_refrences/` read `PERPLEXITY_API_KEY`, `PERPLEXITY_MODEL` and `GOOGLE_API_KEY` from a `.env` file in their own folder.

Never commit `.env` files.
