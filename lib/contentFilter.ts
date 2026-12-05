import "server-only";
import { prisma } from "@/lib/prisma";
import { createContentFilterCache } from "@/lib/contentFilterCache";
import { compileContentKeywords } from "@/lib/contentFilterKeywords";
import { compileContentRegexes, matchContent } from "@/lib/contentFilterPatterns";
import type { ContentMatches } from "@/services/shared/content-filter";

export type ThoughtContentCheck =
  | { kind: "clear" }
  | { kind: "invalid"; matches: ContentMatches }
  | { kind: "unavailable" };

async function loadSnapshot() {
  const snapshot = await prisma.$transaction(async (tx) => {
    const keywords = await tx.contentFilterKeyword.findMany({
      select: { keyword: true, normalized: true },
      orderBy: { normalized: "asc" },
    });
    const regexes = await tx.contentFilterRegex.findMany({
      select: { pattern: true, flags: true, matchMode: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return { keywords, regexes };
  }, { isolationLevel: "RepeatableRead" });

  return {
    matchKeywords: compileContentKeywords(snapshot.keywords),
    regexGroups: compileContentRegexes(snapshot.regexes),
  };
}

type Snapshot = Awaited<ReturnType<typeof loadSnapshot>>;
const server = globalThis as typeof globalThis & {
  thoughtContentRuleCache?: ReturnType<typeof createContentFilterCache<Snapshot>>;
};
const cache = server.thoughtContentRuleCache ??= createContentFilterCache<Snapshot>();

export function invalidateContentFilterCache() {
  cache.invalidate();
}

export async function checkThoughtContent(description: string): Promise<ThoughtContentCheck> {
  try {
    const { matchKeywords, regexGroups } = await cache.get(loadSnapshot);
    const matches = matchContent(description, matchKeywords, regexGroups);
    if (matches.matchedKeywords.length || matches.matchedFragments.length)
      return { kind: "invalid", matches };
    return { kind: "clear" };
  } catch (error) {
    console.error("Content filter unavailable", error instanceof Error ? error.name : "Unknown error");
    return { kind: "unavailable" };
  }
}
