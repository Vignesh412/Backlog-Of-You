import type { ParsedItem } from "./bookmarks";

interface GithubRepo {
  full_name: string;
  html_url: string;
  description: string | null;
  starredAt?: string;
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
      });
    }

    if (repos.length < perPage) break;
    page++;
  }

  return items;
}
