/**
 * Owner session routes.
 *
 * POST /auth/session
 *   Issues a signed HttpOnly owner-session cookie.
 *   Requires the caller to supply { pin } in the request body that matches
 *   the effective OWNER_PIN:
 *     - If OWNER_PIN is set in the environment, that value is used.
 *     - If OWNER_PIN is NOT set, a cryptographically random PIN is generated
 *       at process startup and printed to the server log so the operator can
 *       retrieve it. This guarantees the endpoint is always PIN-protected
 *       regardless of environment configuration.
 *   The cookie is signed with HMAC-SHA256 using SESSION_SECRET, so it cannot
 *   be forged without knowing the secret. Works stateless across replicas and
 *   restarts — no server-side session table required.
 *
 * GET /auth/session
 *   Returns { initialized: boolean, pinRequired: boolean }.
 */

import { Router } from "express";
import { randomBytes } from "crypto";
import { issueOwnerCookie, hasOwnerCookie } from "../lib/session";
import { logger } from "../lib/logger";

const router = Router();

// Effective owner PIN — always set. If the operator has not configured
// OWNER_PIN, we generate one and log it so they can copy it from the
// server output. This ensures the session endpoint is always gated.
const effectiveOwnerPin: string = (() => {
  const configured = process.env["OWNER_PIN"];
  if (configured) return configured;
  const generated = randomBytes(12).toString("hex"); // 24-char hex
  logger.warn(
    { pin: generated },
    "OWNER_PIN is not set. A random PIN has been generated for this session — " +
    "copy it from the logs and enter it on the import page to unlock YouTube import. " +
    "Set OWNER_PIN in your environment to use a persistent PIN.",
  );
  return generated;
})();

router.post("/auth/session", (req, res) => {
  const suppliedPin: unknown = req.body?.pin;
  if (typeof suppliedPin !== "string" || suppliedPin !== effectiveOwnerPin) {
    res.status(401).json({ error: "Invalid owner PIN." });
    return;
  }

  issueOwnerCookie(res);
  res.json({ ok: true });
});

router.get("/auth/session", (req, res) => {
  res.json({
    initialized: hasOwnerCookie(req),
    // Let the frontend know whether a PIN is expected so it can show a prompt.
    pinRequired: true,
    // Tell the frontend if OWNER_PIN is set (so it knows to check logs vs env).
    pinIsConfigured: !!process.env["OWNER_PIN"],
  });
});

export default router;
