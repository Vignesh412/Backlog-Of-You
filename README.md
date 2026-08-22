# The Backlog of You

> Remember why you saved it. Finish what you started.

The Backlog of You is an **intention-closure engine**. It turns saved papers, GitHub repositories, articles, videos, bookmarks, and notes into unfinished intentions, works out what “done” could mean, and recommends the smallest evidence-backed path forward.

Instead of presenting another reading list, the product distinguishes four kinds of progress:

- **Learn** — understand something.
- **Decide** — make and record a choice.
- **Make** — create an artifact.
- **Do** — perform an action or run.

Closure remains under human control. The application can suggest that the user may be done, but it does not close an intention automatically.

## What the application does

1. Imports mixed saved resources without forcing them into source-specific workflows.
2. Groups related resources around a likely unfinished intention.
3. Suggests concrete completion criteria using Learn, Decide, Make, and Do.
4. Maps retrieved and verified evidence to those criteria.
5. Produces a time-aware shortest path using only resources that still move the intention forward.
6. Records meaningful completion details and recalls them when an intention is reopened.
7. Lets the user explicitly close, reopen, or revise the loop.

## RAG and memory architecture

The research pipeline is implemented in the API server:

```text
PDF or pasted text
        ↓
LlamaParse (with local PDF fallback)
        ↓
Page-preserved, heading-aware sections
        ↓
Sentence-boundary semantic chunks
        ↓
OpenAI text-embedding-3-small
        ↓
PostgreSQL chunk and embedding storage
        ↓
Metadata filters + cosine retrieval
        ↓
Claim extraction + citation verification
        ↓
Evidence-gated recommendations and abstention
```

Current implementation details:

- Chunks target approximately 260 words and are capped at 420 words.
- Section headings are included in the embedded input.
- Embeddings use `text-embedding-3-small` at 768 dimensions, in batches of up to 64.
- Embeddings are currently stored in PostgreSQL `JSONB`.
- Cosine similarity is calculated in application code after optional paper and section filtering.
- Verification supports `SUPPORTED`, `PARTIALLY_SUPPORTED`, `UNSUPPORTED`, and `CONTRADICTED`.
- Unsupported claims are suppressed from consumer recommendations.
- Mem0 stores durable personal progress context; it is not the evidence store and cannot silently complete work.
- The implemented LlamaIndex/LlamaCloud role is LlamaParse document extraction. The application owns chunking, embedding, retrieval, verification, and persistence.

For exact implementation details and current limitations, see [Product documentation](docs/PRODUCT_DOCUMENTATION.md).

## Technology

- React 19, TypeScript, Vite, and Tailwind CSS
- Express 5 and Zod
- PostgreSQL, Drizzle ORM, and Drizzle Kit
- OpenAI embeddings and language-model analysis
- LlamaCloud/LlamaParse for page-preserved PDF parsing
- Mem0 for durable user progress memory
- pnpm workspaces

## Run locally

### Prerequisites

- Node.js 20 or 22 LTS recommended
- pnpm
- PostgreSQL
- An OpenAI API key for embeddings and model-backed analysis
- Optional Mem0 and LlamaCloud API keys for their integrations

### 1. Install dependencies

```bash
pnpm install
```

If pnpm asks for permission to run dependency build scripts:

```bash
pnpm approve-builds
pnpm install
```

### 2. Configure the API

```bash
cp artifacts/api-server/.env.example artifacts/api-server/.env
```

Edit `artifacts/api-server/.env` and provide the required values:

```dotenv
DATABASE_URL=postgresql://YOUR_USER@localhost:5432/backlog
OPENAI_API_KEY=YOUR_KEY
MEM0_API_KEY=YOUR_KEY
LLAMA_CLOUD_API_KEY=YOUR_KEY
PORT=8080
APP_BASE_URL=http://localhost:25529
SESSION_SECRET=replace-with-a-long-random-local-value
```

Do not put real secrets in `.env.example` or commit the `.env` file.

### 3. Create and prepare PostgreSQL

Create a database named `backlog`, then apply the schema:

```bash
createdb backlog
pnpm --filter @workspace/db run push
```

If the database already exists, skip `createdb backlog`.

### 4. Start the API server

```bash
pnpm --filter @workspace/api-server dev
```

The API runs at `http://localhost:8080`.

### 5. Start the web application

In a second terminal:

```bash
PORT=25529 BASE_PATH=/ pnpm --filter @workspace/backlog-of-you dev
```

Open [http://localhost:25529](http://localhost:25529).

## Verification

Run the repository checks with:

```bash
pnpm run typecheck
pnpm run build
```

Run the compact success and failure-prevention evaluation set with:

```bash
pnpm run eval
```

The developer evaluation view contains deterministic MVP checks for completion-type compatibility and minimum-path selection. The displayed 6/6, 4/4, and 90% results come from the seeded RAG-evaluation scenario; they are not claims of general model accuracy. Intention clustering, Recall@5, citation support, and abstention remain unscored until enough labeled cases exist.

The committed [evaluation set](evals/README.md) includes both positive examples and negative cases that must be rejected. Its CLI runner exits with a failure status when actual behavior differs from the expected result.

## Walkthrough and test material

- [Product walkthrough](walkthrough/the-backlog-of-you-walkthrough.html)
- [Product documentation](docs/PRODUCT_DOCUMENTATION.md)
- [Research evaluation PDFs](test-data/README.md)

The walkthrough is a local, self-contained HTML presentation. Open it directly in a browser, or serve the repository with any static file server. Its final live-demo action expects the application at `http://localhost:25529`.

## Repository layout

```text
artifacts/backlog-of-you/   Consumer web application
artifacts/api-server/       API, RAG pipeline, evaluation, and integrations
lib/db/                     PostgreSQL schema and database access
docs/                       Product documentation
evals/                      Reproducible success and failure examples
test-data/                  Real papers used for research-path testing
walkthrough/                HTML product walkthrough
```

## Current scaling note

The MVP stores embeddings in `JSONB` and calculates cosine similarity in application code. A production-scale deployment should migrate this path to `pgvector` or another indexed vector store and validate behavior against a broader labeled evaluation set.
