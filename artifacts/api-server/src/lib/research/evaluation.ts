import {
  db,
  researchChunksTable,
  researchClaimsTable,
  researchComparisonsTable,
  researchPapersTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import { retrieveEvidence } from "./pipeline";

export type RetrievalEvaluationCase = {
  query: string;
  expectedChunkKeys: string[];
  paperId?: number;
};

export async function evaluateRetrieval(cases: RetrievalEvaluationCase[]) {
  const results = [];
  for (const item of cases) {
    const retrieved = await retrieveEvidence(
      item.query,
      { paperId: item.paperId },
      5,
    );
    const keys = new Set(retrieved.map((chunk) => chunk.chunkKey));
    const hits = item.expectedChunkKeys.filter((key) => keys.has(key)).length;
    results.push({
      query: item.query,
      expectedChunkKeys: item.expectedChunkKeys,
      retrievedChunkKeys: [...keys],
      recallAt5: hits / Math.max(1, item.expectedChunkKeys.length),
    });
  }
  return {
    recallAt5: results.length
      ? results.reduce((sum, result) => sum + result.recallAt5, 0) /
        results.length
      : null,
    evaluatedCases: results.length,
    cases: results,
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
