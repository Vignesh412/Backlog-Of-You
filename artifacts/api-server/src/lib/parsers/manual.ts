import type { ParsedItem } from "./bookmarks";

const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`\[\]]+/g;

export function parseManualText(text: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const seenUrls = new Set<string>();

  for (const line of lines) {
    const urls = line.match(URL_REGEX);
    if (urls) {
      for (const url of urls) {
        if (seenUrls.has(url)) continue;
        seenUrls.add(url);
        // Use the full line as rawText (more context), but just the URL if line is only the URL
        const rawText = line === url ? url : line;
        items.push({ rawText, url, dateSaved: null, source: "manual" });
      }
    } else if (line.length > 0) {
      // Plain text with no URL — keep as-is
      items.push({ rawText: line, url: null, dateSaved: null, source: "manual" });
    }
  }

  return items;
}
