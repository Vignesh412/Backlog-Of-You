import { Router, raw } from "express";
import {
  db,
  researchActivitiesTable,
  researchClaimsTable,
  researchChunksTable,
  researchComparisonsTable,
  researchPapersTable,
  researchSettingsTable,
} from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import {
  ingestAndAnalyze,
  mapVerifiedEvidenceToCriteria,
  parsePastedText,
  parsePdf,
  retrieveEvidence,
  retrieveEvidenceWithMode,
} from "../lib/research/pipeline";
import {
  evaluatePersistedVerification,
  evaluateRetrieval,
  type RetrievalEvaluationCase,
} from "../lib/research/evaluation";
import {
  checkMemoryConnection,
  recallUserContext,
  rememberUserContext,
} from "../lib/memory";
import { answerGroundedQuestion } from "../lib/research/chat";

const router = Router();
const numericId = (value: string) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

router.get("/research/integrations/status", async (_req, res) => {
  const mem0 = await checkMemoryConnection();
  res.json({
    mem0,
    llamaParse: { configured: Boolean(process.env.LLAMA_CLOUD_API_KEY) },
    openai: { configured: Boolean(process.env.OPENAI_API_KEY) },
  });
});

router.post("/research/memory", async (req, res) => {
  const userId =
    typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const category = req.body?.category;
  const allowedCategories = new Set([
    "learning_preference",
    "research_focus",
    "confirmed_understanding",
    "decision",
    "created_artifact",
    "completed_action",
  ]);
  if (!userId || text.length < 3 || !allowedCategories.has(category)) {
    res
      .status(400)
      .json({ error: "A user, memory, and valid category are required" });
    return;
  }
  const memories = await rememberUserContext({
    userId,
    text: text.slice(0, 4000),
    category,
    intentionId:
      typeof req.body?.intentionId === "string"
        ? req.body.intentionId.slice(0, 200)
        : undefined,
    criterionId:
      typeof req.body?.criterionId === "string"
        ? req.body.criterionId.slice(0, 200)
        : undefined,
    resourceId:
      typeof req.body?.resourceId === "string"
        ? req.body.resourceId.slice(0, 200)
        : undefined,
  });
  res.status(201).json({ stored: memories.length });
});

router.post("/research/memory/search", async (req, res) => {
  const userId =
    typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
  const query =
    typeof req.body?.query === "string" ? req.body.query.trim() : "";
  if (!userId || !query) {
    res.status(400).json({ error: "A user and search question are required" });
    return;
  }
  res.json(
    await recallUserContext({
      userId,
      query: query.slice(0, 1000),
      intentionId:
        typeof req.body?.intentionId === "string"
          ? req.body.intentionId.slice(0, 200)
          : undefined,
      topK: Number(req.body?.topK) || 5,
    }),
  );
});

router.post("/research/chat", async (req, res) => {
  const question =
    typeof req.body?.question === "string"
      ? req.body.question.trim().slice(0, 2000)
      : "";
  if (question.length < 3) {
    res.status(400).json({ error: "Ask a question about your saved sources" });
    return;
  }
  const rawIntention = req.body?.intention;
  const intention =
    rawIntention &&
    typeof rawIntention.id === "string" &&
    typeof rawIntention.title === "string" &&
    typeof rawIntention.purpose === "string"
      ? {
          id: rawIntention.id.slice(0, 200),
          title: rawIntention.title.slice(0, 500),
          purpose: rawIntention.purpose.slice(0, 2000),
          criteria: Array.isArray(rawIntention.criteria)
            ? rawIntention.criteria
                .filter(
                  (item: unknown): item is Record<string, unknown> =>
                    Boolean(item) && typeof item === "object",
                )
                .filter(
                  (item: Record<string, unknown>) =>
                    typeof item.id === "string" &&
                    typeof item.description === "string",
                )
                .slice(0, 30)
                .map((item: Record<string, unknown>) => ({
                  id: String(item.id).slice(0, 200),
                  description: String(item.description).slice(0, 1000),
                  status:
                    typeof item.status === "string"
                      ? item.status.slice(0, 100)
                      : undefined,
                }))
            : [],
        }
      : undefined;
  const history = Array.isArray(req.body?.history)
    ? req.body.history
        .filter(
          (item: unknown): item is Record<string, unknown> =>
            Boolean(item) && typeof item === "object",
        )
        .filter(
          (item: Record<string, unknown>) =>
            (item.role === "user" || item.role === "assistant") &&
            typeof item.content === "string",
        )
        .slice(-8)
        .map((item: Record<string, unknown>) => ({
          role: item.role as "user" | "assistant",
          content: String(item.content).slice(0, 2000),
        }))
    : [];
  const rawResource = req.body?.resource;
  const resource =
    rawResource &&
    typeof rawResource.id === "string" &&
    typeof rawResource.title === "string"
      ? {
          id: rawResource.id.slice(0, 200),
          title: rawResource.title.slice(0, 1000),
          url:
            typeof rawResource.url === "string"
              ? rawResource.url.slice(0, 2000)
              : undefined,
          action:
            typeof rawResource.action === "string"
              ? rawResource.action.slice(0, 1000)
              : undefined,
          recommendedPart:
            typeof rawResource.recommendedPart === "string"
              ? rawResource.recommendedPart.slice(0, 1000)
              : undefined,
          minutes: Number.isFinite(Number(rawResource.minutes))
            ? Math.max(1, Math.min(1440, Number(rawResource.minutes)))
            : undefined,
          savedEvidence: Array.isArray(rawResource.savedEvidence)
            ? rawResource.savedEvidence
                .filter(
                  (item: unknown): item is Record<string, unknown> =>
                    Boolean(item) && typeof item === "object",
                )
                .filter(
                  (item: Record<string, unknown>) =>
                    typeof item.criterion === "string" &&
                    typeof item.evidence === "string",
                )
                .slice(0, 20)
                .map((item: Record<string, unknown>) => ({
                  criterion: String(item.criterion).slice(0, 1000),
                  evidence: String(item.evidence).slice(0, 4000),
                  coverage:
                    typeof item.coverage === "string"
                      ? item.coverage.slice(0, 100)
                      : undefined,
                }))
            : [],
        }
      : undefined;
  try {
    res.json(
      await answerGroundedQuestion({
        question,
        intention,
        resource,
        history,
        userId:
          typeof req.body?.userId === "string"
            ? req.body.userId.slice(0, 300)
            : undefined,
      }),
    );
  } catch (error) {
    console.error("Saved-resource chat failed", error);
    res.status(503).json({
      error: "I couldn't finish that answer right now. Please try again.",
    });
  }
});

async function paperResponse(id: number) {
  const [paper] = await db
    .select()
    .from(researchPapersTable)
    .where(eq(researchPapersTable.id, id))
    .limit(1);
  if (!paper) return null;
  const claims = await db
    .select()
    .from(researchClaimsTable)
    .where(eq(researchClaimsTable.paperId, id));
  const chunks = await db
    .select({
      id: researchChunksTable.id,
      chunkKey: researchChunksTable.chunkKey,
      paperId: researchChunksTable.paperId,
      page: researchChunksTable.page,
      section: researchChunksTable.section,
      ordinal: researchChunksTable.ordinal,
      text: researchChunksTable.text,
    })
    .from(researchChunksTable)
    .where(eq(researchChunksTable.paperId, id));
  const comparisons = await db
    .select()
    .from(researchComparisonsTable)
    .where(eq(researchComparisonsTable.leftPaperId, id));
  return { ...paper, claims, chunks, comparisons };
}

router.get("/research/settings", async (_req, res) => {
  const [settings] = await db.select().from(researchSettingsTable).limit(1);
  res.json(settings ?? { focus: "", question: "" });
});

router.put("/research/settings", async (req, res) => {
  const focus =
    typeof req.body?.focus === "string"
      ? req.body.focus.trim().slice(0, 2000)
      : "";
  const question =
    typeof req.body?.question === "string"
      ? req.body.question.trim().slice(0, 2000)
      : "";
  const [existing] = await db.select().from(researchSettingsTable).limit(1);
  const [settings] = existing
    ? await db
        .update(researchSettingsTable)
        .set({ focus, question, updatedAt: new Date() })
        .where(eq(researchSettingsTable.id, existing.id))
        .returning()
    : await db
        .insert(researchSettingsTable)
        .values({ focus, question })
        .returning();
  res.json(settings);
});

router.get("/research/papers", async (_req, res) =>
  res.json(
    await db
      .select()
      .from(researchPapersTable)
      .orderBy(desc(researchPapersTable.dateSaved)),
  ),
);

router.get("/research/papers/:id", async (req, res) => {
  const id = numericId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Invalid paper ID" });
    return;
  }
  const paper = await paperResponse(id);
  if (!paper) {
    res.status(404).json({ error: "Paper not found" });
    return;
  }
  res.json(paper);
});

router.post("/research/papers/text", async (req, res) => {
  const title =
    typeof req.body?.title === "string"
      ? req.body.title.trim().slice(0, 1000)
      : "";
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const reasonSaved =
    typeof req.body?.reasonSaved === "string"
      ? req.body.reasonSaved.trim().slice(0, 2000)
      : "";
  if (!title || text.length < 80) {
    res.status(400).json({
      error: "A title and at least 80 characters of paper text are required",
    });
    return;
  }
  const [paper] = await db
    .insert(researchPapersTable)
    .values({ title, reasonSaved, processingStatus: "queued" })
    .returning();
  if (!paper) {
    res.status(500).json({ error: "Could not create paper" });
    return;
  }
  void ingestAndAnalyze(paper.id, parsePastedText(text)).catch(() => {});
  res.status(202).json(paper);
});

router.post("/research/papers/url", async (req, res) => {
  const title =
    typeof req.body?.title === "string"
      ? req.body.title.trim().slice(0, 1000)
      : "";
  const sourceUrl =
    typeof req.body?.url === "string" ? req.body.url.trim() : "";
  const reasonSaved =
    typeof req.body?.reasonSaved === "string"
      ? req.body.reasonSaved.trim().slice(0, 2000)
      : "";
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    res.status(400).json({ error: "A valid paper URL is required" });
    return;
  }
  const allowedHosts = new Set([
    "arxiv.org",
    "www.arxiv.org",
    "aclanthology.org",
    "www.aclanthology.org",
  ]);
  if (url.protocol !== "https:" || !allowedHosts.has(url.hostname)) {
    res.status(400).json({
      error: "Only saved arXiv and ACL Anthology PDFs can be analyzed directly",
    });
    return;
  }

  const [existing] = await db
    .select()
    .from(researchPapersTable)
    .where(eq(researchPapersTable.sourceUrl, url.toString()))
    .limit(1);
  if (existing) {
    res.status(200).json(existing);
    return;
  }

  let buffer: Buffer;
  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
      headers: { accept: "application/pdf" },
    });
    if (!response.ok) {
      res
        .status(422)
        .json({ error: "The paper could not be downloaded from its source" });
      return;
    }
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > 40 * 1024 * 1024) {
      res.status(413).json({ error: "The paper is larger than 40 MB" });
      return;
    }
    buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > 40 * 1024 * 1024) {
      res
        .status(413)
        .json({ error: "The downloaded paper is empty or too large" });
      return;
    }
  } catch {
    res
      .status(422)
      .json({ error: "The paper could not be downloaded from its source" });
    return;
  }

  let sections;
  try {
    sections = await parsePdf(buffer);
  } catch (error) {
    res.status(422).json({
      error: error instanceof Error ? error.message : "PDF parsing failed",
    });
    return;
  }
  const inferredTitle =
    title ||
    sections[0]?.text.split(/[.!?\n]/)[0]?.slice(0, 300) ||
    "Untitled research paper";
  const [paper] = await db
    .insert(researchPapersTable)
    .values({
      title: inferredTitle,
      sourceUrl: url.toString(),
      reasonSaved,
      processingStatus: "queued",
    })
    .returning();
  if (!paper) {
    res.status(500).json({ error: "Could not create paper" });
    return;
  }
  void ingestAndAnalyze(paper.id, sections).catch(() => {});
  res.status(202).json(paper);
});

router.post(
  "/research/papers/pdf",
  raw({ type: "application/pdf", limit: "40mb" }),
  async (req, res) => {
    const title =
      typeof req.query.title === "string"
        ? req.query.title.trim().slice(0, 1000)
        : "";
    const reasonSaved =
      typeof req.query.reasonSaved === "string"
        ? req.query.reasonSaved.trim().slice(0, 2000)
        : "";
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: "A PDF body is required" });
      return;
    }
    let sections;
    try {
      sections = await parsePdf(req.body);
    } catch (error) {
      res.status(422).json({
        error: error instanceof Error ? error.message : "PDF parsing failed",
      });
      return;
    }
    const inferredTitle =
      title ||
      sections[0]?.text.split(/[.!?\n]/)[0]?.slice(0, 300) ||
      "Untitled research paper";
    const [paper] = await db
      .insert(researchPapersTable)
      .values({ title: inferredTitle, reasonSaved, processingStatus: "queued" })
      .returning();
    if (!paper) {
      res.status(500).json({ error: "Could not create paper" });
      return;
    }
    void ingestAndAnalyze(paper.id, sections).catch(() => {});
    res.status(202).json(paper);
  },
);

router.post("/research/papers/:id/reanalyze", async (req, res) => {
  const id = numericId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Invalid paper ID" });
    return;
  }
  const chunks = await db
    .select()
    .from(researchChunksTable)
    .where(eq(researchChunksTable.paperId, id));
  if (!chunks.length) {
    res.status(409).json({ error: "No parsed chunks are available" });
    return;
  }
  const sections = chunks.map((chunk) => ({
    page: chunk.page,
    section: chunk.section,
    text: chunk.text,
  }));
  await db
    .delete(researchClaimsTable)
    .where(eq(researchClaimsTable.paperId, id));
  await db
    .delete(researchComparisonsTable)
    .where(eq(researchComparisonsTable.leftPaperId, id));
  await db
    .delete(researchChunksTable)
    .where(eq(researchChunksTable.paperId, id));
  void ingestAndAnalyze(id, sections).catch(() => {});
  res.status(202).json({ processingStatus: "queued" });
});

router.post("/research/retrieve", async (req, res) => {
  const query =
    typeof req.body?.query === "string"
      ? req.body.query.trim().slice(0, 4000)
      : "";
  const paperId =
    req.body?.paperId == null
      ? undefined
      : (numericId(String(req.body.paperId)) ?? undefined);
  const section =
    typeof req.body?.section === "string" ? req.body.section : undefined;
  const topK = Math.min(20, Math.max(1, Number(req.body?.topK) || 5));
  if (!query) {
    res.status(400).json({ error: "A retrieval query is required" });
    return;
  }
  const mode =
    req.body?.mode === "sparse" || req.body?.mode === "hybrid"
      ? req.body.mode
      : req.body?.mode === "dense"
        ? "dense"
        : undefined;
  const results = mode
    ? await retrieveEvidenceWithMode(query, { paperId, section }, topK, mode)
    : await retrieveEvidence(query, { paperId, section }, topK);
  res.json(results.map(({ embedding: _embedding, ...result }) => result));
});

router.post("/research/papers/:id/archive", async (req, res) => {
  const id = numericId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Invalid paper ID" });
    return;
  }
  const [paper] = await db
    .update(researchPapersTable)
    .set({ archived: true, readingStatus: "archived" })
    .where(eq(researchPapersTable.id, id))
    .returning();
  if (!paper) {
    res.status(404).json({ error: "Paper not found" });
    return;
  }
  await db.insert(researchActivitiesTable).values({
    activityType: "paper_archived",
    paperId: id,
    title: paper.title,
    detail: "Archived with your final approval.",
  });
  res.json(paper);
});

router.get("/research/activity", async (_req, res) =>
  res.json(
    await db
      .select()
      .from(researchActivitiesTable)
      .orderBy(desc(researchActivitiesTable.createdAt))
      .limit(100),
  ),
);

router.post("/research/activity/session", async (req, res) => {
  const minutes = Math.max(1, Math.min(1440, Number(req.body?.minutes) || 0));
  const paperIds = Array.isArray(req.body?.paperIds)
    ? req.body.paperIds.map(String)
    : [];
  const [activity] = await db
    .insert(researchActivitiesTable)
    .values({
      activityType: "session_completed",
      title: "Research recovery completed",
      detail: `${minutes} minutes · ${paperIds.length} paper${paperIds.length === 1 ? "" : "s"} progressed.`,
    })
    .returning();
  res.status(201).json(activity);
});

// Developer-only evaluation API. It is intentionally not linked from the
// product UI; callers must provide controlled expected-evidence cases.
router.post("/research/evaluation/run", async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    res.status(404).end();
    return;
  }
  const cases = Array.isArray(req.body?.retrievalCases)
    ? req.body.retrievalCases
        .filter((item: unknown): item is RetrievalEvaluationCase => {
          if (!item || typeof item !== "object") return false;
          const value = item as Record<string, unknown>;
          return (
            typeof value.query === "string" &&
            Array.isArray(value.expectedChunkKeys)
          );
        })
        .slice(0, 50)
    : [];
  const [retrieval, verification] = await Promise.all([
    evaluateRetrieval(cases),
    evaluatePersistedVerification(),
  ]);
  res.json({ retrieval, verification, generatedAt: new Date().toISOString() });
});

router.post("/research/intentions/contributions", async (req, res) => {
  const intention =
    typeof req.body?.intention === "string"
      ? req.body.intention.trim().slice(0, 2000)
      : "";
  const criteria = Array.isArray(req.body?.criteria)
    ? req.body.criteria
        .filter(
          (item: unknown): item is { id: string; description: string } => {
            if (!item || typeof item !== "object") return false;
            const value = item as Record<string, unknown>;
            return (
              typeof value.id === "string" &&
              typeof value.description === "string"
            );
          },
        )
        .slice(0, 30)
    : [];
  if (!intention || !criteria.length) {
    res
      .status(400)
      .json({ error: "An intention and completion criteria are required" });
    return;
  }
  res.json(await mapVerifiedEvidenceToCriteria({ intention, criteria }));
});

export default router;
