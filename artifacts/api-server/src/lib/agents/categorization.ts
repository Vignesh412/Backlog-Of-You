import { ai } from "@workspace/integrations-gemini-ai";
import { batchProcess } from "@workspace/integrations-gemini-ai/batch";
import { db } from "@workspace/db";
import { itemsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

interface CategorizationResult {
  intentType: "learn" | "build" | "buy" | "visit" | "watch" | "other";
  effortLevel: "quick" | "medium" | "deep";
  whySavedSummary: string;
}

interface ItemToClassify {
  id: number;
  rawText: string;
  url: string | null;
}

const BATCH_SIZE = 15;

function buildPrompt(items: ItemToClassify[]): string {
  const itemList = items
    .map(
      (item, i) =>
        `${i + 1}. TEXT: ${item.rawText}${item.url ? ` | URL: ${item.url}` : ""}`,
    )
    .join("\n");

  return `You are an empathetic assistant helping someone understand their own saved intentions.

For each item below, classify it and generate a short empathetic sentence about why the person probably saved it.

Items:
${itemList}

For each item, output exactly this JSON format (an array of ${items.length} objects, one per item, in the same order):
[
  {
    "intentType": "learn" | "build" | "buy" | "visit" | "watch" | "other",
    "effortLevel": "quick" | "medium" | "deep",
    "whySavedSummary": "A warm 1-sentence empathetic guess, e.g. 'You probably wanted to finally understand how Kubernetes really works.'"
  }
]

Guidelines:
- learn: articles, tutorials, courses, docs, papers
- build: GitHub repos, tools, frameworks, starter kits, side-project ideas
- buy: products, apps, services, subscriptions
- visit: places, restaurants, events, locations
- watch: YouTube videos, films, shows, talks
- other: anything that doesn't clearly fit
- quick: under 15 minutes of engagement
- medium: an afternoon's worth
- deep: multi-day or weekend project
- whySavedSummary: Write from the user's perspective, warm and specific. Max 120 characters.

Respond with ONLY the JSON array, no markdown, no explanation.`;
}

export async function categorizeItems(itemIds: number[]): Promise<void> {
  // Fetch uncategorized items
  const items: ItemToClassify[] = await db
    .select({ id: itemsTable.id, rawText: itemsTable.rawText, url: itemsTable.url })
    .from(itemsTable)
    .where(eq(itemsTable.intentType, null as unknown as string));

  const toProcess = items.filter((item) => itemIds.includes(item.id));
  if (toProcess.length === 0) return;

  // Split into batches of BATCH_SIZE
  const batches: ItemToClassify[][] = [];
  for (let i = 0; i < toProcess.length; i += BATCH_SIZE) {
    batches.push(toProcess.slice(i, i + BATCH_SIZE));
  }

  // Hard cap: prevent runaway API calls
  const MAX_BATCHES = 50; // 750 items max per import call
  const capped = batches.slice(0, MAX_BATCHES);

  await batchProcess(
    capped,
    async (batch) => {
      const prompt = buildPrompt(batch);

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: { maxOutputTokens: 8192, responseMimeType: "application/json" },
      });

      const text = response.text ?? "[]";
      let results: CategorizationResult[];
      try {
        results = JSON.parse(text);
      } catch {
        // If parsing fails, skip this batch — items remain uncategorized
        return;
      }

      if (!Array.isArray(results) || results.length !== batch.length) return;

      // Update each item in the DB
      for (let i = 0; i < batch.length; i++) {
        const item = batch[i];
        const result = results[i];
        if (!item || !result) continue;

        await db
          .update(itemsTable)
          .set({
            intentType: result.intentType,
            effortLevel: result.effortLevel,
            whySavedSummary: result.whySavedSummary?.slice(0, 300) ?? null,
          })
          .where(eq(itemsTable.id, item.id));
      }
    },
    { concurrency: 2, retries: 3 },
  );
}
