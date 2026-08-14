import { db } from "@workspace/db";
import { itemsTable } from "@workspace/db";
import { eq, isNull, isNotNull, and, inArray } from "drizzle-orm";
import pLimit from "p-limit";

// Strip common tracking params and return a cleaner URL string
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

// Extract readable domain name for displaySourceName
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

async function enrichYoutube(url: string): Promise<EnrichedMeta | null> {
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
    const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: string;
      thumbnail_url?: string;
      author_name?: string;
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

async function enrichWebPage(url: string, source: string): Promise<EnrichedMeta | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(10000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; BacklogBot/1.0; +https://backlog-of-you.replit.app)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });

    if (!res.ok) return null;

    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("html")) return null;

    // Read at most 64KB to avoid huge pages hanging
    const reader = res.body?.getReader();
    if (!reader) return null;
    let html = "";
    let bytes = 0;
    while (bytes < 65536) {
      const { done, value } = await reader.read();
      if (done) break;
      html += new TextDecoder().decode(value);
      bytes += value.byteLength;
    }
    reader.cancel().catch(() => {});

    // OG title (two attribute orderings)
    const ogTitle =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];

    // OG image
    const ogImage =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1];

    // <title> fallback
    const pageTitle = html.match(/<title[^>]*>([^<]{1,300})<\/title>/i)?.[1]?.trim();

    const title = (ogTitle ?? pageTitle ?? cleanUrl(url)).slice(0, 255);

    return {
      displayTitle: title,
      displayImageUrl: ogImage ?? null,
      displaySourceName: domainOf(url),
    };
  } catch {
    return null;
  }
}

/** Enrich display metadata for items that have a URL but no displayTitle yet. */
export async function enrichItems(itemIds: number[]): Promise<void> {
  if (itemIds.length === 0) return;

  const items = await db
    .select({
      id: itemsTable.id,
      url: itemsTable.url,
      source: itemsTable.source,
    })
    .from(itemsTable)
    .where(
      and(
        inArray(itemsTable.id, itemIds),
        isNull(itemsTable.displayTitle),
        isNotNull(itemsTable.url),
      ),
    );

  if (items.length === 0) return;

  const limit = pLimit(5); // 5 concurrent page fetches

  await Promise.all(
    items.map((item) =>
      limit(async () => {
        if (!item.url) return;

        const isYoutube = /youtube\.com|youtu\.be/.test(item.url);
        let meta: EnrichedMeta | null = null;

        if (isYoutube) {
          meta = await enrichYoutube(item.url);
        } else {
          meta = await enrichWebPage(item.url, item.source);
        }

        // Always write something — fall back to cleaned URL so displayTitle is never left null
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

/** Re-enrich all items that have a URL but still no displayTitle (e.g. after a crash). */
export async function recoverEnrichment(): Promise<void> {
  const rows = await db
    .select({ id: itemsTable.id })
    .from(itemsTable)
    .where(and(isNull(itemsTable.displayTitle), isNotNull(itemsTable.url)));

  if (rows.length === 0) return;
  await enrichItems(rows.map((r) => r.id));
}
