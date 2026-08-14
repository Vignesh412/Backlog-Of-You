import {
  pgTable,
  text,
  serial,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const itemsTable = pgTable("items", {
  id: serial("id").primaryKey(),
  rawText: text("raw_text").notNull(),
  url: text("url"),
  source: text("source").notNull(), // bookmarks | youtube | github | manual
  dateSaved: text("date_saved"),
  intentType: text("intent_type"), // learn | build | buy | visit | watch | other
  effortLevel: text("effort_level"), // quick | medium | deep
  whySavedSummary: text("why_saved_summary"),
  displayTitle: text("display_title"),
  displayImageUrl: text("display_image_url"),
  displaySourceName: text("display_source_name"),
  status: text("status").notNull().default("unrescued"), // unrescued | rescued | done | dismissed | snoozed
  lastRescuedAt: timestamp("last_rescued_at", { withTimezone: true }),
  snoozeUntil: timestamp("snooze_until", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertItemSchema = createInsertSchema(itemsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertItem = z.infer<typeof insertItemSchema>;
export type Item = typeof itemsTable.$inferSelect;
