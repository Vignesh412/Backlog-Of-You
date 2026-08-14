import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";

/**
 * Short-lived OAuth state tokens. Stored in the DB so they survive
 * server restarts and work across multiple API replicas.
 *
 * sessionHash: HMAC-SHA256 of the owner-session cookie that initiated the
 * flow. Verified on callback so only the same browser session can complete
 * the OAuth exchange.
 */
export const oauthStatesTable = pgTable("oauth_states", {
  id: serial("id").primaryKey(),
  state: text("state").notNull().unique(),
  sessionHash: text("session_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type OAuthState = typeof oauthStatesTable.$inferSelect;
