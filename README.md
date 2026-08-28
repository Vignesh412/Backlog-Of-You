# The Backlog of You

> Remember why you saved it. Finish what you started.

The Backlog of You is an **intention-closure engine**. It turns saved papers, GitHub repositories, articles, videos, bookmarks, and notes into unfinished intentions, works out what “done” could mean, and recommends the smallest evidence-backed path forward.

The current product is deliberately focused on an **engineering-leader persona**. Its seeded decision workspace asks whether a support-platform team should adopt LangGraph for a production agent after `INC-2471`, under the architecture and security constraints in `ADR-042` and `SEC-19`. The goal is not to recommend a fashionable framework; it is to help a VP Engineering reach a defensible, reversible decision before an architecture review.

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
7. Lets the user ask questions across processed papers and receive verified page- and section-level citations.
8. Lets the user explicitly close, reopen, or revise the loop.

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
        Dense + identifier-aware sparse retrieval
        with measured reciprocal-rank fusion
        ↓
Claim extraction + citation verification
        ↓
Evidence-gated recommendations and abstention
        ↓
Grounded conversation with source citations
```

Current implementation details:

- Chunks target approximately 260 words and are capped at 420 words.
- Section headings are included in the embedded input.
- Embeddings use `text-embedding-3-small` at 768 dimensions, in batches of up to 64.
- Embeddings are currently stored in PostgreSQL `JSONB`.
- Dense cosine similarity and BM25-style sparse matching are calculated after optional paper and section filtering.
- Sparse tokenization preserves identifiers such as `Recall@5`, `text-embedding-3-small`, and `owner/repository`.
- Hybrid retrieval uses reciprocal-rank fusion. Dense remains the default until the labeled evaluation set shows that hybrid improves Recall@5 for the current corpus; set `RESEARCH_RETRIEVAL_MODE=hybrid` only after it earns promotion.
- Verification supports `SUPPORTED`, `PARTIALLY_SUPPORTED`, `UNSUPPORTED`, and `CONTRADICTED`.
- Unsupported claims are suppressed from consumer recommendations.
- “Ask your backlog” retrieves saved passages, drafts an answer, and runs a separate citation-verification pass before showing it.
- If the cited evidence does not establish the answer, the assistant abstains instead of falling back to model knowledge.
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

### 4. Start the application

```bash
pnpm dev
```

This starts both services together:

- API: `http://localhost:8080`
- Web application: `http://localhost:25529`

Open [http://localhost:25529](http://localhost:25529).

To run the services separately for debugging, use two terminals:

```bash
pnpm run dev:api
pnpm run dev:web
```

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

The developer evaluation view contains deterministic MVP checks for completion-type compatibility and minimum-path selection, plus a dense/sparse/hybrid Recall@5 experiment. Identifier-heavy cases are labeled separately, and hybrid is recommended only when it beats dense retrieval on the saved corpus. The displayed seeded results are not claims of general model accuracy. Intention clustering, Recall@5, citation support, and abstention remain unscored until enough labeled cases exist.

The first retrieval experiment uses the committed [API retrieval implementation source](test-data/api-server-retrieval-implementation.md) and [semantic/identifier comparison cases](evals/retrieval-comparison-set.json). This lets the project measure whether literal matching improves queries for identifiers such as `retrieveEvidenceWithMode` and `RESEARCH_RETRIEVAL_MODE` instead of assuming dense retrieval is sufficient.

The [engineering-leader decision set](evals/engineering-leader-decision-set.json) adds persona-specific success and failure cases for `INC-2471`, `ADR-042`, `SEC-19`, `refund_approval`, `PostgresSaver`, `thread_id`, and `PERF-88`. It also includes a required abstention case for an unsupported SOC 2 claim. These cases make the decision assistant measurable on the exact terminology that semantic-only retrieval commonly misses.

The committed [evaluation set](evals/README.md) includes both positive examples and negative cases that must be rejected. Its CLI runner exits with a failure status when actual behavior differs from the expected result.

## Walkthrough and test material

- [Week 2 submission write-up](docs/WEEK_2_SUBMISSION_WRITEUP.md)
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
