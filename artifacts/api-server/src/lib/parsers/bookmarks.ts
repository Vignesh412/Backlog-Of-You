// Parse Netscape HTML Bookmarks format (exported from Chrome, Firefox, Safari)
export interface ParsedItem {
  rawText: string;
  url: string | null;
  dateSaved: string | null;
  source: "bookmarks" | "youtube" | "github" | "manual";
  // Optional: pre-populated display metadata (e.g. from GitHub API at parse time)
  displayTitle?: string;
  displayImageUrl?: string | null;
  displaySourceName?: string;
}

export function parseBookmarksHtml(html: string): ParsedItem[] {
  const items: ParsedItem[] = [];

  // Match <A HREF="..." ADD_DATE="...">title</A> tags
  const linkRegex = /<A\s+(?:[^>]*?\s+)?HREF="([^"]*)"(?:[^>]*?\s+ADD_DATE="(\d+)")?[^>]*>(.*?)<\/A>/gi;

  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) !== null) {
    const url = match[1]?.trim() || null;
    const addDateUnix = match[2] ? parseInt(match[2], 10) : null;
    const title = match[3]?.replace(/<[^>]+>/g, "").trim() || "";

    // Skip javascript: and data: URLs and empty entries
    if (!url || url.startsWith("javascript:") || url.startsWith("data:")) {
      continue;
    }

    let dateSaved: string | null = null;
    if (addDateUnix && !isNaN(addDateUnix)) {
      dateSaved = new Date(addDateUnix * 1000).toISOString();
    }

    const rawText = title || url;
    items.push({ rawText, url, dateSaved, source: "bookmarks" });
  }

  return items;
}
