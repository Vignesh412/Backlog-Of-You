export type IntentionConfidence = "CONFIDENT" | "TENTATIVE" | "UNCLEAR";
export type CriterionStatus =
  "COVERED" | "PARTIALLY_COVERED" | "MISSING" | "UNCERTAIN";
export type IntentionStatus = "ACTIVE" | "COMPLETED" | "ABANDONED";
export type ResourceType =
  "youtube" | "article" | "github" | "dataset" | "paper" | "text";
export type CriterionKind = "KNOW" | "DO" | "BUILD" | "DECIDE";
export type ActionKind = "LEARN" | "DO" | "BUILD" | "DECIDE";

export type CompletionCriterion = {
  id: string;
  description: string;
  kind: CriterionKind;
  status: CriterionStatus;
  userApproved: boolean;
  completionNote?: string;
};
export type ResourceContribution = {
  criterionId: string;
  coverage: "STRONG" | "PARTIAL" | "WEAK";
  confidence: number;
  evidence: string;
};
export type IntentionResource = {
  id: string;
  type: ResourceType;
  title: string;
  url?: string;
  source?: string;
  userReason?: string;
  inferredIntention?: string;
  assignmentConfidence: IntentionConfidence;
  intentionId: string | null;
  consumed: boolean;
  minimumAction: string;
  actionKind: ActionKind;
  minimumMinutes: number;
  recommendedPart?: string;
  contributions: ResourceContribution[];
  uniqueValue: string[];
  demo?: boolean;
};
export type Intention = {
  id: string;
  title: string;
  inferredPurpose: string;
  confidence: IntentionConfidence;
  status: IntentionStatus;
  createdAt: string;
  closedAt?: string;
  criteria: CompletionCriterion[];
  owner?: string;
  team?: string;
  decisionDeadline?: string;
  constraints?: string[];
  demo?: boolean;
};
export type IntentionState = {
  intentions: Intention[];
  resources: IntentionResource[];
};
export type ClosureAction = {
  resource: IntentionResource;
  criteriaCovered: string[];
  score: number;
};
