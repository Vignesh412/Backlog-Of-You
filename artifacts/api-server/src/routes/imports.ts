import { Router } from "express";
import { db } from "@workspace/db";
import { itemsTable } from "@workspace/db";
import { eq, isNull } from "drizzle-orm";
import { ImportBookmarksBody, ImportGithubStarsBody, ImportGithubReposBody, ImportManualBody, ImportYoutubeBody } from "@workspace/api-zod";
import { parseBookmarksHtml } from "../lib/parsers/bookmarks";
import { fetchGithubStars, fetchSpecificGithubRepos } from "../lib/parsers/github";
import { parseManualText } from "../lib/parsers/manual";
import { parseYoutubeContent } from "../lib/parsers/youtube";
import { categorizeItems } from "../lib/agents/categorization";
import { enrichItems, getEnrichmentStatus, retryFailedEnrichment } from "../lib/agents/enrichment";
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
        // Use pre-populated display fields if provided (e.g. GitHub parser fills these in);
        // for items with no URL, use rawText as the display title directly.
        displayTitle: item.displayTitle ?? (item.url ? null : item.rawText.slice(0, 255)),
        displayImageUrl: item.displayImageUrl ?? null,
        displaySourceName: item.displaySourceName ?? null,
      })
      .returning({ id: itemsTable.id });

    if (inserted_row) {
      ids.push(inserted_row.id);
      inserted++;
    }
  }

  return { inserted, skipped, ids };
}

// Kick off categorization + enrichment in background (non-blocking)
function kickoffCategorization(ids: number[]) {
  if (ids.length === 0) return;
  categorizeItems(ids).catch(() => {});
}

function kickoffEnrichment(ids: number[]) {
  if (ids.length === 0) return;
  enrichItems(ids).catch(() => {});
}

function kickoffBackground(ids: number[]) {
  kickoffCategorization(ids);
  kickoffEnrichment(ids);
}

// POST /imports/bookmarks
router.post("/imports/bookmarks", async (req, res) => {
  const parsed = ImportBookmarksBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const items = parseBookmarksHtml(parsed.data.htmlContent);
  if (items.length === 0) {
    res.json({ imported: 0, skipped: 0, message: "No bookmarks found.", jobStarted: false });
    return;
  }

  const { inserted, skipped, ids } = await insertItems(items);
  kickoffBackground(ids);

  res.json({
    imported: inserted,
    skipped,
    message: `Imported ${inserted} bookmark${inserted !== 1 ? "s" : ""}${skipped > 0 ? `, skipped ${skipped} duplicates` : ""}. Processing in the background.`,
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
  kickoffBackground(ids);

  res.json({
    imported: inserted,
    skipped,
    message: `Imported ${inserted} starred repo${inserted !== 1 ? "s" : ""}${skipped > 0 ? `, skipped ${skipped} duplicates` : ""}. Processing in the background.`,
    jobStarted: ids.length > 0,
  });
});

// POST /imports/github-repos
router.post("/imports/github-repos", async (req, res) => {
  const parsed = ImportGithubReposBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const lines = parsed.data.repos;
  if (lines.length === 0) {
    res.json({ imported: 0, skipped: 0, message: "No repos provided.", jobStarted: false });
    return;
  }

  let fetchResult: Awaited<ReturnType<typeof fetchSpecificGithubRepos>>;
  try {
    fetchResult = await fetchSpecificGithubRepos(lines);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "GitHub fetch failed";
    res.status(400).json({ error: msg });
    return;
  }

  const { items, failed } = fetchResult;
  const { inserted, skipped, ids } = await insertItems(items);
  kickoffBackground(ids);

  const parts = [`Imported ${inserted} repo${inserted !== 1 ? "s" : ""}`];
  if (skipped > 0) parts.push(`skipped ${skipped} already in backlog`);
  if (failed > 0) parts.push(`${failed} not found`);

  res.json({
    imported: inserted,
    skipped,
    message: parts.join(", ") + ". Processing in the background.",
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
    res.json({ imported: 0, skipped: 0, message: "No items found.", jobStarted: false });
    return;
  }

  const { inserted, skipped, ids } = await insertItems(items);
  kickoffBackground(ids);

  res.json({
    imported: inserted,
    skipped,
    message: `Imported ${inserted} item${inserted !== 1 ? "s" : ""}${skipped > 0 ? `, skipped ${skipped} duplicates` : ""}. Processing in the background.`,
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
  kickoffBackground(ids);

  res.json({
    imported: inserted,
    skipped,
    message: `Imported ${inserted} YouTube video${inserted !== 1 ? "s" : ""}${skipped > 0 ? `, skipped ${skipped} duplicates` : ""}. Processing in the background.`,
    jobStarted: ids.length > 0,
  });
});

// GET /imports/status
router.get("/imports/status", async (req, res) => {
  const total = await db.$count(itemsTable);
  const pendingCount = await db.$count(itemsTable, isNull(itemsTable.intentType));

  res.json({
    total,
    categorized: total - pendingCount,
    pending: pendingCount,
    isProcessing: pendingCount > 0,
  });
});

// GET /imports/enrichment-status — debug/admin view of enrichment health
router.get("/imports/enrichment-status", async (req, res) => {
  const status = await getEnrichmentStatus();
  res.json(status);
});

// POST /imports/enrichment-retry — re-attempt enrichment for items that fell back to raw URL
router.post("/imports/enrichment-retry", async (req, res) => {
  // Run in background so the HTTP response is immediate
  retryFailedEnrichment().catch(() => {});
  res.json({ message: "Enrichment retry started in the background." });
});

export default router;
