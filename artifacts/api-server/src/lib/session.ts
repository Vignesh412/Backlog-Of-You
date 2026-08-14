/**
 * Stateless signed-cookie owner session.
 *
 * Instead of server-side session storage (which requires a shared store to
 * work across replicas and restarts), we issue a signed cookie whose
 * authenticity is verified via HMAC-SHA256 with SESSION_SECRET.
 *
 * Cookie value: `<uuid>.<hmac-hex>`
 *
 * - Works across any number of API replicas and server restarts.
 * - No DB table or external store required.
 * - Cookie is HttpOnly + SameSite=Lax + Secure in production.
 *
 * Owner gate: POST /auth/session
 *   If OWNER_PIN is set, the caller must supply a matching { pin } in the
 *   request body. Otherwise the endpoint is open (appropriate for a
 *   Replit-hosted personal tool where Replit controls access).
 */

import { createHmac, timingSafeEqual, randomUUID } from "crypto";
import type { Request, Response, NextFunction } from "express";
import cookieParser from "cookie-parser";

export { cookieParser };

const COOKIE_NAME = "owner_session";
const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getSecret(): string {
  const s = process.env["SESSION_SECRET"];
  if (!s) throw new Error("SESSION_SECRET must be set");
  return s;
}

function sign(token: string): string {
  return createHmac("sha256", getSecret()).update(token).digest("hex");
}

function verify(raw: string): boolean {
  const dot = raw.lastIndexOf(".");
  if (dot === -1) return false;
  const token = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!token || !sig) return false;
  try {
    const expected = sign(token);
    // Constant-time comparison to prevent timing attacks
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Issue a new signed owner-session cookie. */
export function issueOwnerCookie(res: Response): void {
  const token = randomUUID();
  const value = `${token}.${sign(token)}`;
  res.cookie(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env["NODE_ENV"] === "production",
    maxAge: COOKIE_MAX_AGE_MS,
    path: "/",
  });
}

/** Check whether the current request carries a valid owner-session cookie. */
export function hasOwnerCookie(req: Request): boolean {
  const raw: unknown = req.cookies?.[COOKIE_NAME];
  if (typeof raw !== "string" || !raw) return false;
  return verify(raw);
}

/**
 * Return a SHA-256 fingerprint of the owner-session cookie suitable for
 * storing alongside an OAuth state token in the DB. On callback we re-derive
 * the fingerprint from the cookie and compare, so only the same browser
 * session can complete the OAuth exchange.
 *
 * Returns null if no valid session cookie is present.
 */
export function getSessionFingerprint(req: Request): string | null {
  const raw: unknown = req.cookies?.[COOKIE_NAME];
  if (typeof raw !== "string" || !raw || !verify(raw)) return null;
  return createHmac("sha256", getSecret()).update(raw).digest("hex");
}

/**
 * Express middleware: requires a valid owner-session cookie.
 * Returns 401 for API endpoints if the cookie is missing or invalid.
 */
export function requireOwnerSession(req: Request, res: Response, next: NextFunction): void {
  if (hasOwnerCookie(req)) {
    next();
    return;
  }
  res.status(401).json({
    error: "Not authorized. Open the app in your browser to establish a session first.",
  });
}
