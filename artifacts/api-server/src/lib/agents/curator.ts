import { openai } from "@workspace/integrations-openai-ai-server";
import { db } from "@workspace/db";
import { itemsTable, rescueLogsTable } from "@workspace/db";
import { eq, and, ne, isNotNull, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "@workspace/db/schema";

// Accept either the main db or a transaction handle
type DbOrTx = NodePgDatabase<typeof schema> | Parameters<Parameters<typeof db.transaction>[0]>[0];

function todayDate(): string {
  return new Date().toISOString().split("T")[0]!;
}

export async function runCuratorAgent(): Promise<number | null> {
  const today = todayDate();

  // Check if we already ran today (hard cap: once per day for daily rescue)
  const existing = await db
    .select({ id: rescueLogsTable.id })
    .from(rescueLogsTable)
    .where(
      and(
        eq(rescueLogsTable.date, today),
        eq(rescueLogsTable.triggerType, "daily"),
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    return existing[0]!.id;
  }

  return runCuratorCore({ triggerType: "daily" });
}

export type EffortLevel = "quick" | "medium" | "deep";

export async function runOnDemandCuratorAgent(
  timeAvailable: EffortLevel,
): Promise<{ rescueId: number | null; limitReached: boolean }> {
  const today = todayDate();

  // Run the cap-check + log-insertion inside a serializable transaction so
  // concurrent requests cannot both observe capacity and race past the cap.
  return db.transaction(
    async (tx) => {
      // Lock the existing on-demand rows for today (SELECT ... FOR UPDATE)
      const onDemandToday = await tx
        .select({ id: rescueLogsTable.id })
        .from(rescueLogsTable)
        .where(
          and(
            eq(rescueLogsTable.date, today),
            eq(rescueLogsTable.triggerType, "on_demand"),
          ),
        )
        .for("update"); // advisory row lock — prevents concurrent cap bypass

      if (onDemandToday.length >= 5) {
        return { rescueId: null, limitReached: true };
      }

      // Run selection logic *within* the transaction so the log is inserted
      // before the transaction releases, making the count visible to other requests.
      const rescueId = await runCuratorCore(
        {
          triggerType: "on_demand",
          effortLevel: timeAvailable,
          timeAvailable,
        },
        tx,
      );

      return { rescueId, limitReached: false };
    },
    { isolationLevel: "serializable" },
  );
}

async function runCuratorCore(
  opts: {
    triggerType: "daily" | "on_demand";
    effortLevel?: EffortLevel;
    timeAvailable?: EffortLevel;
  },
  dbOrTx: DbOrTx = db,
): Promise<number | null> {
  const today = todayDate();

  // Get recent rescue history (last 30 picks) for variety weighting
  const history = await dbOrTx
    .select({
      itemId: rescueLogsTable.itemId,
      date: rescueLogsTable.date,
      userFeedback: rescueLogsTable.userFeedback,
    })
    .from(rescueLogsTable)
    .orderBy(sql`${rescueLogsTable.createdAt} DESC`)
    .limit(30);

  // Fetch eligible items: not dismissed/done, has been categorized.
  // Apply effort filter in SQL before the limit so we get up to 100 matching candidates.
  const eligibleConditions = [
    ne(itemsTable.status, "dismissed"),
    ne(itemsTable.status, "done"),
    isNotNull(itemsTable.whySavedSummary),
    isNotNull(itemsTable.intentType),
    ...(opts.effortLevel ? [eq(itemsTable.effortLevel, opts.effortLevel)] : []),
  ] as const;

  const eligible = await dbOrTx
    .select()
    .from(itemsTable)
    .where(and(...eligibleConditions))
    .orderBy(sql`${itemsTable.createdAt} ASC`) // Oldest first
    .limit(100);

  if (eligible.length === 0) return null;

  // Check snooze
  const now = new Date();
  let eligibleFiltered = eligible.filter((item) => {
    if (item.snoozeUntil && new Date(item.snoozeUntil) > now) return false;
    return true;
  });

  if (eligibleFiltered.length === 0) return null;

  // Exclude items already rescued today (daily or on-demand) to avoid repeats.
  // For on-demand, strictly return null if no alternatives remain — don't fall back.
  const rescuedTodayIds = await dbOrTx
    .select({ itemId: rescueLogsTable.itemId })
    .from(rescueLogsTable)
    .where(eq(rescueLogsTable.date, today));
  const rescuedTodaySet = new Set(rescuedTodayIds.map((r) => r.itemId));
  const deduped = eligibleFiltered.filter((item) => !rescuedTodaySet.has(item.id));

  if (opts.triggerType === "on_demand") {
    // For on-demand picks, don't fall back to already-rescued items
    if (deduped.length === 0) return null;
    eligibleFiltered = deduped;
  } else if (deduped.length > 0) {
    eligibleFiltered = deduped;
  }

  // Build a set of valid candidate IDs to validate the LLM's response
  const validIds = new Set(eligibleFiltered.map((item) => item.id));

  // Build context for the curator
  const effortLabel = opts.effortLevel
    ? `The user has selected "${opts.effortLevel}" effort level (${
        opts.effortLevel === "quick"
          ? "~10 minutes"
          : opts.effortLevel === "medium"
            ? "~1 hour"
            : "the afternoon"
      }). All candidates already match this effort level.`
    : "";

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

Today is ${today}. Your job is to pick exactly ONE item from the candidates below to surface to this person${opts.triggerType === "on_demand" ? " right now (they have free time)" : " today"}. The goal is to lower the activation energy for them to finally act on it.
${effortLabel ? `\n${effortLabel}\n` : ""}
Selection criteria (in order of priority):
1. Variety: Avoid picking the same intent type as recent rescues
2. Recency: Prefer items that haven't been rescued recently (or never)
3. Engagement: Slightly favor items the user previously gave positive feedback on

Recent rescue history:
${historyText}

Candidate items (format: ID | TYPE | EFFORT | LAST_RESCUED | SUMMARY):
${itemSummaries}

Respond with ONLY valid JSON in this exact format:
{
  "pickedId": <the numeric ID of the chosen item — MUST be one of the IDs listed above>,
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
    // JSON parse failed — fall back to oldest eligible item
    const fallback = eligibleFiltered[0]!;
    picked = { pickedId: fallback.id, reasoning: "This has been waiting the longest. Maybe today is the day." };
  }

  // Validate that the LLM returned an ID from the actual candidate set
  if (!picked.pickedId || !validIds.has(picked.pickedId)) {
    // LLM hallucinated an ID — fall back to oldest eligible item
    const fallback = eligibleFiltered[0]!;
    picked = { pickedId: fallback.id, reasoning: "This has been waiting the longest. Maybe today is the day." };
  }

  // Update item status
  await dbOrTx
    .update(itemsTable)
    .set({ status: "rescued", lastRescuedAt: now })
    .where(eq(itemsTable.id, picked.pickedId));

  // Create rescue log
  const [rescueLog] = await dbOrTx
    .insert(rescueLogsTable)
    .values({
      itemId: picked.pickedId,
      date: today,
      curatorReasoning: picked.reasoning?.slice(0, 1000) ?? null,
      triggerType: opts.triggerType,
      timeAvailable: opts.timeAvailable ?? null,
    })
    .returning();

  return rescueLog?.id ?? null;
}
