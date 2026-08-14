import { openai } from "@workspace/integrations-openai-ai-server";
import { db } from "@workspace/db";
import { itemsTable, rescueLogsTable } from "@workspace/db";
import { eq, and, ne, isNotNull, sql } from "drizzle-orm";

function todayDate(): string {
  return new Date().toISOString().split("T")[0]!;
}

export async function runCuratorAgent(): Promise<number | null> {
  const today = todayDate();

  // Check if we already ran today (hard cap: once per day)
  const existing = await db
    .select({ id: rescueLogsTable.id })
    .from(rescueLogsTable)
    .where(eq(rescueLogsTable.date, today))
    .limit(1);

  if (existing.length > 0) {
    return existing[0]!.id;
  }

  // Get recent rescue history (last 30 picks) for variety weighting
  const history = await db
    .select({
      itemId: rescueLogsTable.itemId,
      date: rescueLogsTable.date,
      userFeedback: rescueLogsTable.userFeedback,
    })
    .from(rescueLogsTable)
    .orderBy(sql`${rescueLogsTable.createdAt} DESC`)
    .limit(30);

  const recentItemIds = new Set(history.map((h) => h.itemId));
  const recentBuckets = new Set<string>();
  // We'd need to join with items to get the buckets, but let's keep it simple

  // Fetch eligible items: unrescued, has a whySavedSummary (categorized)
  const eligible = await db
    .select()
    .from(itemsTable)
    .where(
      and(
        ne(itemsTable.status, "dismissed"),
        ne(itemsTable.status, "done"),
        isNotNull(itemsTable.whySavedSummary),
        isNotNull(itemsTable.intentType),
      ),
    )
    .orderBy(sql`${itemsTable.createdAt} ASC`) // Oldest first
    .limit(100);

  if (eligible.length === 0) return null;

  // Check snooze
  const now = new Date();
  const eligibleFiltered = eligible.filter((item) => {
    if (item.snoozeUntil && new Date(item.snoozeUntil) > now) return false;
    return true;
  });

  if (eligibleFiltered.length === 0) return null;

  // Build context for the curator
  const itemSummaries = eligibleFiltered
    .slice(0, 30) // Send at most 30 candidates to the LLM
    .map(
      (item) =>
        `ID:${item.id} | TYPE:${item.intentType} | EFFORT:${item.effortLevel} | LAST_RESCUED:${item.lastRescuedAt ? new Date(item.lastRescuedAt).toLocaleDateString() : "never"} | SUMMARY: ${item.whySavedSummary}`,
    )
    .join("\n");

  const historyText =
    history.length > 0
      ? history
          .map((h) => `Date:${h.date} | Item:${h.itemId} | Feedback:${h.userFeedback ?? "none"}`)
          .join("\n")
      : "No previous rescues";

  const prompt = `You are a thoughtful curator helping someone rediscover their forgotten intentions.

Today is ${today}. Your job is to pick exactly ONE item from the candidates below to surface to this person today. The goal is to lower the activation energy for them to finally act on it.

Selection criteria (in order of priority):
1. Variety: Avoid picking the same intent type as recent rescues
2. Recency: Prefer items that haven't been rescued recently (or never)
3. Engagement: Slightly favor items the user previously gave positive feedback on
4. Mix: Balance quick wins and deeper projects

Recent rescue history:
${historyText}

Candidate items (format: ID | TYPE | EFFORT | LAST_RESCUED | SUMMARY):
${itemSummaries}

Respond with ONLY valid JSON in this exact format:
{
  "pickedId": <the numeric ID of the chosen item>,
  "reasoning": "<1-3 warm, specific sentences explaining why you picked this one today. Be personal and a little poetic. Example: 'You starred this three months ago right after finishing a similar project. Might be a good weekend to finally try it.'>"
}`;

  const response = await openai.chat.completions.create({
    model: "gpt-5-nano",
    max_completion_tokens: 500,
    messages: [{ role: "user", content: prompt }],
  });

  const text = response.choices[0]?.message?.content ?? "{}";
  let picked: { pickedId: number; reasoning: string };
  try {
    picked = JSON.parse(text);
  } catch {
    // Fall back to oldest eligible item
    const fallback = eligibleFiltered[0]!;
    picked = { pickedId: fallback.id, reasoning: "This has been waiting the longest. Maybe today is the day." };
  }

  if (!picked.pickedId) return null;

  // Update item status
  await db
    .update(itemsTable)
    .set({ status: "rescued", lastRescuedAt: now })
    .where(eq(itemsTable.id, picked.pickedId));

  // Create rescue log
  const [rescueLog] = await db
    .insert(rescueLogsTable)
    .values({
      itemId: picked.pickedId,
      date: today,
      curatorReasoning: picked.reasoning?.slice(0, 1000) ?? null,
    })
    .returning();

  return rescueLog?.id ?? null;
}
