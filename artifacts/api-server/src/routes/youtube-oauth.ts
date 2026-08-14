import { Router } from "express";
import { db } from "@workspace/db";
import { itemsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  buildAuthUrl,
  validateAndConsumeState,
  storeTokensFromCode,
  getValidAccessToken,
  isConnected,
  disconnectGoogle,
  fetchWatchLater,
  getCallbackUrl,
} from "../lib/youtube-oauth";
import { requireOwnerSession, getSessionFingerprint } from "../lib/session";
import { categorizeItems } from "../lib/agents/categorization";
import { enrichItems } from "../lib/agents/enrichment";
import type { ParsedItem } from "../lib/parsers/bookmarks";

const router = Router();

// Helper re-used from imports route
async function insertItems(
  parsed: ParsedItem[],
): Promise<{ inserted: number; skipped: number; ids: number[] }> {
  let inserted = 0;
  let skipped = 0;
  const ids: number[] = [];

  for (const item of parsed) {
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
        displayTitle: item.displayTitle ?? null,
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

// GET /imports/youtube-oauth/start
// Returns the Google OAuth authorization URL for the frontend to redirect to.
// requireOwnerSession: only a browser with a valid owner session can start OAuth.
router.get("/imports/youtube-oauth/start", requireOwnerSession, async (req, res) => {
  try {
    // Bind the OAuth state to this session so only the same browser can complete it.
    const fingerprint = getSessionFingerprint(req)!;
    const url = await buildAuthUrl(fingerprint);
    res.json({ url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "OAuth configuration error";
    res.status(500).json({ error: msg });
  }
});

// GET /imports/youtube-oauth/callback
// Google redirects here after user authorizes. The browser carries the owner-
// session cookie from the start request, so we can verify session continuity.
// Exchanges code for tokens, then redirects the browser back to the import page.
router.get("/imports/youtube-oauth/callback", async (req, res) => {
  const { code, state, error } = req.query as Record<string, string>;

  if (error) {
    res.redirect(`/import?tab=youtube&oauth_error=${encodeURIComponent(error)}`);
    return;
  }

  // Verify the session cookie is present and valid — the browser that started
  // the OAuth flow must be the same one completing it.
  const fingerprint = getSessionFingerprint(req);
  if (!fingerprint) {
    res.redirect(`/import?tab=youtube&oauth_error=session_expired`);
    return;
  }

  // Validate and consume the state token, also checking it was bound to this session.
  if (!state || !(await validateAndConsumeState(state, fingerprint))) {
    res.redirect(`/import?tab=youtube&oauth_error=invalid_state`);
    return;
  }

  if (!code) {
    res.redirect(`/import?tab=youtube&oauth_error=missing_code`);
    return;
  }

  try {
    await storeTokensFromCode(code);
    res.redirect(`/import?tab=youtube&connected=1`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "token_exchange_failed";
    res.redirect(`/import?tab=youtube&oauth_error=${encodeURIComponent(msg)}`);
  }
});

// GET /imports/youtube-oauth/status
// Returns whether a valid Google token is stored. Open — used by the frontend to decide what to show.
router.get("/imports/youtube-oauth/status", async (req, res) => {
  try {
    const connected = await isConnected();
    const callbackUrl = (() => {
      try { return getCallbackUrl(); } catch { return null; }
    })();
    const configured = !!(process.env["GOOGLE_CLIENT_ID"] && process.env["GOOGLE_CLIENT_SECRET"]);
    res.json({ connected, configured, callbackUrl });
  } catch {
    res.json({ connected: false, configured: false, callbackUrl: null });
  }
});

// DELETE /imports/youtube-oauth
// Removes stored tokens (disconnect). requireOwnerSession: owner boundary.
router.delete("/imports/youtube-oauth", requireOwnerSession, async (req, res) => {
  await disconnectGoogle();
  res.json({ message: "Disconnected from Google." });
});

// POST /imports/youtube-watch-later
// Fetches the authenticated user's Watch Later playlist and imports it.
// requireOwnerSession: owner boundary.
router.post("/imports/youtube-watch-later", requireOwnerSession, async (req, res) => {
  const accessToken = await getValidAccessToken();
  if (!accessToken) {
    res.status(401).json({ error: "Not connected to YouTube. Please connect your Google account first." });
    return;
  }

  let videos;
  try {
    videos = await fetchWatchLater(accessToken);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "YouTube fetch failed";
    res.status(502).json({ error: msg });
    return;
  }

  if (videos.length === 0) {
    res.json({ imported: 0, skipped: 0, message: "Your Watch Later list is empty.", jobStarted: false });
    return;
  }

  const parsed: ParsedItem[] = videos.map((v) => ({
    rawText: `https://www.youtube.com/watch?v=${v.videoId}`,
    url: `https://www.youtube.com/watch?v=${v.videoId}`,
    source: "youtube" as const,
    dateSaved: v.publishedAt ?? null,
    displayTitle: v.title !== "Private video" && v.title !== "Deleted video" ? v.title : undefined,
    displayImageUrl: v.thumbnailUrl,
    displaySourceName: "YouTube",
  }));

  const { inserted, skipped, ids } = await insertItems(parsed);

  // Kick off background processing
  if (ids.length > 0) {
    categorizeItems(ids).catch(() => {});
    enrichItems(ids).catch(() => {});
  }

  res.json({
    imported: inserted,
    skipped,
    message: `Imported ${inserted} video${inserted !== 1 ? "s" : ""} from Watch Later${skipped > 0 ? `, skipped ${skipped} already in your backlog` : ""}. Processing in the background.`,
    jobStarted: ids.length > 0,
  });
});

export default router;
