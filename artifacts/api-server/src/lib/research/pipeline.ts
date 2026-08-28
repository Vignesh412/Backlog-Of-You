import LlamaCloud from "@llamaindex/llama-cloud";
import { openai } from "@workspace/integrations-openai-ai-server";
import {
  db,
  researchClaimsTable,
  researchChunksTable,
  researchComparisonsTable,
  researchPapersTable,
  researchSettingsTable,
} from "@workspace/db";
import { and, eq, ne } from "drizzle-orm";

type ParsedSection = { page: number | null; section: string; text: string };
type CandidateClaim = {
  claim: string;
  type: string;
  conditions: string[];
  evidence_chunk_keys: string[];
};
type Verification = {
  status: "SUPPORTED" | "PARTIALLY_SUPPORTED" | "UNSUPPORTED" | "CONTRADICTED";
  confidence: number;
  reason: string;
  evidence_chunk_keys: string[];
};

const SECTION_PATTERN =
  /^(abstract|introduction|background|related work|method(?:ology)?|experimental setup|experiments?|results?|discussion|limitations?|conclusion|references)\b/i;
const ALLOWED_CLAIM_TYPES = new Set([
  "method",
  "result",
  "comparison",
  "improvement",
  "failure",
  "limitation",
  "dataset",
  "experimental_setting",
  "assumption",
  "conclusion",
]);
const ALLOWED_VERIFICATIONS = new Set([
  "SUPPORTED",
  "PARTIALLY_SUPPORTED",
  "UNSUPPORTED",
  "CONTRADICTED",
]);

function cleanJson(text: string) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("Model did not return a JSON object");
  return JSON.parse(match[0]) as unknown;
}

async function structuredCompletion<T>(prompt: string): Promise<T> {
  const response = await openai.chat.completions.create({
    model: "gpt-5-nano",
    response_format: { type: "json_object" },
    max_completion_tokens: 2500,
    messages: [{ role: "user", content: prompt }],
  });
  return cleanJson(response.choices[0]?.message?.content ?? "{}") as T;
}

export async function parsePdf(buffer: Buffer): Promise<ParsedSection[]> {
  if (process.env.LLAMA_CLOUD_API_KEY) {
    try {
      const client = new LlamaCloud({
        apiKey: process.env.LLAMA_CLOUD_API_KEY,
      });
      const result = await client.parsing.parse({
        tier: "cost_effective",
        version: "latest",
        upload_file: new File([new Uint8Array(buffer)], "research-paper.pdf", {
          type: "application/pdf",
        }),
        expand: ["markdown"],
        client_name: "the-backlog-of-you",
      });
      const parsed = (result.markdown?.pages ?? []).flatMap((page) =>
        page.success
          ? splitPageIntoSections(page.markdown, page.page_number)
          : [],
      );
      if (parsed.length) return parsed;
    } catch {
      // Fall back to the local parser so uploads still work during a cloud outage.
    }
  }
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.pages.flatMap((page) =>
      splitPageIntoSections(page.text, page.num),
    );
  } finally {
    await parser.destroy();
  }
}

export function parsePastedText(text: string): ParsedSection[] {
  return splitPageIntoSections(text, null);
}

function splitPageIntoSections(
  text: string,
  page: number | null,
): ParsedSection[] {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const sections: ParsedSection[] = [];
  let heading =
    page === 1 || page === null ? "Abstract or opening" : "Continued";
  let body: string[] = [];
  const flush = () => {
    if (body.join(" ").trim())
      sections.push({ page, section: heading, text: body.join(" ").trim() });
    body = [];
  };
  for (const line of lines) {
    const normalized = line.replace(/^\d+(?:\.\d+)*\s*/, "");
    if (SECTION_PATTERN.test(normalized) && line.length < 90) {
      flush();
      heading = line;
    } else body.push(line);
  }
  flush();
  return sections;
}

function semanticChunks(
  sections: ParsedSection[],
  targetWords = 260,
  maxWords = 420,
) {
  const output: Array<ParsedSection & { chunkKey: string; ordinal: number }> =
    [];
  let ordinal = 0;
  for (const section of sections) {
    const sentences = section.text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [
      section.text,
    ];
    let current: string[] = [];
    let words = 0;
    const flush = () => {
      if (!current.length) return;
      ordinal += 1;
      output.push({
        ...section,
        text: current.join(" ").trim(),
        chunkKey: `chunk-${ordinal}`,
        ordinal,
      });
      current = [];
      words = 0;
    };
    for (const sentence of sentences) {
      const sentenceWords = sentence.trim().split(/\s+/).length;
      if (words >= targetWords || words + sentenceWords > maxWords) flush();
      current.push(sentence.trim());
      words += sentenceWords;
    }
    flush();
  }
  return output.filter((chunk) => chunk.text.length >= 40);
}

async function embed(texts: string[]) {
  const vectors: number[][] = [];
  for (let index = 0; index < texts.length; index += 64) {
    const batch = texts.slice(index, index + 64);
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: batch,
      dimensions: 768,
    });
    vectors.push(
      ...response.data
        .sort((a, b) => a.index - b.index)
        .map((item) => item.embedding),
    );
  }
  return vectors;
}

function cosine(a: number[], b: number[]) {
  let dot = 0,
    left = 0,
    right = 0;
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index++) {
    const av = a[index] ?? 0,
      bv = b[index] ?? 0;
    dot += av * bv;
    left += av * av;
    right += bv * bv;
  }
  return dot / (Math.sqrt(left) * Math.sqrt(right) || 1);
}

export type RetrievalMode = "dense" | "sparse" | "hybrid";

type ResearchChunk = typeof researchChunksTable.$inferSelect;
type RankedChunk = ResearchChunk & {
  score: number;
  denseScore: number | null;
  sparseScore: number | null;
  retrievalMode: RetrievalMode;
};

const TOKEN_PATTERN = /[a-z0-9]+(?:[._/@:+-][a-z0-9]+)*/g;

/**
 * Keep complete technical identifiers (for example Recall@5, text-embedding-3-small,
 * and owner/repository) while also indexing their useful component words.
 */
export function lexicalTokens(value: string) {
  const tokens = value.normalize("NFKC").toLowerCase().match(TOKEN_PATTERN) ?? [];
  return tokens.flatMap((token) => {
    const parts = token.split(/[._/@:+-]+/).filter((part) => part.length > 1);
    return [token, ...parts];
  });
}

function identifierTokens(value: string) {
  return lexicalTokens(value).filter(
    (token) => /[._/@:+-]/.test(token) || /\d/.test(token),
  );
}

function sparseScores(rows: ResearchChunk[], query: string) {
  const queryTokens = lexicalTokens(query);
  if (!queryTokens.length || !rows.length) return new Map<number, number>();

  const documents = rows.map((row) => lexicalTokens(`${row.section} ${row.text}`));
  const documentFrequency = new Map<string, number>();
  for (const tokens of documents) {
    for (const token of new Set(tokens))
      documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
  }
  const averageLength =
    documents.reduce((sum, tokens) => sum + tokens.length, 0) / documents.length || 1;
  const identifiers = identifierTokens(query);
  const scores = new Map<number, number>();

  rows.forEach((row, index) => {
    const tokens = documents[index] ?? [];
    const counts = new Map<string, number>();
    for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
    let score = 0;
    for (const token of queryTokens) {
      const frequency = counts.get(token) ?? 0;
      if (!frequency) continue;
      const df = documentFrequency.get(token) ?? 0;
      const idf = Math.log(1 + (rows.length - df + 0.5) / (df + 0.5));
      const denominator = frequency + 1.2 * (0.25 + 0.75 * (tokens.length / averageLength));
      score += idf * ((frequency * 2.2) / denominator);
    }
    const normalizedText = `${row.section} ${row.text}`.normalize("NFKC").toLowerCase();
    score += identifiers.filter((token) => normalizedText.includes(token)).length * 1.5;
    scores.set(row.id, score);
  });
  return scores;
}

function rankByScore<T extends { id: number }>(
  rows: T[],
  scores: Map<number, number>,
) {
  return [...rows].sort(
    (left, right) =>
      (scores.get(right.id) ?? 0) - (scores.get(left.id) ?? 0) || left.id - right.id,
  );
}

export function configuredRetrievalMode(): RetrievalMode {
  const value = process.env.RESEARCH_RETRIEVAL_MODE?.toLowerCase();
  return value === "sparse" || value === "hybrid" ? value : "dense";
}

export async function retrieveEvidence(
  query: string,
  filters: { paperId?: number; section?: string } = {},
  topK = 5,
) : Promise<RankedChunk[]> {
  return retrieveEvidenceWithMode(query, filters, topK, configuredRetrievalMode());
}

export async function retrieveEvidenceWithMode(
  query: string,
  filters: { paperId?: number; section?: string } = {},
  topK = 5,
  mode: RetrievalMode = configuredRetrievalMode(),
): Promise<RankedChunk[]> {
  const rows = await db.select().from(researchChunksTable);
  const candidates = rows.filter(
      (row) =>
        (!filters.paperId || row.paperId === filters.paperId) &&
        (!filters.section || row.section === filters.section),
    );
  if (!candidates.length) return [];

  const sparse = mode === "dense" ? new Map<number, number>() : sparseScores(candidates, query);
  let dense = new Map<number, number>();
  if (mode !== "sparse") {
    const [queryEmbedding] = await embed([query]);
    if (!queryEmbedding) return [];
    dense = new Map(
      candidates.map((row) => [row.id, cosine(queryEmbedding, row.embedding)]),
    );
  }

  if (mode === "dense" || mode === "sparse") {
    const scores = mode === "dense" ? dense : sparse;
    return rankByScore(candidates, scores)
      .slice(0, topK)
      .map((row) => ({
        ...row,
        score: scores.get(row.id) ?? 0,
        denseScore: dense.get(row.id) ?? null,
        sparseScore: sparse.get(row.id) ?? null,
        retrievalMode: mode,
      }));
  }

  // Reciprocal-rank fusion lets semantic and literal matches contribute without
  // pretending their raw score scales are directly comparable.
  const denseRank = new Map(rankByScore(candidates, dense).map((row, index) => [row.id, index + 1]));
  const sparseRank = new Map(rankByScore(candidates, sparse).map((row, index) => [row.id, index + 1]));
  const fused = new Map<number, number>();
  for (const row of candidates) {
    fused.set(
      row.id,
      1 / (60 + (denseRank.get(row.id) ?? candidates.length)) +
        1 / (60 + (sparseRank.get(row.id) ?? candidates.length)),
    );
  }
  return rankByScore(candidates, fused)
    .slice(0, topK)
    .map((row) => ({
      ...row,
      score: fused.get(row.id) ?? 0,
      denseScore: dense.get(row.id) ?? null,
      sparseScore: sparse.get(row.id) ?? null,
      retrievalMode: "hybrid",
    }));
}

async function extractClaims(paperId: number) {
  const chunks = await db
    .select()
    .from(researchChunksTable)
    .where(eq(researchChunksTable.paperId, paperId));
  const source = chunks
    .map(
      (chunk) =>
        `[${chunk.chunkKey}] section=${chunk.section} page=${chunk.page ?? "unknown"}\n${chunk.text}`,
    )
    .join("\n\n");
  const result = await structuredCompletion<{
    claims?: CandidateClaim[];
  }>(`You are the Claim Extraction Agent. Extract only consequential, explicitly stated research claims from the supplied source chunks.

Return JSON: {"claims":[{"claim":"","type":"method|result|comparison|improvement|failure|limitation|dataset|experimental_setting|assumption|conclusion","conditions":[],"evidence_chunk_keys":[]}]}

Rules: every claim must cite one or more provided chunk keys; preserve qualifications, populations, metrics and experimental conditions; do not use outside knowledge; omit anything without direct evidence. Maximum 12 claims.

SOURCE CHUNKS:\n${source.slice(0, 60000)}`);
  return (result.claims ?? []).filter(
    (claim) =>
      typeof claim.claim === "string" &&
      claim.claim.length > 10 &&
      ALLOWED_CLAIM_TYPES.has(claim.type) &&
      Array.isArray(claim.evidence_chunk_keys),
  );
}

async function prosecuteClaim(
  claim: CandidateClaim,
  chunks: Array<
    Pick<ResearchChunk, "chunkKey" | "section" | "page" | "text">
  >,
): Promise<Verification> {
  const evidence = chunks
    .map(
      (chunk) =>
        `[${chunk.chunkKey}] ${chunk.section}, page ${chunk.page ?? "unknown"}\n${chunk.text}`,
    )
    .join("\n\n");
  const result =
    await structuredCompletion<Verification>(`You are the Citation Prosecutor. Your only question is whether the evidence actually establishes the claim—not whether it is topically related.

CLAIM: ${claim.claim}
CONDITIONS: ${JSON.stringify(claim.conditions)}

EVIDENCE:\n${evidence}

Return exactly one JSON object: {"status":"SUPPORTED|PARTIALLY_SUPPORTED|UNSUPPORTED|CONTRADICTED","confidence":0.0,"reason":"","evidence_chunk_keys":[]}
Account for population, dataset, environment, assumptions, metric, scale and experimental condition. Use only supplied evidence.`);
  if (!ALLOWED_VERIFICATIONS.has(result.status))
    return {
      status: "UNSUPPORTED",
      confidence: 1,
      reason: "Verifier returned an invalid status.",
      evidence_chunk_keys: [],
    };
  return {
    ...result,
    confidence: Math.max(0, Math.min(1, Number(result.confidence) || 0)),
    evidence_chunk_keys: Array.isArray(result.evidence_chunk_keys)
      ? result.evidence_chunk_keys
      : [],
  };
}

async function decomposeWorthReading(
  paperId: number,
  focus: string,
  question: string,
  reasonSaved: string,
) {
  const result = await structuredCompletion<{
    questions?: string[];
  }>(`You are the Retrieval Agent. Decompose the decision "Is paper ${paperId} worth reading now?" into evidence questions grounded in the user's context.
Focus: ${focus || "not provided"}
Current question: ${question || "not provided"}
Original saving intention: ${reasonSaved || "not provided"}
Return JSON {"questions":[...]} with 6-10 concise questions covering problem, contribution, relevance, unique method/dataset/condition, limitation, contradiction, redundancy, and exact sections. Do not answer them.`);
  return (result.questions ?? [])
    .filter((value) => typeof value === "string")
    .slice(0, 10);
}

async function recommend(paperId: number) {
  const [paper] = await db
    .select()
    .from(researchPapersTable)
    .where(eq(researchPapersTable.id, paperId))
    .limit(1);
  if (!paper) throw new Error("Paper not found");
  const [settings] = await db.select().from(researchSettingsTable).limit(1);
  const questions = await decomposeWorthReading(
    paperId,
    settings?.focus ?? "",
    settings?.question ?? "",
    paper.reasonSaved,
  );
  const retrieved = (
    await Promise.all(
      questions.map((question) => retrieveEvidence(question, { paperId }, 3)),
    )
  ).flat();
  const evidenceById = [
    ...new Map(retrieved.map((chunk) => [chunk.id, chunk])).values(),
  ];
  const verifiedClaims = await db
    .select()
    .from(researchClaimsTable)
    .where(
      and(
        eq(researchClaimsTable.paperId, paperId),
        ne(researchClaimsTable.verificationStatus, "UNSUPPORTED"),
      ),
    );
  if (verifiedClaims.length === 0 || evidenceById.length === 0) {
    await db
      .update(researchPapersTable)
      .set({
        priority: "LATER",
        recommendationReason: "Not enough verified evidence to decide yet.",
        missingInformation: ["verified claims supporting a reading decision"],
        processingStatus: "complete",
      })
      .where(eq(researchPapersTable.id, paperId));
    return;
  }
  const evidence = evidenceById
    .map(
      (chunk) =>
        `[id=${chunk.id}] ${chunk.section}, page ${chunk.page ?? "unknown"}: ${chunk.text}`,
    )
    .join("\n");
  const claims = verifiedClaims
    .map((claim) => `${claim.verificationStatus}: ${claim.claim}`)
    .join("\n");
  const result = await structuredCompletion<{
    priority?: string;
    recommended_sections?: string[];
    estimated_minutes?: number;
    reason?: string;
    unique_value?: string[];
    missing_information?: string[];
    evidence_chunk_ids?: number[];
  }>(`You are the Reading Priority Agent. Recommend where human reading is worth spending time, using only verified claims and retrieved evidence.
User focus: ${settings?.focus ?? "not provided"}
Original intention: ${paper.reasonSaved}
VERIFIED CLAIMS:\n${claims}
EVIDENCE:\n${evidence.slice(0, 50000)}
Return JSON {"priority":"READ|SKIM|LATER|ARCHIVE","recommended_sections":[],"estimated_minutes":0,"reason":"","unique_value":[],"missing_information":[],"evidence_chunk_ids":[]}.
ARCHIVE requires strong verified redundancy evidence; otherwise abstain with LATER. Recommended sections must exactly match supplied evidence sections.`);
  const priority = ["READ", "SKIM", "LATER", "ARCHIVE"].includes(
    result.priority ?? "",
  )
    ? result.priority!
    : "LATER";
  await db
    .update(researchPapersTable)
    .set({
      priority,
      recommendedSections: result.recommended_sections ?? [],
      estimatedReadingMinutes: Math.max(
        1,
        Number(result.estimated_minutes) || 10,
      ),
      recommendationReason: result.reason ?? "Evidence reviewed.",
      uniqueValue: result.unique_value ?? [],
      missingInformation: result.missing_information ?? [],
      processingStatus: "complete",
    })
    .where(eq(researchPapersTable.id, paperId));
}

async function compareAgainstBacklog(paperId: number) {
  const sourceClaims = await db
    .select()
    .from(researchClaimsTable)
    .where(eq(researchClaimsTable.paperId, paperId));
  const otherPapers = await db
    .select()
    .from(researchPapersTable)
    .where(ne(researchPapersTable.id, paperId));
  for (const other of otherPapers.slice(0, 20)) {
    const otherClaims = await db
      .select()
      .from(researchClaimsTable)
      .where(eq(researchClaimsTable.paperId, other.id));
    if (!sourceClaims.length || !otherClaims.length) continue;
    const result = await structuredCompletion<{
      relationship?: string;
      explanation?: string;
      comparable_conditions?: string[];
      evidence_chunk_ids?: number[];
      confidence?: number;
    }>(`You are the Cross-Paper Analysis Agent. Compare verified claims. Distinguish true contradiction from findings under different conditions.
PAPER ${paperId}: ${JSON.stringify(sourceClaims.map((c) => ({ claim: c.claim, conditions: c.conditions, evidence: c.evidenceChunkIds, status: c.verificationStatus })))}
PAPER ${other.id}: ${JSON.stringify(otherClaims.map((c) => ({ claim: c.claim, conditions: c.conditions, evidence: c.evidenceChunkIds, status: c.verificationStatus })))}
Return JSON {"relationship":"OVERLAP|POTENTIAL_CONTRADICTION|APPARENT_CONFLICT_DIFFERENT_CONDITIONS|UNIQUE|INSUFFICIENT_EVIDENCE","explanation":"","comparable_conditions":[],"evidence_chunk_ids":[],"confidence":0.0}. Use no outside knowledge.`);
    const allowed = [
      "OVERLAP",
      "POTENTIAL_CONTRADICTION",
      "APPARENT_CONFLICT_DIFFERENT_CONDITIONS",
      "UNIQUE",
      "INSUFFICIENT_EVIDENCE",
    ];
    if (!allowed.includes(result.relationship ?? "")) continue;
    await db.insert(researchComparisonsTable).values({
      leftPaperId: paperId,
      rightPaperId: other.id,
      relationship: result.relationship!,
      explanation: result.explanation ?? "",
      comparableConditions: result.comparable_conditions ?? [],
      evidenceChunkIds: result.evidence_chunk_ids ?? [],
      confidence: Math.max(0, Math.min(1, Number(result.confidence) || 0)),
    });
  }
}

export async function ingestAndAnalyze(
  paperId: number,
  sections: ParsedSection[],
) {
  try {
    await db
      .update(researchPapersTable)
      .set({ processingStatus: "chunking", processingError: null })
      .where(eq(researchPapersTable.id, paperId));
    const chunks = semanticChunks(sections);
    if (!chunks.length) throw new Error("No readable text could be extracted");
    const embeddings = await embed(
      chunks.map((chunk) => `${chunk.section}\n${chunk.text}`),
    );
    await db.insert(researchChunksTable).values(
      chunks.map((chunk, index) => ({
        paperId,
        chunkKey: chunk.chunkKey,
        page: chunk.page,
        section: chunk.section,
        ordinal: chunk.ordinal,
        text: chunk.text,
        embedding: embeddings[index] ?? [],
      })),
    );
    await db
      .update(researchPapersTable)
      .set({ processingStatus: "extracting_claims" })
      .where(eq(researchPapersTable.id, paperId));
    const candidates = await extractClaims(paperId);
    const storedChunks = await db
      .select()
      .from(researchChunksTable)
      .where(eq(researchChunksTable.paperId, paperId));
    for (const candidate of candidates) {
      const retrieval = await retrieveEvidence(candidate.claim, { paperId }, 6);
      const cited = storedChunks.filter((chunk) =>
        candidate.evidence_chunk_keys.includes(chunk.chunkKey),
      );
      const evidence = [
        ...new Map(
          [...cited, ...retrieval].map((chunk) => [chunk.id, chunk]),
        ).values(),
      ];
      const verification = await prosecuteClaim(
        candidate,
        evidence.map((chunk) => ({ ...chunk, score: 1 })),
      );
      const verifiedEvidence = evidence
        .filter((chunk) =>
          verification.evidence_chunk_keys.includes(chunk.chunkKey),
        )
        .map((chunk) => chunk.id);
      await db.insert(researchClaimsTable).values({
        paperId,
        claim: candidate.claim,
        claimType: candidate.type,
        conditions: candidate.conditions ?? [],
        evidenceChunkIds: verifiedEvidence,
        verificationStatus: verification.status,
        verificationConfidence: verification.confidence,
        verificationReason: verification.reason,
      });
    }
    await db
      .update(researchPapersTable)
      .set({ processingStatus: "cross_paper_analysis" })
      .where(eq(researchPapersTable.id, paperId));
    await compareAgainstBacklog(paperId);
    await db
      .update(researchPapersTable)
      .set({ processingStatus: "recommending" })
      .where(eq(researchPapersTable.id, paperId));
    await recommend(paperId);
  } catch (error) {
    await db
      .update(researchPapersTable)
      .set({
        processingStatus: "failed",
        processingError:
          error instanceof Error ? error.message : "Research analysis failed",
      })
      .where(eq(researchPapersTable.id, paperId));
    throw error;
  }
}

export async function mapVerifiedEvidenceToCriteria(input: {
  intention: string;
  criteria: Array<{ id: string; description: string }>;
}) {
  const papers = await db.select().from(researchPapersTable);
  const claims = await db.select().from(researchClaimsTable);
  const chunks = await db.select().from(researchChunksTable);
  const displayableClaims = claims.filter(
    (claim) =>
      (claim.verificationStatus === "SUPPORTED" ||
        claim.verificationStatus === "PARTIALLY_SUPPORTED") &&
      claim.evidenceChunkIds.length > 0,
  );
  if (!displayableClaims.length)
    return {
      decision: "INSUFFICIENT_EVIDENCE" as const,
      missing: ["verified research claims"],
      contributions: [],
    };
  const paperById = new Map(papers.map((paper) => [paper.id, paper]));
  const chunkById = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const evidence = displayableClaims.map((claim) => ({
    claim_id: claim.id,
    paper_id: claim.paperId,
    paper_title: paperById.get(claim.paperId)?.title,
    claim: claim.claim,
    verification: claim.verificationStatus,
    confidence: claim.verificationConfidence,
    conditions: claim.conditions,
    evidence: claim.evidenceChunkIds
      .map((id) => {
        const chunk = chunkById.get(id);
        return chunk
          ? {
              chunk_id: id,
              section: chunk.section,
              page: chunk.page,
              text: chunk.text,
            }
          : null;
      })
      .filter(Boolean),
  }));
  const result = await structuredCompletion<{
    contributions?: Array<{
      criterion_id: string;
      paper_id: number;
      claim_ids: number[];
      evidence_chunk_ids: number[];
      coverage: string;
      confidence: number;
      recommended_part: string;
      estimated_minutes: number;
      reason: string;
    }>;
    missing_criteria?: string[];
  }>(`You are the Intention Contribution Agent. Map only verified paper evidence to the user's completion criteria.
INTENTION: ${input.intention}
CRITERIA: ${JSON.stringify(input.criteria)}
VERIFIED CLAIMS AND EVIDENCE: ${JSON.stringify(evidence).slice(0, 70000)}
Return JSON {"contributions":[{"criterion_id":"","paper_id":0,"claim_ids":[],"evidence_chunk_ids":[],"coverage":"STRONG|PARTIAL|WEAK","confidence":0.0,"recommended_part":"","estimated_minutes":0,"reason":""}],"missing_criteria":[]}.
Every contribution must cite supplied claim IDs and evidence chunk IDs. Do not infer coverage from title or topical similarity. If evidence is merely relevant rather than supporting, omit it. Prefer the smallest evidence-bearing section.`);
  const validCriterionIds = new Set(
    input.criteria.map((criterion) => criterion.id),
  );
  const claimById = new Map(
    displayableClaims.map((claim) => [claim.id, claim]),
  );
  const contributions = (result.contributions ?? []).flatMap((item) => {
    if (
      !validCriterionIds.has(item.criterion_id) ||
      !["STRONG", "PARTIAL", "WEAK"].includes(item.coverage)
    )
      return [];
    const citedClaims = (item.claim_ids ?? [])
      .map((id) => claimById.get(Number(id)))
      .filter(
        (claim): claim is NonNullable<typeof claim> =>
          Boolean(claim) && claim!.paperId === Number(item.paper_id),
      );
    const allowedChunkIds = new Set(
      citedClaims.flatMap((claim) => claim.evidenceChunkIds),
    );
    const citedChunks = (item.evidence_chunk_ids ?? [])
      .map(Number)
      .filter((id) => allowedChunkIds.has(id))
      .map((id) => chunkById.get(id))
      .filter((chunk): chunk is NonNullable<typeof chunk> => Boolean(chunk));
    const paper = paperById.get(Number(item.paper_id));
    if (!paper || !citedClaims.length || !citedChunks.length) return [];
    return [
      {
        criterionId: item.criterion_id,
        paperId: paper.id,
        paperTitle: paper.title,
        coverage: item.coverage,
        confidence: Math.max(0, Math.min(1, Number(item.confidence) || 0)),
        recommendedPart: item.recommended_part || citedChunks[0]!.section,
        estimatedMinutes: Math.max(1, Number(item.estimated_minutes) || 5),
        reason: item.reason,
        claims: citedClaims.map((claim) => ({
          id: claim.id,
          claim: claim.claim,
          verification: claim.verificationStatus,
          confidence: claim.verificationConfidence,
        })),
        evidence: citedChunks.map((chunk) => ({
          chunkId: chunk.id,
          page: chunk.page,
          section: chunk.section,
          text: chunk.text,
        })),
      },
    ];
  });
  return contributions.length
    ? {
        decision: "EVIDENCE_MAPPED" as const,
        missing: result.missing_criteria ?? [],
        contributions,
      }
    : {
        decision: "INSUFFICIENT_EVIDENCE" as const,
        missing: input.criteria.map((criterion) => criterion.description),
        contributions: [],
      };
}
