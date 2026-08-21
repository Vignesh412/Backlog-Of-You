export type ResearchPriority = "READ" | "SKIM" | "LATER" | "ARCHIVE"
export type VerificationStatus = "SUPPORTED" | "PARTIALLY_SUPPORTED" | "UNSUPPORTED" | "CONTRADICTED"

export type EvidenceChunk = {
  id: string
  paperId: string
  page: number | null
  section: string
  text: string
}

export type ResearchClaim = {
  id: string
  paperId: string
  text: string
  type: "method" | "result" | "limitation" | "dataset" | "assumption" | "conclusion"
  conditions: string[]
  evidenceChunkIds: string[]
  verification: VerificationStatus
  confidence: number
}

export type ResearchPaper = {
  id: string
  title: string
  authors: string[]
  year: number | null
  sourceUrl?: string
  dateSaved: string
  reasonSaved: string
  priority: ResearchPriority
  estimatedMinutes: number
  themes: string[]
  recommendedSections: string[]
  whyNow: string
  uniqueValue: string[]
  missingInformation: string[]
  labels: string[]
  chunks: EvidenceChunk[]
  claims: ResearchClaim[]
  demo?: boolean
}

export type ResearchSettings = {
  focus: string
  question: string
}

export type ResearchState = {
  settings: ResearchSettings
  papers: ResearchPaper[]
  archivedIds: string[]
  completedSectionIds: string[]
  activity: ResearchActivity[]
}

export type ResearchActivity = {
  id: string
  type: "session_completed" | "paper_archived"
  date: string
  title: string
  detail: string
  paperId?: string
}
