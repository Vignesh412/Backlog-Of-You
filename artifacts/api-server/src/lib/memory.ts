import { MemoryClient } from "mem0ai";

let client: MemoryClient | null = null;

function getClient() {
  const apiKey = process.env.MEM0_API_KEY;
  if (!apiKey) return null;
  client ??= new MemoryClient({ apiKey });
  return client;
}

export async function checkMemoryConnection() {
  const memory = getClient();
  if (!memory) return { configured: false, connected: false };
  try {
    await memory.ping();
    return { configured: true, connected: true };
  } catch {
    return { configured: true, connected: false };
  }
}

export async function rememberUserContext(input: {
  userId: string;
  text: string;
  category:
    | "learning_preference"
    | "research_focus"
    | "confirmed_understanding"
    | "decision"
    | "created_artifact"
    | "completed_action";
  intentionId?: string;
  criterionId?: string;
  resourceId?: string;
}) {
  const memory = getClient();
  if (!memory) return [];
  return memory.add([{ role: "user", content: input.text }], {
    userId: input.userId,
    metadata: {
      category: input.category,
      intentionId: input.intentionId,
      criterionId: input.criterionId,
      resourceId: input.resourceId,
      source: "the-backlog-of-you",
    },
    infer: true,
  });
}

export async function recallUserContext(input: {
  userId: string;
  query: string;
  intentionId?: string;
  topK?: number;
}) {
  const memory = getClient();
  if (!memory) return [];
  const filters: Record<string, unknown> = { user_id: input.userId };
  if (input.intentionId)
    filters.metadata = { intentionId: input.intentionId };
  const response = await memory.search(input.query, {
    filters,
    topK: Math.min(10, Math.max(1, input.topK ?? 5)),
    latestOnly: true,
  });
  return response.results.map((item) => ({
    id: item.id,
    memory: item.memory ?? item.data?.memory ?? "",
    score: item.score,
    metadata: item.metadata,
  }));
}
