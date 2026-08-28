import {
  db,
  researchChunksTable,
  researchClaimsTable,
  researchComparisonsTable,
  researchPapersTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  retrieveEvidenceWithMode,
  type RetrievalMode,
} from "./pipeline";

export type RetrievalEvaluationCase = {
  query: string;
  expectedChunkKeys: string[];
  paperId?: number;
  caseType?: "semantic" | "identifier";
};

export async function evaluateRetrieval(cases: RetrievalEvaluationCase[]) {
  const modes: RetrievalMode[] = ["dense", "sparse", "hybrid"];
  const resultsByMode: Record<RetrievalMode, Array<RetrievalEvaluationCase & {
    retrievedChunkKeys: string[];
    recallAt5: number;
  }>> = { dense: [], sparse: [], hybrid: [] };
  for (const item of cases) {
    for (const mode of modes) {
      const retrieved = await retrieveEvidenceWithMode(
        item.query,
        { paperId: item.paperId },
        5,
        mode,
      );
      const keys = new Set(retrieved.map((chunk) => chunk.chunkKey));
      const hits = item.expectedChunkKeys.filter((key) => keys.has(key)).length;
      resultsByMode[mode].push({
        ...item,
        retrievedChunkKeys: [...keys],
        recallAt5: hits / Math.max(1, item.expectedChunkKeys.length),
      });
    }
  }
  const summarize = (mode: RetrievalMode) => {
    const results = resultsByMode[mode];
    const identifierResults = results.filter((item) => item.caseType === "identifier");
    const average = (items: typeof results) =>
      items.length
        ? items.reduce((sum, result) => sum + result.recallAt5, 0) / items.length
        : null;
    return {
      recallAt5: average(results),
      identifierRecallAt5: average(identifierResults),
      evaluatedCases: results.length,
      identifierCases: identifierResults.length,
      cases: results,
    };
  };
  const comparison = {
    dense: summarize("dense"),
    sparse: summarize("sparse"),
    hybrid: summarize("hybrid"),
  };
  const denseRecall = comparison.dense.recallAt5;
  const hybridRecall = comparison.hybrid.recallAt5;
  const activateHybrid =
    denseRecall != null && hybridRecall != null && hybridRecall > denseRecall;
  return {
    // Preserve the original fields for existing evaluation clients.
    recallAt5: comparison.dense.recallAt5,
    evaluatedCases: comparison.dense.evaluatedCases,
    cases: comparison.dense.cases,
    comparison,
    recommendation: activateHybrid
      ? "Hybrid improved labeled Recall@5; it is safe to enable for this corpus."
      : cases.length
        ? "Hybrid did not beat dense retrieval on the labeled set; keep dense as the default."
        : "Add semantic and identifier-heavy labels before changing the production default.",
    activateHybrid,
  };
}

export async function evaluatePersistedVerification() {
  const claims = await db.select().from(researchClaimsTable);
  const displayable = claims.filter(
    (claim) =>
      claim.verificationStatus === "SUPPORTED" ||
      claim.verificationStatus === "PARTIALLY_SUPPORTED",
  );
  const grounded = displayable.filter(
    (claim) => claim.evidenceChunkIds.length > 0,
  );
  const comparisons = await db.select().from(researchComparisonsTable);
  const papers = await db.select().from(researchPapersTable);
  return {
    citationSupportRate: displayable.length
      ? grounded.length / displayable.length
      : null,
    displayedClaims: displayable.length,
    displayedClaimsWithEvidence: grounded.length,
    contradictionResults: comparisons.reduce<Record<string, number>>(
      (counts, item) => {
        counts[item.relationship] = (counts[item.relationship] ?? 0) + 1;
        return counts;
      },
      {},
    ),
    abstainingPapers: papers.filter(
      (paper) =>
        paper.priority === "LATER" && paper.missingInformation.length > 0,
    ).length,
    persistedPapers: papers.length,
    labeledAbstentionCases: 0,
  };
}

export async function validateExpectedEvidence(
  paperId: number,
  chunkKeys: string[],
) {
  const rows = await db
    .select({ chunkKey: researchChunksTable.chunkKey })
    .from(researchChunksTable)
    .where(eq(researchChunksTable.paperId, paperId));
  const available = new Set(rows.map((row) => row.chunkKey));
  return chunkKeys.every((key) => available.has(key));
}
