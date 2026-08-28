import type {
  CompletionCriterion,
  Intention,
  IntentionResource,
} from "@/features/intentions/types";

const USER_KEY = "backlog-memory-user-v1";

export type RecalledMemory = {
  id: string;
  memory: string;
  score?: number;
  metadata?: {
    category?: string;
    intentionId?: string;
    criterionId?: string;
    resourceId?: string;
  };
};

export function memoryUserId() {
  const existing = localStorage.getItem(USER_KEY);
  if (existing) return existing;
  const id = `backlog-user-${crypto.randomUUID()}`;
  localStorage.setItem(USER_KEY, id);
  return id;
}

async function post(path: string, body: Record<string, unknown>) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(`Memory request failed (${response.status})`);
  return response;
}

export async function rememberCompletion(input: {
  intention: Intention;
  criterion: CompletionCriterion;
  resource: IntentionResource;
  completionNote?: string;
}) {
  const { intention, criterion, resource, completionNote } = input;
  const category =
    criterion.kind === "DECIDE"
      ? "decision"
      : criterion.kind === "BUILD"
        ? "created_artifact"
        : criterion.kind === "DO"
          ? "completed_action"
          : "confirmed_understanding";
  const detail = completionNote?.trim();
  const text =
    criterion.kind === "DECIDE"
      ? `For “${intention.title}”, I chose ${detail}. This completed: ${criterion.description}.`
      : criterion.kind === "BUILD"
        ? `For “${intention.title}”, I created ${detail}. This completed: ${criterion.description}.`
        : criterion.kind === "DO"
          ? `For “${intention.title}”, I completed “${criterion.description}” using ${resource.title}.`
          : `I understand “${criterion.description}” for “${intention.title}” after using ${resource.title}.`;

  await post("/api/research/memory", {
    userId: memoryUserId(),
    text,
    category,
    intentionId: intention.id,
    criterionId: criterion.id,
    resourceId: resource.id,
  });
}

export async function rememberUpdatedChoice(input: {
  intention: Intention;
  criterion: CompletionCriterion;
  choice: string;
}) {
  const { intention, criterion, choice } = input;
  await post("/api/research/memory", {
    userId: memoryUserId(),
    text: `For “${intention.title}”, I changed my choice to ${choice}. This completed: ${criterion.description}.`,
    category: "decision",
    intentionId: intention.id,
    criterionId: criterion.id,
  });
}

export async function recallIntentionMemories(intention: Intention) {
  const response = await post("/api/research/memory/search", {
    userId: memoryUserId(),
    intentionId: intention.id,
    query: `${intention.title}. ${intention.inferredPurpose}. ${intention.criteria
      .map((criterion) => criterion.description)
      .join(" ")}`,
    topK: 10,
  });
  return (await response.json()) as RecalledMemory[];
}
