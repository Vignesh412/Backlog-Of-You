import {
  pgTable,
  text,
  serial,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { itemsTable } from "./items";

export const rescueLogsTable = pgTable("rescue_logs", {
  id: serial("id").primaryKey(),
  itemId: integer("item_id")
    .notNull()
    .references(() => itemsTable.id, { onDelete: "cascade" }),
  date: text("date").notNull(), // YYYY-MM-DD — the day this rescue was created
  curatorReasoning: text("curator_reasoning"),
  userFeedback: text("user_feedback"), // done | dismissed | snoozed
  coachHint: text("coach_hint"),
  triggerType: text("trigger_type").notNull().default("daily"), // daily | on_demand
  timeAvailable: text("time_available"), // quick | medium | deep (only for on_demand)
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertRescueLogSchema = createInsertSchema(rescueLogsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertRescueLog = z.infer<typeof insertRescueLogSchema>;
export type RescueLog = typeof rescueLogsTable.$inferSelect;
