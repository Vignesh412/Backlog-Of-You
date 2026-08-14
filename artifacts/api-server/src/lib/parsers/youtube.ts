import type { ParsedItem } from "./bookmarks";

const YOUTUBE_URL_REGEX = /https?:\/\/(?:www\.)?(?:youtube\.com\/watch\?[^\s]*v=[\w-]+|youtu\.be\/[\w-]+)[^\s]*/g;

export function parseYoutubeContent(content: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  const seenUrls = new Set<string>();

  // Try CSV parsing first (Watch Later export format)
  if (content.includes(",") && content.includes("Video ID")) {
    const lines = content.split(/\n/).slice(1); // skip header
    for (const line of lines) {
      const parts = line.split(",");
      const videoId = parts[0]?.trim().replace(/^"|"$/g, "");
      if (videoId && videoId.length > 5) {
        const url = `https://www.youtube.com/watch?v=${videoId}`;
        if (!seenUrls.has(url)) {
          seenUrls.add(url);
          items.push({ rawText: url, url, dateSaved: null, source: "youtube" });
        }
      }
    }
    if (items.length > 0) return items;
  }

  // Otherwise extract all YouTube URLs from the pasted content
  const matches = content.match(YOUTUBE_URL_REGEX) || [];
  for (const url of matches) {
    const cleanUrl = url.replace(/[.,;)]+$/, ""); // strip trailing punctuation
    if (!seenUrls.has(cleanUrl)) {
      seenUrls.add(cleanUrl);
      items.push({ rawText: cleanUrl, url: cleanUrl, dateSaved: null, source: "youtube" });
    }
  }

  return items;
}
