/**
 * Google OAuth 2.0 + YouTube Data API v3 helpers.
 *
 * Requires environment variables:
 *   GOOGLE_CLIENT_ID
 *   GOOGLE_CLIENT_SECRET
 *   APP_BASE_URL  (optional — falls back to https://$REPLIT_DEV_DOMAIN)
 */

import { randomUUID } from "crypto";
import { db } from "@workspace/db";
import { oauthTokensTable, oauthStatesTable } from "@workspace/db";
import { eq, lt } from "drizzle-orm";
import type { OAuthToken } from "@workspace/db";

// ---------------------------------------------------------------------------
// Config helpers
// ---------------------------------------------------------------------------

function getBaseUrl(): string {
  if (process.env["APP_BASE_URL"]) return process.env["APP_BASE_URL"].replace(/\/$/, "");
  if (process.env["REPLIT_DEV_DOMAIN"]) return `https://${process.env["REPLIT_DEV_DOMAIN"]}`;
  throw new Error("APP_BASE_URL or REPLIT_DEV_DOMAIN must be set");
}

export function getCallbackUrl(): string {
  return `${getBaseUrl()}/api/imports/youtube-oauth/callback`;
}

/** The frontend's origin — used for CORS and post-auth redirects. */
export function getFrontendOrigin(): string {
  return getBaseUrl();
}

function requireClientId(): string {
  const id = process.env["GOOGLE_CLIENT_ID"];
  if (!id) throw new Error("GOOGLE_CLIENT_ID is not configured");
  return id;
}

function requireClientSecret(): string {
  const s = process.env["GOOGLE_CLIENT_SECRET"];
  if (!s) throw new Error("GOOGLE_CLIENT_SECRET is not configured");
  return s;
}

// ---------------------------------------------------------------------------
// DB-backed OAuth state store (durable across instances and restarts)
// ---------------------------------------------------------------------------

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Generate a cryptographically random state token, bind it to the initiating
 * session fingerprint, and persist it in the DB.
 *
 * @param sessionFingerprint HMAC of the owner-session cookie — stored with the
 *   state so the callback can verify the same browser session that started the
 *   flow is the one completing it.
 */
export async function createOAuthState(sessionFingerprint: string): Promise<string> {
  const state = randomUUID();
  const expiresAt = new Date(Date.now() + STATE_TTL_MS);

  // Prune expired states while we're here (best-effort)
  db.delete(oauthStatesTable)
    .where(lt(oauthStatesTable.expiresAt, new Date()))
    .catch(() => {});

  await db.insert(oauthStatesTable).values({ state, sessionHash: sessionFingerprint, expiresAt });
  return state;
}

/**
 * Validate and consume a state token.
 * Returns true only if the token exists in the DB, has not expired, and the
 * session fingerprint matches the one stored at state-creation time.
 * Deletes the token after validation (whether valid or not) to prevent replay.
 */
export async function validateAndConsumeState(
  state: string,
  sessionFingerprint: string,
): Promise<boolean> {
  const rows = await db
    .select()
    .from(oauthStatesTable)
    .where(eq(oauthStatesTable.state, state))
    .limit(1);

  const row = rows[0];
  if (!row) return false;

  // Always delete (consumed or expired — no replay)
  await db.delete(oauthStatesTable).where(eq(oauthStatesTable.state, state));

  if (row.expiresAt.getTime() <= Date.now()) return false;
  return row.sessionHash === sessionFingerprint;
}

// ---------------------------------------------------------------------------
// OAuth URL generation
// ---------------------------------------------------------------------------

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
].join(" ");

export async function buildAuthUrl(sessionFingerprint: string): Promise<string> {
  const state = await createOAuthState(sessionFingerprint);
  const params = new URLSearchParams({
    client_id: requireClientId(),
    redirect_uri: getCallbackUrl(),
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent", // always request refresh token
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

// ---------------------------------------------------------------------------
// Token exchange + storage
// ---------------------------------------------------------------------------

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  token_type: string;
}

async function exchangeCodeForTokens(code: string): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: requireClientId(),
      client_secret: requireClientSecret(),
      redirect_uri: getCallbackUrl(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Token exchange failed: ${res.status} ${body}`);
  }
  return res.json() as Promise<TokenResponse>;
}

async function refreshAccessToken(refreshToken: string): Promise<TokenResponse> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: requireClientId(),
      client_secret: requireClientSecret(),
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Token refresh failed: ${res.status} ${body}`);
  }
  return res.json() as Promise<TokenResponse>;
}

async function upsertTokens(tokens: TokenResponse, existingRefreshToken?: string): Promise<void> {
  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000);
  const refreshToken = tokens.refresh_token ?? existingRefreshToken ?? null;

  await db
    .insert(oauthTokensTable)
    .values({
      provider: "google",
      accessToken: tokens.access_token,
      refreshToken,
      expiresAt,
      scope: tokens.scope,
    })
    .onConflictDoUpdate({
      target: oauthTokensTable.provider,
      set: {
        accessToken: tokens.access_token,
        ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
        expiresAt,
        scope: tokens.scope,
        updatedAt: new Date(),
      },
    });
}

export async function storeTokensFromCode(code: string): Promise<void> {
  const tokens = await exchangeCodeForTokens(code);
  await upsertTokens(tokens);
}

// ---------------------------------------------------------------------------
// Token retrieval + auto-refresh
// ---------------------------------------------------------------------------

export async function getValidAccessToken(): Promise<string | null> {
  const rows = await db
    .select()
    .from(oauthTokensTable)
    .where(eq(oauthTokensTable.provider, "google"))
    .limit(1);

  const row: OAuthToken | undefined = rows[0];
  if (!row) return null;

  // If token is still valid (with 60s buffer), return it
  if (row.expiresAt && row.expiresAt.getTime() > Date.now() + 60_000) {
    return row.accessToken;
  }

  // Attempt refresh
  if (!row.refreshToken) return null;

  try {
    const refreshed = await refreshAccessToken(row.refreshToken);
    await upsertTokens(refreshed, row.refreshToken);
    return refreshed.access_token;
  } catch {
    return null;
  }
}

export async function isConnected(): Promise<boolean> {
  const token = await getValidAccessToken();
  return token !== null;
}

export async function disconnectGoogle(): Promise<void> {
  await db.delete(oauthTokensTable).where(eq(oauthTokensTable.provider, "google"));
}

// ---------------------------------------------------------------------------
// Watch Later fetch
// ---------------------------------------------------------------------------

export interface YouTubeVideoItem {
  videoId: string;
  title: string;
  thumbnailUrl: string | null;
  publishedAt: string | null;
}

interface PlaylistItemsResponse {
  nextPageToken?: string;
  items: Array<{
    snippet: {
      title: string;
      publishedAt: string;
      resourceId: { videoId: string };
      thumbnails?: {
        medium?: { url: string };
        high?: { url: string };
        default?: { url: string };
      };
    };
  }>;
}

export async function fetchWatchLater(accessToken: string): Promise<YouTubeVideoItem[]> {
  const all: YouTubeVideoItem[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      part: "snippet",
      playlistId: "WL",
      maxResults: "50",
    });
    if (pageToken) params.set("pageToken", pageToken);

    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
      },
    );

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`YouTube API error: ${res.status} ${body}`);
    }

    const data = (await res.json()) as PlaylistItemsResponse;

    for (const item of data.items ?? []) {
      const s = item.snippet;
      const thumbnail =
        s.thumbnails?.medium?.url ??
        s.thumbnails?.high?.url ??
        s.thumbnails?.default?.url ??
        null;

      all.push({
        videoId: s.resourceId.videoId,
        title: s.title,
        thumbnailUrl: thumbnail,
        publishedAt: s.publishedAt ?? null,
      });
    }

    pageToken = data.nextPageToken;
  } while (pageToken);

  return all;
}
