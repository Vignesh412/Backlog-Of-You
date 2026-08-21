import { boolean, index, integer, jsonb, pgTable, real, serial, text, timestamp } from "drizzle-orm/pg-core"

export const researchSettingsTable = pgTable("research_settings", {
  id: serial("id").primaryKey(),
  focus: text("focus").notNull().default(""),
  question: text("question").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const researchPapersTable = pgTable("research_papers", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  authors: jsonb("authors").$type<string[]>().notNull().default([]),
  year: integer("year"),
  sourceUrl: text("source_url"),
  dateSaved: timestamp("date_saved", { withTimezone: true }).notNull().defaultNow(),
  reasonSaved: text("reason_saved").notNull().default(""),
  readingStatus: text("reading_status").notNull().default("waiting"),
  processingStatus: text("processing_status").notNull().default("queued"),
  processingError: text("processing_error"),
  estimatedReadingMinutes: integer("estimated_reading_minutes"),
  themes: jsonb("themes").$type<string[]>().notNull().default([]),
  recommendedSections: jsonb("recommended_sections").$type<string[]>().notNull().default([]),
  priority: text("priority"),
  recommendationReason: text("recommendation_reason"),
  uniqueValue: jsonb("unique_value").$type<string[]>().notNull().default([]),
  missingInformation: jsonb("missing_information").$type<string[]>().notNull().default([]),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, table => [index("research_papers_priority_idx").on(table.priority), index("research_papers_status_idx").on(table.processingStatus)])

export const researchChunksTable = pgTable("research_chunks", {
  id: serial("id").primaryKey(),
  paperId: integer("paper_id").notNull().references(() => researchPapersTable.id, { onDelete: "cascade" }),
  chunkKey: text("chunk_key").notNull(),
  page: integer("page"),
  section: text("section").notNull(),
  ordinal: integer("ordinal").notNull(),
  text: text("text").notNull(),
  embedding: jsonb("embedding").$type<number[]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("research_chunks_paper_idx").on(table.paperId), index("research_chunks_section_idx").on(table.section)])

export const researchClaimsTable = pgTable("research_claims", {
  id: serial("id").primaryKey(),
  paperId: integer("paper_id").notNull().references(() => researchPapersTable.id, { onDelete: "cascade" }),
  claim: text("claim").notNull(),
  claimType: text("claim_type").notNull(),
  conditions: jsonb("conditions").$type<string[]>().notNull().default([]),
  evidenceChunkIds: jsonb("evidence_chunk_ids").$type<number[]>().notNull().default([]),
  verificationStatus: text("verification_status").notNull(),
  verificationConfidence: real("verification_confidence").notNull(),
  verificationReason: text("verification_reason").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("research_claims_paper_idx").on(table.paperId), index("research_claims_verification_idx").on(table.verificationStatus)])

export const researchComparisonsTable = pgTable("research_comparisons", {
  id: serial("id").primaryKey(),
  leftPaperId: integer("left_paper_id").notNull().references(() => researchPapersTable.id, { onDelete: "cascade" }),
  rightPaperId: integer("right_paper_id").notNull().references(() => researchPapersTable.id, { onDelete: "cascade" }),
  relationship: text("relationship").notNull(),
  explanation: text("explanation").notNull(),
  comparableConditions: jsonb("comparable_conditions").$type<string[]>().notNull().default([]),
  evidenceChunkIds: jsonb("evidence_chunk_ids").$type<number[]>().notNull().default([]),
  confidence: real("confidence").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const researchActivitiesTable = pgTable("research_activities", {
  id: serial("id").primaryKey(),
  activityType: text("activity_type").notNull(),
  paperId: integer("paper_id").references(() => researchPapersTable.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  detail: text("detail").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})
