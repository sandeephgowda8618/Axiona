# Axiona setup

You need Node.js 20+, Python 3.12, MongoDB and [Ollama](https://ollama.com).

## 1. API (`server/`)

```sh
cd server
npm ci
cp .env.example .env    # then set JWT_SECRET to the output of: openssl rand -hex 32
                        # and ADMIN_EMAILS to the emails that may open /admin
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

## Books, videos and course materials

With MongoDB running:

```sh
cd server
npm run catalog                 # shows what would change
npm run catalog -- --apply      # book names and the Tutorial Hub videos, from server/catalog/

cd ../rag
brew install tesseract          # optional, reads slides that are only pictures
.venv/bin/python scripts/import_drive.py DRIVE_FOLDER_ID            # shows what it would import
.venv/bin/python scripts/import_drive.py DRIVE_FOLDER_ID --apply    # add --only OS DBMS for some subjects
```

The Drive folder must be shared as "Anyone with the link". Both commands can be run again safely and delete nothing; older copies are hidden. Downloads stay in `rag/.cache/drive`, which you can delete afterwards.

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
