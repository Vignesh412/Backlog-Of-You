# The Backlog of You

An intention recovery engine — not a productivity app. Surfaces things a user saved with intent (articles, repos, videos, places, products) but never acted on, and resurfaces exactly ONE forgotten item per day.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/backlog-of-you run dev` — run the frontend (port 25529)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- Required env: `AI_INTEGRATIONS_GEMINI_BASE_URL`, `AI_INTEGRATIONS_GEMINI_API_KEY` — auto-set via Replit AI integrations
- Required env: `AI_INTEGRATIONS_OPENAI_BASE_URL`, `AI_INTEGRATIONS_OPENAI_API_KEY` — auto-set via Replit AI integrations

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Wouter + Framer Motion + Tailwind
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- AI: Gemini Flash (categorization, batch), OpenAI gpt-5-nano (curator + coach, daily)
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — source of truth for all API contracts
- `lib/db/src/schema/items.ts` — items table (backlog items)
- `lib/db/src/schema/rescueLogs.ts` — rescue_logs table (daily curator picks)
- `artifacts/api-server/src/lib/agents/categorization.ts` — Gemini batch categorization agent
- `artifacts/api-server/src/lib/agents/curator.ts` — OpenAI daily rescue curator agent
- `artifacts/api-server/src/lib/agents/coach.ts` — OpenAI coach first-step hint agent
- `artifacts/api-server/src/lib/parsers/` — bookmark HTML, GitHub, YouTube, manual text parsers
- `artifacts/api-server/src/routes/` — Express route handlers
- `artifacts/backlog-of-you/src/` — React frontend

## Architecture decisions

- Categorization runs async (fire-and-forget) after each import. Items are usable immediately; categories appear as they complete.
- Curator agent is idempotent — calling it multiple times on the same day returns the existing rescue. Hard cap: 1 run per day.
- All LLM outputs (categorization, coach hints) are cached in the DB — never re-classify the same item twice.
- Batch size for categorization is 15 items per Gemini call, max 50 batches (750 items) per import to prevent runaway API costs.
- OpenAI uses `gpt-5-nano` for curator and coach — low cost, single short calls per day.
- `type: number` used in OpenAPI spec (instead of `type: integer`) to avoid Orval 8.x + Zod 3.x `zod.int()` incompatibility.

## Product

The app has three main flows:
1. **Import** (`/import`): Upload bookmarks HTML, enter a GitHub username for starred repos, paste YouTube URLs, or paste any text/URLs.
2. **Today** (`/`): One rescued item per day — the curator's pick, its reasoning, and the coach's first-step hint. Three feedback actions: Done / Not for me / Snooze.
3. **Backlog** (`/backlog`): Browse all items grouped by intent bucket (learn / build / watch / buy / visit). History at `/history`.

## User preferences

_None yet — populate as the user gives feedback._

## Gotchas

- Always re-run codegen (`pnpm --filter @workspace/api-spec run codegen`) after changing `openapi.yaml`.
- Use `type: number` not `type: integer` in the OpenAPI spec — Orval 8.x generates `zod.int()` for integers, which doesn't exist in Zod v3.
- The `@google/genai` and `openai` packages must be in api-server's `dependencies` (not just in the lib packages) so esbuild can resolve them at runtime.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
