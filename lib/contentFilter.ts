import "server-only";
import { prisma } from "@/lib/prisma";
import {
  compileContentRegex,
  contentFilterRevisionId,
  matchContent,
} from "@/lib/contentFilterPatterns";
import type { ContentMatches } from "@/services/shared/content-filter";
import type { Prisma } from "@prisma/client";

export type ThoughtContentCheck =
  | { kind: "clear" }
  | { kind: "invalid"; matches: ContentMatches }
  | { kind: "unavailable" };

export async function advanceContentFilterVersion(tx: Prisma.TransactionClient) {
  await tx.contentFilterRevision.upsert({
    where: { id: contentFilterRevisionId },
    create: { id: contentFilterRevisionId, version: BigInt(1) },
    update: { version: { increment: 1 } },
  });
}

async function readVersion(db: Prisma.TransactionClient) {
  const revision = await db.contentFilterRevision.findUnique({
    where: { id: contentFilterRevisionId },
    select: { version: true },
  });
  return revision?.version ?? BigInt(0);
}

async function loadSnapshot() {
  const snapshot = await prisma.$transaction(async (tx) => {
    const version = await readVersion(tx);
    const keywords = await tx.contentFilterKeyword.findMany({
      select: { keyword: true, normalized: true },
      orderBy: { normalized: "asc" },
    });
    const regexes = await tx.contentFilterRegex.findMany({
      select: { pattern: true, flags: true, matchMode: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return { version, keywords, regexes };
  }, { isolationLevel: "RepeatableRead" });

  return {
    version: snapshot.version,
    keywords: snapshot.keywords,
    rules: snapshot.regexes.map(({ pattern, flags, matchMode }) => ({
      regex: compileContentRegex(pattern, flags),
      matchMode,
    })),
  };
}

type Snapshot = Awaited<ReturnType<typeof loadSnapshot>>;
type SnapshotCache = { snapshot?: Snapshot; pending?: Promise<Snapshot> };
const server = globalThis as typeof globalThis & { contentFilterCache?: SnapshotCache };
const cache = server.contentFilterCache ??= {};

async function getSnapshot() {
  const version = await readVersion(prisma);
  // Lượt tải đang chạy có thể bắt đầu trước khi CMS lưu phiên bản vừa đọc.
  while (!cache.snapshot || cache.snapshot.version < version) {
    cache.pending ??= loadSnapshot().then((snapshot) => {
      cache.snapshot = snapshot;
      return snapshot;
    }).finally(() => { cache.pending = undefined; });
    await cache.pending;
  }
  return cache.snapshot;
}

export async function checkThoughtContent(description: string): Promise<ThoughtContentCheck> {
  try {
    const { keywords, rules } = await getSnapshot();
    const matches = matchContent(description, keywords, rules);
    if (matches.matchedKeywords.length || matches.matchedFragments.length)
      return { kind: "invalid", matches };
    return { kind: "clear" };
  } catch (error) {
    console.error("Content filter unavailable", error instanceof Error ? error.name : "Unknown error");
    return { kind: "unavailable" };
  }
}
