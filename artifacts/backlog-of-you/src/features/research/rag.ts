import type { EvidenceChunk, ResearchPaper, VerificationStatus } from "./types"

const stop = new Set("the a an and or of to in is are was were this that with for from under over into on it its".split(" "))
const terms = (text: string) => [...new Set(text.toLowerCase().match(/[a-z0-9]+/g)?.filter(word => word.length > 2 && !stop.has(word)) ?? [])]

// Local, deterministic feature embeddings keep the demo retrieval path usable
// offline. Production can swap this adapter for hosted embeddings/pgvector
// without changing the evidence-first orchestration above it.
export function embedText(text: string, dimensions = 192) {
  const vector = new Array<number>(dimensions).fill(0)
  for (const term of terms(text)) {
    let hash = 2166136261
    for (let index = 0; index < term.length; index++) hash = Math.imul(hash ^ term.charCodeAt(index), 16777619)
    vector[Math.abs(hash) % dimensions]! += 1
  }
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1
  return vector.map(value => value / norm)
}

function cosine(a: number[], b: number[]) { return a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0) }

export function decomposeDecision(paper: ResearchPaper, focus: string) {
  return [
    `What problem does ${paper.title} address?`, `What is its main contribution?`,
    `What overlaps with ${focus}?`, "What method, dataset, condition, result, or limitation is unique?",
    "Which evidence-bearing sections deserve human reading?", "Is equivalent evidence already present elsewhere?",
  ]
}

export function retrieve(chunks: EvidenceChunk[], query: string, topK = 5, filters?: { paperId?: string; section?: string }) {
  const queryVector = embedText(query)
  return chunks.map(chunk => {
    return { chunk, score: cosine(queryVector, embedText(`${chunk.section} ${chunk.text}`)) }
  }).filter(item => item.score > 0 && (!filters?.paperId || item.chunk.paperId === filters.paperId) && (!filters?.section || item.chunk.section === filters.section)).sort((a, b) => b.score - a.score).slice(0, topK)
}

export function compareClaims(left: ResearchPaper, right: ResearchPaper) {
  const sharedThemes = left.themes.filter(theme => right.themes.includes(theme))
  const leftConditions = new Set(left.claims.flatMap(claim => claim.conditions))
  const rightConditions = new Set(right.claims.flatMap(claim => claim.conditions))
  const comparableConditions = [...leftConditions].filter(condition => rightConditions.has(condition))
  return {
    sharedThemes,
    overlap: sharedThemes.length > 0,
    contradiction: comparableConditions.length ? "POTENTIAL_CONTRADICTION" : "APPARENT_CONFLICT_DIFFERENT_CONDITIONS",
    comparableConditions,
  } as const
}

export function prosecute(claim: string, evidence: EvidenceChunk[]): { status: VerificationStatus; confidence: number; reason: string } {
  if (!evidence.length) return { status: "UNSUPPORTED", confidence: 0.98, reason: "No source passage was retrieved." }
  const claimTerms = terms(claim)
  const evidenceTerms = terms(evidence.map(item => item.text).join(" "))
  const coverage = claimTerms.filter(word => evidenceTerms.includes(word)).length / Math.max(1, claimTerms.length)
  if (coverage >= .62) return { status: "SUPPORTED", confidence: Math.min(.98, .65 + coverage / 3), reason: "The cited passage directly covers the claim's key terms and scope." }
  if (coverage >= .36) return { status: "PARTIALLY_SUPPORTED", confidence: .72, reason: "The passage supports the topic but not every condition in the claim." }
  return { status: "UNSUPPORTED", confidence: .86, reason: "The passage is related, but does not establish the claim." }
}

export function buildSession(papers: ResearchPaper[], budget: number) {
  const rank = { READ: 0, SKIM: 1, LATER: 2, ARCHIVE: 3 }
  const candidates = [...papers].filter(p => p.priority !== "ARCHIVE").sort((a, b) => rank[a.priority] - rank[b.priority] || b.uniqueValue.length - a.uniqueValue.length)
  let remaining = budget
  const items: Array<ResearchPaper & { sessionMinutes: number }> = []
  for (const paper of candidates) {
    const minutes = Math.min(paper.estimatedMinutes, remaining)
    if (minutes < 5) continue
    items.push({ ...paper, sessionMinutes: minutes })
    remaining -= minutes
    if (remaining < 5) break
  }
  return { items, used: budget - remaining }
}
