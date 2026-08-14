import type { ParsedItem } from "./bookmarks";

interface GithubRepo {
  full_name: string;
  html_url: string;
  description: string | null;
  starredAt?: string;
  owner?: { avatar_url?: string };
}

/** Parse a pasted line into an owner/repo slug. Accepts:
 *  - "owner/repo"
 *  - "https://github.com/owner/repo" (any depth — takes first two path segments)
 */
function parseRepoSlug(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  // Full GitHub URL
  try {
    const u = new URL(trimmed);
    if (u.hostname === "github.com") {
      const parts = u.pathname.replace(/^\//, "").split("/");
      if (parts.length >= 2 && parts[0] && parts[1]) {
        return `${parts[0]}/${parts[1]}`;
      }
    }
  } catch {
    // Not a URL — try owner/repo format
  }

  // owner/repo slug
  const slugMatch = trimmed.match(/^([A-Za-z0-9_.\-]+)\/([A-Za-z0-9_.\-]+)$/);
  if (slugMatch) return `${slugMatch[1]}/${slugMatch[2]}`;

  return null;
}

/** Fetch a single GitHub repo by owner/repo slug. */
async function fetchSingleRepo(slug: string): Promise<ParsedItem | null> {
  const url = `https://api.github.com/repos/${slug}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "backlog-of-you/1.0",
    },
  });
  if (!res.ok) return null;

  const repo = (await res.json()) as GithubRepo & { owner?: { avatar_url?: string } };
  const rawText = repo.description
    ? `${repo.full_name}: ${repo.description}`
    : repo.full_name;

  return {
    rawText,
    url: repo.html_url,
    dateSaved: null,
    source: "github",
    displayTitle: repo.full_name,
    displayImageUrl: repo.owner?.avatar_url ?? null,
    displaySourceName: "GitHub",
  };
}

/** Import specific GitHub repos from a list of owner/repo slugs or URLs.
 *  Silently skips any line that can't be resolved. Capped at 50 repos. */
export async function fetchSpecificGithubRepos(lines: string[]): Promise<{ items: ParsedItem[]; failed: number }> {
  const slugs = lines
    .map(parseRepoSlug)
    .filter((s): s is string => s !== null)
    .slice(0, 50); // hard cap

  let failed = 0;
  const items: ParsedItem[] = [];

  await Promise.all(
    slugs.map(async (slug) => {
      try {
        const item = await fetchSingleRepo(slug);
        if (item) items.push(item);
        else failed++;
      } catch {
        failed++;
      }
    }),
  );

  return { items, failed };
}

export async function fetchGithubStars(username: string): Promise<ParsedItem[]> {
  const items: ParsedItem[] = [];
  let page = 1;
  const perPage = 100;
  const maxPages = 10; // Cap at 1000 starred repos

  while (page <= maxPages) {
    const url = `https://api.github.com/users/${encodeURIComponent(username)}/starred?per_page=${perPage}&page=${page}`;
    const response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github.star+json", // Includes starred_at timestamp
        "User-Agent": "backlog-of-you/1.0",
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error(`GitHub user '${username}' not found`);
      }
      throw new Error(`GitHub API error: ${response.status} ${response.statusText}`);
    }

    const repos = (await response.json()) as Array<{ repo: GithubRepo; starred_at: string }>;

    if (!Array.isArray(repos) || repos.length === 0) break;

    for (const entry of repos) {
      const repo = entry.repo;
      const rawText = repo.description
        ? `${repo.full_name}: ${repo.description}`
        : repo.full_name;

      items.push({
        rawText,
        url: repo.html_url,
        dateSaved: entry.starred_at || null,
        source: "github",
        // GitHub metadata is available at parse time — no async enrichment needed
        displayTitle: repo.full_name,
        displayImageUrl: repo.owner?.avatar_url ?? null,
        displaySourceName: "GitHub",
      });
    }

    if (repos.length < perPage) break;
    page++;
  }

  return items;
}
