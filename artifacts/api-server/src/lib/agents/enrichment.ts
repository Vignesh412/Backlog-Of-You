import { db } from "@workspace/db";
import { itemsTable } from "@workspace/db";
import { eq, isNull, isNotNull, and, inArray } from "drizzle-orm";
import pLimit from "p-limit";
import { promises as dns } from "dns";
import * as http from "http";
import * as https from "https";

// ---------------------------------------------------------------------------
// SSRF protection
// ---------------------------------------------------------------------------

/**
 * Returns true if the IP (IPv4 or IPv6, stripped of any brackets) falls in a
 * private, loopback, link-local, multicast, or otherwise reserved range.
 */
function isPrivateIp(raw: string): boolean {
  // Strip brackets from IPv6 literals (e.g. "[::1]" → "::1")
  const ip = raw.startsWith("[") && raw.endsWith("]") ? raw.slice(1, -1) : raw;

  // IPv4-mapped IPv6: ::ffff:x.x.x.x  (also written ::ffff:0:x.x.x.x)
  const v4mapped = ip.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i)
    ?? ip.match(/^0{0,4}:0{0,4}:0{0,4}:0{0,4}:0{0,4}:ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/i);
  if (v4mapped) return isPrivateIp(v4mapped[1]!);

  // Pure IPv4
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 0)                               return true; // 0.0.0.0/8
    if (a === 10)                              return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127)      return true; // 100.64.0.0/10 CGNAT
    if (a === 127)                             return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254)                return true; // 169.254.0.0/16 link-local
    if (a === 172 && b >= 16 && b <= 31)       return true; // 172.16.0.0/12
    if (a === 192 && b === 168)                return true; // 192.168.0.0/16
    if (a >= 224)                              return true; // multicast + reserved
    return false;
  }

  // IPv6 — compare lower-case
  const ip6 = ip.toLowerCase();
  if (ip6 === "::1")                           return true; // loopback
  if (ip6 === "::" || ip6 === "0:0:0:0:0:0:0:0") return true; // unspecified
  // Link-local fe80::/10 covers fe80 through febf
  if (/^fe[89ab]/i.test(ip6))                  return true;
  // ULA fc00::/7 covers fc and fd
  if (/^f[cd]/i.test(ip6))                     return true;
  // Multicast ff00::/8
  if (ip6.startsWith("ff"))                    return true;

  return false;
}

/**
 * Low-level SSRF-safe GET.
 * - Resolves hostname to IPs, rejects any private/reserved address.
 * - Connects directly to the first validated IP (pins address, prevents DNS rebinding).
 * - Follows up to `maxRedirects` hops, re-validating each target.
 * - Returns the raw HTML string (≤64 KB) plus the final URL, or null on any error.
 */
async function ssrfSafeGetHtml(
  rawUrl: string,
  maxRedirects = 5,
): Promise<{ html: string; finalUrl: string } | null> {
  // Parse and allow only http/https
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;

  // Strip brackets from IPv6 hostname (URL API returns bare IPv6 without brackets)
  const hostname = parsed.hostname;

  // Reject bare IP literals that are private before hitting DNS
  if (isPrivateIp(hostname)) return null;

  // Resolve all addresses for this hostname
  let addrs: { address: string; family: number }[];
  try {
    addrs = await dns.lookup(hostname, { all: true });
  } catch {
    return null;
  }
  if (addrs.length === 0) return null;

  // Reject if ANY resolved address is private (prevents split-horizon tricks)
  for (const { address } of addrs) {
    if (isPrivateIp(address)) return null;
  }

  // Pick the first validated IP; connect to it directly to pin the address (prevents rebinding)
  const { address: resolvedIp, family } = addrs[0]!;
  const port = parsed.port
    ? parseInt(parsed.port, 10)
    : parsed.protocol === "https:" ? 443 : 80;
  const path = parsed.pathname + parsed.search;
  const isHttps = parsed.protocol === "https:";

  return new Promise<{ html: string; finalUrl: string } | null>((resolve) => {
    const options: https.RequestOptions = {
      host: resolvedIp,                // connect to validated IP — no further DNS lookup
      port,
      path,
      method: "GET",
      headers: {
        Host: parsed.host,             // correct HTTP Host header
        "User-Agent":
          "Mozilla/5.0 (compatible; BacklogBot/1.0; +https://backlog-of-you.replit.app)",
        Accept: "text/html,application/xhtml+xml",
      },
      timeout: 10000,
      // HTTPS-specific: set SNI to original hostname so certs validate correctly
      ...(isHttps ? { servername: hostname, rejectUnauthorized: true } : {}),
    };

    const req = (isHttps ? https : http).request(options, (res) => {
      // Handle redirects by recursing with SSRF validation of the new target
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && maxRedirects > 0) {
        const location = res.headers.location;
        res.resume(); // drain so socket is released
        if (!location) { resolve(null); return; }
        const redirectUrl = (() => { try { return new URL(location, rawUrl).toString(); } catch { return null; } })();
        if (!redirectUrl) { resolve(null); return; }
        ssrfSafeGetHtml(redirectUrl, maxRedirects - 1).then(resolve);
        return;
      }

      if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        resolve(null);
        return;
      }

      const ct = res.headers["content-type"] ?? "";
      if (!ct.includes("html")) {
        res.resume();
        resolve(null);
        return;
      }

      let html = "";
      let bytes = 0;
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        if (bytes < 65536) {
          html += chunk;
          bytes += Buffer.byteLength(chunk);
        } else {
          req.destroy(); // stop reading
        }
      });
      res.on("end", () => resolve({ html, finalUrl: rawUrl }));
      res.on("error", () => resolve(null));
    });

    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
    req.end();
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function cleanUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const TRACKING = ["si", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "ref", "igshid"];
    for (const p of TRACKING) u.searchParams.delete(p);
    return u.toString();
  } catch {
    return rawUrl;
  }
}

function domainOf(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "");
  } catch {
    return rawUrl;
  }
}

interface EnrichedMeta {
  displayTitle: string;
  displayImageUrl: string | null;
  displaySourceName: string;
}

// ---------------------------------------------------------------------------
// Per-source enrichers
// ---------------------------------------------------------------------------

async function enrichYoutube(url: string): Promise<EnrichedMeta | null> {
  try {
    // oEmbed endpoint is a fixed YouTube domain — safe to fetch directly
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: string;
      thumbnail_url?: string;
    };
    return {
      displayTitle: (data.title ?? cleanUrl(url)).slice(0, 255),
      displayImageUrl: data.thumbnail_url ?? null,
      displaySourceName: "YouTube",
    };
  } catch {
    return null;
  }
}

async function enrichWebPage(url: string): Promise<EnrichedMeta | null> {
  const result = await ssrfSafeGetHtml(url);
  if (!result) return null;
  const { html } = result;

  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];

  const ogImage =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];

  const pageTitle = html.match(/<title[^>]*>([^<]{1,300})<\/title>/i)?.[1]?.trim();
  const title = (ogTitle ?? pageTitle ?? cleanUrl(url)).slice(0, 255);

  return {
    displayTitle: title,
    displayImageUrl: ogImage ?? null,
    displaySourceName: domainOf(url),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function enrichItems(itemIds: number[]): Promise<void> {
  if (itemIds.length === 0) return;

  const items = await db
    .select({ id: itemsTable.id, url: itemsTable.url, source: itemsTable.source })
    .from(itemsTable)
    .where(
      and(
        inArray(itemsTable.id, itemIds),
        isNull(itemsTable.displayTitle),
        isNotNull(itemsTable.url),
      ),
    );

  if (items.length === 0) return;

  const limit = pLimit(5);

  await Promise.all(
    items.map((item) =>
      limit(async () => {
        if (!item.url) return;

        const isYoutube = /youtube\.com|youtu\.be/.test(item.url);
        const meta = isYoutube
          ? await enrichYoutube(item.url)
          : await enrichWebPage(item.url);

        await db
          .update(itemsTable)
          .set({
            displayTitle: (meta?.displayTitle ?? cleanUrl(item.url)).slice(0, 255),
            displayImageUrl: meta?.displayImageUrl ?? null,
            displaySourceName: meta?.displaySourceName ?? domainOf(item.url),
          })
          .where(eq(itemsTable.id, item.id));
      }),
    ),
  );
}

export async function recoverEnrichment(): Promise<void> {
  const rows = await db
    .select({ id: itemsTable.id })
    .from(itemsTable)
    .where(and(isNull(itemsTable.displayTitle), isNotNull(itemsTable.url)));

  if (rows.length === 0) return;
  await enrichItems(rows.map((r) => r.id));
}
