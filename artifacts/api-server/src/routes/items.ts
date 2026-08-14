import { Router } from "express";
import { db } from "@workspace/db";
import { itemsTable, rescueLogsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  ListItemsQueryParams,
  GetItemParams,
  DeleteItemParams,
  SubmitFeedbackParams,
  SubmitFeedbackBody,
} from "@workspace/api-zod";

const router = Router();

// GET /items
router.get("/items", async (req, res) => {
  const parsed = ListItemsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query params" });
    return;
  }

  const { intentType, status, limit, offset } = parsed.data;

  const conditions = [];
  if (intentType) conditions.push(eq(itemsTable.intentType, intentType));
  if (status) conditions.push(eq(itemsTable.status, status));

  const query = db
    .select()
    .from(itemsTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(itemsTable.createdAt)
    .limit(limit ?? 200)
    .offset(offset ?? 0);

  const items = await query;
  res.json(items.map(itemToResponse));
});

// DELETE /items  — clear entire backlog
router.delete("/items", async (_req, res) => {
  const deleted = await db.delete(itemsTable).returning({ id: itemsTable.id });
  res.json({ deleted: deleted.length });
});

// GET /items/:id
router.get("/items/:id", async (req, res) => {
  const parsed = GetItemParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const items = await db
    .select()
    .from(itemsTable)
    .where(eq(itemsTable.id, Number(parsed.data.id)))
    .limit(1);

  if (!items[0]) {
    res.status(404).json({ error: "Item not found" });
    return;
  }

  res.json(itemToResponse(items[0]));
});

// DELETE /items/:id
router.delete("/items/:id", async (req, res) => {
  const parsed = DeleteItemParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  await db.delete(itemsTable).where(eq(itemsTable.id, Number(parsed.data.id)));
  res.status(204).send();
});

// POST /items/:id/feedback
router.post("/items/:id/feedback", async (req, res) => {
  const paramsParsed = SubmitFeedbackParams.safeParse(req.params);
  const bodyParsed = SubmitFeedbackBody.safeParse(req.body);

  if (!paramsParsed.success || !bodyParsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  const id = Number(paramsParsed.data.id);
  const { feedback } = bodyParsed.data;

  let status: string;
  let snoozeUntil: Date | undefined;

  if (feedback === "done") {
    status = "done";
  } else if (feedback === "dismissed") {
    status = "dismissed";
  } else {
    // snoozed — snooze for 2 weeks
    status = "snoozed";
    snoozeUntil = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  }

  const updated = await db
    .update(itemsTable)
    .set({ status, ...(snoozeUntil ? { snoozeUntil } : {}) })
    .where(eq(itemsTable.id, id))
    .returning();

  if (!updated[0]) {
    res.status(404).json({ error: "Item not found" });
    return;
  }

  // Update the rescue log's feedback too
  await db
    .update(rescueLogsTable)
    .set({ userFeedback: feedback })
    .where(eq(rescueLogsTable.itemId, id));

  res.json(itemToResponse(updated[0]));
});

function itemToResponse(item: typeof itemsTable.$inferSelect) {
  return {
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
  };
}

export { itemToResponse };
export default router;
