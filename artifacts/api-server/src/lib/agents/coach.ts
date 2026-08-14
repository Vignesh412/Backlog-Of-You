import { openai } from "@workspace/integrations-openai-ai-server";
import { db } from "@workspace/db";
import { rescueLogsTable, itemsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export async function generateCoachHint(rescueId: number): Promise<string> {
  // Check cache first
  const existing = await db
    .select({ coachHint: rescueLogsTable.coachHint, itemId: rescueLogsTable.itemId })
    .from(rescueLogsTable)
    .where(eq(rescueLogsTable.id, rescueId))
    .limit(1);

  if (!existing[0]) throw new Error("Rescue log not found");

  if (existing[0].coachHint) {
    return existing[0].coachHint;
  }

  // Fetch item details
  const item = await db
    .select()
    .from(itemsTable)
    .where(eq(itemsTable.id, existing[0].itemId))
    .limit(1);

  if (!item[0]) throw new Error("Item not found");

  const { rawText, url, intentType, whySavedSummary } = item[0];

  const intentPrompts: Record<string, string> = {
    build: "Provide the exact git clone command (or npm install command) and one sentence about what makes this worth 30 minutes to explore.",
    learn: "Write a 2-3 sentence preview of what this covers and one honest reason why it's worth 5 minutes right now.",
    watch: "Mention the kind of content it is and write one sentence hook that would make someone press play immediately.",
    buy: "Write one sentence about the specific problem this solves for this person, making it feel like the right moment to finally check it out.",
    visit: "Write one warm sentence that makes this place feel worth going to today or planning soon.",
    other: "Write 2 sentences: what this is and what the easiest possible first step would be.",
  };

  const intentGuide = intentPrompts[intentType ?? "other"] ?? intentPrompts.other!;

  const prompt = `You are a warm, practical coach helping someone take the first step on something they've been putting off.

Item: ${rawText}${url ? `\nURL: ${url}` : ""}
Why they saved it: ${whySavedSummary ?? "Unknown"}
Type: ${intentType ?? "general"}

Your task: ${intentGuide}

Keep it under 200 characters. Be warm and specific, not generic. Respond with only the hint text, no quotes, no preamble.`;

  const response = await openai.chat.completions.create({
    model: "gpt-5-nano",
    max_completion_tokens: 200,
    messages: [{ role: "user", content: prompt }],
  });

  const hint = response.choices[0]?.message?.content?.trim() ?? "Take one small step today — even 5 minutes is enough to get started.";

  // Cache in DB
  await db
    .update(rescueLogsTable)
    .set({ coachHint: hint })
    .where(eq(rescueLogsTable.id, rescueId));

  return hint;
}
