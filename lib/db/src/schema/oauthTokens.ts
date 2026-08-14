import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";

/**
 * Stores OAuth tokens for third-party providers (e.g. Google/YouTube).
 * Single-user app: one row per provider, upserted on each auth.
 */
export const oauthTokensTable = pgTable("oauth_tokens", {
  id: serial("id").primaryKey(),
  provider: text("provider").notNull().unique(), // "google"
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  scope: text("scope"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type OAuthToken = typeof oauthTokensTable.$inferSelect;
