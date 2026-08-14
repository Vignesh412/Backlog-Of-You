import { Router } from "express";
import { db } from "@workspace/db";
import { itemsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { sql } from "drizzle-orm";

const router = Router();

// GET /stats/summary
router.get("/stats/summary", async (req, res) => {
  const all = await db
    .select({
      status: itemsTable.status,
      intentType: itemsTable.intentType,
    })
    .from(itemsTable);

  const total = all.length;
  const categorized = all.filter((i) => i.intentType !== null).length;
  const pending = total - categorized;

  const byStatus: Record<string, number> = {};
  const byIntent: Record<string, number> = {};

  for (const item of all) {
    byStatus[item.status] = (byStatus[item.status] ?? 0) + 1;
    if (item.intentType) {
      byIntent[item.intentType] = (byIntent[item.intentType] ?? 0) + 1;
    }
  }

  res.json({ total, categorized, pending, byStatus, byIntent });
});

// GET /stats/buckets
router.get("/stats/buckets", async (req, res) => {
  const items = await db
    .select()
    .from(itemsTable)
    .where(eq(itemsTable.status, "unrescued"));

  const buckets: Record<string, typeof items> = {};

  for (const item of items) {
    const key = item.intentType ?? "other";
    if (!buckets[key]) buckets[key] = [];
    buckets[key]!.push(item);
  }

  const intentOrder = ["learn", "build", "watch", "buy", "visit", "other"];
  const result = intentOrder
    .filter((k) => buckets[k] && buckets[k]!.length > 0)
    .map((intentType) => ({
      intentType,
      count: buckets[intentType]!.length,
      items: buckets[intentType]!.map((item) => ({
        id: item.id,
        rawText: item.rawText,
        url: item.url,
        source: item.source,
        dateSaved: item.dateSaved,
        intentType: item.intentType,
        effortLevel: item.effortLevel,
        whySavedSummary: item.whySavedSummary,
        displayTitle: item.displayTitle,
        displayImageUrl: item.displayImageUrl,
        displaySourceName: item.displaySourceName,
        status: item.status,
        lastRescuedAt: item.lastRescuedAt?.toISOString() ?? null,
        snoozeUntil: item.snoozeUntil?.toISOString() ?? null,
        createdAt: item.createdAt.toISOString(),
      })),
    }));

  res.json(result);
});

export default router;
