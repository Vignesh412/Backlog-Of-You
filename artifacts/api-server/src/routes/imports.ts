import { Router } from "express";
import { db } from "@workspace/db";
import { itemsTable } from "@workspace/db";
import { eq, isNull } from "drizzle-orm";
import { ImportBookmarksBody, ImportGithubStarsBody, ImportManualBody, ImportYoutubeBody } from "@workspace/api-zod";
import { parseBookmarksHtml } from "../lib/parsers/bookmarks";
import { fetchGithubStars } from "../lib/parsers/github";
import { parseManualText } from "../lib/parsers/manual";
import { parseYoutubeContent } from "../lib/parsers/youtube";
import { categorizeItems } from "../lib/agents/categorization";
import type { ParsedItem } from "../lib/parsers/bookmarks";

const router = Router();

// Helper: insert parsed items, skip duplicates by URL
async function insertItems(parsed: ParsedItem[]): Promise<{ inserted: number; skipped: number; ids: number[] }> {
  let inserted = 0;
  let skipped = 0;
  const ids: number[] = [];

  for (const item of parsed) {
    // Check for URL-based duplicate
    if (item.url) {
      const existing = await db
        .select({ id: itemsTable.id })
        .from(itemsTable)
        .where(eq(itemsTable.url, item.url))
        .limit(1);

      if (existing.length > 0) {
        skipped++;
        continue;
      }
    }

    const [inserted_row] = await db
      .insert(itemsTable)
      .values({
        rawText: item.rawText.slice(0, 1000),
        url: item.url,
        source: item.source,
        dateSaved: item.dateSaved,
        status: "unrescued",
      })
      .returning({ id: itemsTable.id });

    if (inserted_row) {
      ids.push(inserted_row.id);
      inserted++;
    }
  }

  return { inserted, skipped, ids };
}

// Kick off categorization in background (non-blocking)
function kickoffCategorization(ids: number[]) {
  if (ids.length === 0) return;
  categorizeItems(ids).catch(() => {
    // Categorization failure is non-fatal — items just stay uncategorized
  });
}

// POST /imports/bookmarks
router.post("/imports/bookmarks", async (req, res) => {
  const parsed = ImportBookmarksBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  let items: ParsedItem[];
  try {
    items = parseBookmarksHtml(parsed.data.htmlContent);
  } catch (e) {
    res.status(400).json({ error: "Failed to parse bookmarks HTML" });
    return;
  }

  const { inserted, skipped, ids } = await insertItems(items);
  kickoffCategorization(ids);

  res.json({
    imported: inserted,
    skipped,
    message: `Imported ${inserted} bookmarks${skipped > 0 ? `, skipped ${skipped} duplicates` : ""}. Categorization is running in the background.`,
    jobStarted: ids.length > 0,
  });
});

// POST /imports/github
router.post("/imports/github", async (req, res) => {
  const parsed = ImportGithubStarsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  let items: ParsedItem[];
  try {
    items = await fetchGithubStars(parsed.data.username.trim());
  } catch (e) {
    const msg = e instanceof Error ? e.message : "GitHub fetch failed";
    res.status(400).json({ error: msg });
    return;
  }

  const { inserted, skipped, ids } = await insertItems(items);
  kickoffCategorization(ids);

  res.json({
    imported: inserted,
    skipped,
    message: `Imported ${inserted} starred repos from @${parsed.data.username}${skipped > 0 ? `, skipped ${skipped} duplicates` : ""}. Categorization is running in the background.`,
    jobStarted: ids.length > 0,
  });
});

// POST /imports/manual
router.post("/imports/manual", async (req, res) => {
  const parsed = ImportManualBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const items = parseManualText(parsed.data.text);
  if (items.length === 0) {
    res.json({ imported: 0, skipped: 0, message: "No items found in the pasted text.", jobStarted: false });
    return;
  }

  const { inserted, skipped, ids } = await insertItems(items);
  kickoffCategorization(ids);

  res.json({
    imported: inserted,
    skipped,
    message: `Imported ${inserted} items${skipped > 0 ? `, skipped ${skipped} duplicates` : ""}. Categorization is running in the background.`,
    jobStarted: ids.length > 0,
  });
});

// POST /imports/youtube
router.post("/imports/youtube", async (req, res) => {
  const parsed = ImportYoutubeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const items = parseYoutubeContent(parsed.data.content);
  if (items.length === 0) {
    res.json({ imported: 0, skipped: 0, message: "No YouTube URLs found.", jobStarted: false });
    return;
  }

  const { inserted, skipped, ids } = await insertItems(items);
  kickoffCategorization(ids);

  res.json({
    imported: inserted,
    skipped,
    message: `Imported ${inserted} YouTube videos${skipped > 0 ? `, skipped ${skipped} duplicates` : ""}. Categorization is running in the background.`,
    jobStarted: ids.length > 0,
  });
});

// GET /imports/status
router.get("/imports/status", async (req, res) => {
  const [totals] = await db
    .select({
      total: db.$count(itemsTable),
    })
    .from(itemsTable);

  const [pending] = await db
    .select({
      pending: db.$count(itemsTable),
    })
    .from(itemsTable)
    .where(isNull(itemsTable.intentType));

  const total = Number(totals?.total ?? 0);
  const pendingCount = Number(pending?.pending ?? 0);

  res.json({
    total,
    categorized: total - pendingCount,
    pending: pendingCount,
    isProcessing: pendingCount > 0,
  });
});

export default router;
