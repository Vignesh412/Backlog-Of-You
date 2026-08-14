import { Router } from "express";
import { db } from "@workspace/db";
import { itemsTable, rescueLogsTable } from "@workspace/db";
import { desc, eq, isNotNull, ne } from "drizzle-orm";
import { GetCoachHintParams, GetRescueHistoryQueryParams } from "@workspace/api-zod";
import { runCuratorAgent, runOnDemandCuratorAgent, EffortLevel } from "../lib/agents/curator";
import { generateCoachHint } from "../lib/agents/coach";
import { enrichItems } from "../lib/agents/enrichment";
import { itemToResponse } from "./items";

const router = Router();

// GET /rescue/today
router.get("/rescue/today", async (req, res) => {
  // Check if we have any categorized items at all
  const eligible = await db
    .select({ id: itemsTable.id })
    .from(itemsTable)
    .where(
      ne(itemsTable.status, "dismissed"),
    )
    .limit(1);

  if (eligible.length === 0) {
    res.json({ hasRescue: false });
    return;
  }

  // Run curator (idempotent — returns existing rescue if already ran today)
  let rescueId: number | null = null;
  try {
    rescueId = await runCuratorAgent();
  } catch {
    // Curator failed — return no rescue without crashing
    res.json({ hasRescue: false });
    return;
  }

  if (rescueId === null) {
    res.json({ hasRescue: false });
    return;
  }

  // Fetch the rescue log and item
  const rescues = await db
    .select()
    .from(rescueLogsTable)
    .where(eq(rescueLogsTable.id, rescueId))
    .limit(1);

  const rescue = rescues[0];
  if (!rescue) {
    res.json({ hasRescue: false });
    return;
  }

  const items = await db
    .select()
    .from(itemsTable)
    .where(eq(itemsTable.id, rescue.itemId))
    .limit(1);

  let item = items[0];

  // If the rescue item hasn't been enriched yet, do it inline now (fast — single item)
  if (item && !item.displayTitle) {
    await enrichItems([item.id]).catch(() => {});
    // Re-fetch to pick up newly written displayTitle
    const refreshed = await db
      .select()
      .from(itemsTable)
      .where(eq(itemsTable.id, item.id))
      .limit(1);
    if (refreshed[0]) item = refreshed[0];
  }

  res.json({
    hasRescue: true,
    rescue: rescueToResponse(rescue),
    item: item ? itemToResponse(item) : undefined,
  });
});

// GET /rescue/history
router.get("/rescue/history", async (req, res) => {
  const parsed = GetRescueHistoryQueryParams.safeParse(req.query);
  const limit = Number(parsed.success ? (parsed.data.limit ?? 20) : 20);

  const rows = await db
    .select({
      log: rescueLogsTable,
      displayTitle: itemsTable.displayTitle,
      rawText: itemsTable.rawText,
      url: itemsTable.url,
      displaySourceName: itemsTable.displaySourceName,
      displayImageUrl: itemsTable.displayImageUrl,
    })
    .from(rescueLogsTable)
    .leftJoin(itemsTable, eq(rescueLogsTable.itemId, itemsTable.id))
    .orderBy(desc(rescueLogsTable.createdAt))
    .limit(Math.min(limit, 100));

  res.json(rows.map(({ log, displayTitle, rawText, url, displaySourceName, displayImageUrl }) => ({
    ...rescueToResponse(log),
    itemTitle: displayTitle ?? rawText ?? null,
    itemUrl: url ?? null,
    itemDisplaySourceName: displaySourceName ?? null,
    itemDisplayImageUrl: displayImageUrl ?? null,
  })));
});

// GET /rescue/:rescueId/coach
router.get("/rescue/:rescueId/coach", async (req, res) => {
  const parsed = GetCoachHintParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid rescueId" });
    return;
  }

  const rescueId = Number(parsed.data.rescueId);

  // Check cache
  const existing = await db
    .select({ coachHint: rescueLogsTable.coachHint })
    .from(rescueLogsTable)
    .where(eq(rescueLogsTable.id, rescueId))
    .limit(1);

  if (!existing[0]) {
    res.status(404).json({ error: "Rescue not found" });
    return;
  }

  if (existing[0].coachHint) {
    res.json({ hint: existing[0].coachHint, cached: true });
    return;
  }

  try {
    const hint = await generateCoachHint(rescueId);
    res.json({ hint, cached: false });
  } catch (e) {
    res.status(500).json({ error: "Failed to generate coach hint" });
  }
});

// POST /rescue/on-demand
router.post("/rescue/on-demand", async (req, res) => {
  const { timeAvailable } = req.body ?? {};
  if (!["quick", "medium", "deep"].includes(timeAvailable)) {
    res.status(400).json({ error: "Invalid input. timeAvailable must be quick | medium | deep" });
    return;
  }

  let result: { rescueId: number | null; limitReached: boolean };
  try {
    result = await runOnDemandCuratorAgent(timeAvailable as EffortLevel);
  } catch {
    res.status(500).json({ error: "Curator failed" });
    return;
  }

  if (result.limitReached) {
    res.status(429).json({ error: "Daily on-demand limit reached (max 5 per day)" });
    return;
  }

  if (result.rescueId === null) {
    res.json({ hasRescue: false });
    return;
  }

  // Fetch the rescue log and item
  const rescues = await db
    .select()
    .from(rescueLogsTable)
    .where(eq(rescueLogsTable.id, result.rescueId))
    .limit(1);

  const rescue = rescues[0];
  if (!rescue) {
    res.json({ hasRescue: false });
    return;
  }

  const items = await db
    .select()
    .from(itemsTable)
    .where(eq(itemsTable.id, rescue.itemId))
    .limit(1);

  let item = items[0];

  // Enrich inline if needed
  if (item && !item.displayTitle) {
    await enrichItems([item.id]).catch(() => {});
    const refreshed = await db
      .select()
      .from(itemsTable)
      .where(eq(itemsTable.id, item.id))
      .limit(1);
    if (refreshed[0]) item = refreshed[0];
  }

  res.json({
    hasRescue: true,
    rescue: rescueToResponse(rescue),
    item: item ? itemToResponse(item) : undefined,
  });
});

function rescueToResponse(log: typeof rescueLogsTable.$inferSelect) {
  return {
    id: log.id,
    itemId: log.itemId,
    date: log.date,
    curatorReasoning: log.curatorReasoning,
    userFeedback: log.userFeedback,
    coachHint: log.coachHint,
    triggerType: log.triggerType,
    timeAvailable: log.timeAvailable,
    createdAt: log.createdAt.toISOString(),
  };
}

export default router;
