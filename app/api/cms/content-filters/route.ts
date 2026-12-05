import { requireCmsSession } from "@/app/api/_handlers/auth";
import { cmsJson, CmsHttpError, withCmsRequest } from "@/app/api/_handlers/http";
import { invalidateContentFilterCache } from "@/lib/contentFilter";
import { compileContentRegex } from "@/lib/contentFilterPatterns";
import { prisma } from "@/lib/prisma";
import type { ContentFilterKeyword, ContentFilterList, ContentFilterRegex } from "@/services/cms/content-filters/types";
import { checkPermission, contentFilterActions, permissions } from "@/services/permission";
import { contentFilterKeywordSchema, contentFilterRegexSchema, listSchema } from "@/services/schemas";
import { normalizeKeyword } from "@/services/shared/content-filter";
import type { PaginatedResponse, PaginationMetadata } from "@/services/shared/pagination";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rulePageSize = 100;
const ruleQuerySchema = listSchema.pick(["page", "search"]);
const keywordFields = { id: true, keyword: true, createdAt: true } as const;

function rulePagination(requestedPage: number, total: number): PaginationMetadata {
  const totalPages = Math.max(1, Math.ceil(total / rulePageSize));
  return { page: Math.min(requestedPage, totalPages), pageSize: rulePageSize, total, totalPages };
}

async function readKeywordPage(requestedPage: number, search: string): Promise<PaginatedResponse<ContentFilterKeyword>> {
  // Prisma dùng LIKE cho contains, nên các ký tự đặc biệt vẫn phải được tìm theo nghĩa đen.
  const term = normalizeKeyword(search).replace(/[\\%_]/g, "\\$&");
  const where: Prisma.ContentFilterKeywordWhereInput = term ? { normalized: { contains: term } } : {};
  return prisma.$transaction(async (tx) => {
    const metadata = rulePagination(requestedPage, await tx.contentFilterKeyword.count({ where }));
    const keywords = await tx.contentFilterKeyword.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (metadata.page - 1) * metadata.pageSize,
      take: metadata.pageSize,
      select: keywordFields,
    });
    return {
      items: keywords.map((keyword) => ({ ...keyword, createdAt: keyword.createdAt.toISOString() })),
      metadata,
    };
  }, { isolationLevel: "RepeatableRead" });
}

type RegexRow = Omit<ContentFilterRegex, "createdAt"> & { createdAt: Date };

async function readRegexPage(requestedPage: number, search: string): Promise<PaginatedResponse<ContentFilterRegex>> {
  const term = normalizeKeyword(search);
  // Tìm theo nhãn /pattern/flags, gồm cả ký tự đặc biệt được nhập theo nghĩa đen.
  const where = term
    ? Prisma.sql`WHERE strpos(normalize(lower(normalize('/' || "pattern" || '/' || "flags"))), ${term}) > 0`
    : Prisma.empty;
  return prisma.$transaction(async (tx) => {
    const [{ total }] = await tx.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total FROM "content_filter_regexes" ${where}
    `;
    const metadata = rulePagination(requestedPage, total);
    const regexes = total ? await tx.$queryRaw<RegexRow[]>`
      SELECT "id", "pattern", "flags", "matchMode"::text AS "matchMode", "createdAt" AT TIME ZONE 'UTC' AS "createdAt"
      FROM "content_filter_regexes" ${where}
      ORDER BY "content_filter_regexes"."createdAt" DESC, "id" DESC
      LIMIT ${metadata.pageSize} OFFSET ${(metadata.page - 1) * metadata.pageSize}
    ` : [];
    return {
      items: regexes.map((regex) => ({ ...regex, createdAt: regex.createdAt.toISOString() })),
      metadata,
    };
  }, { isolationLevel: "RepeatableRead" });
}

async function readRegexes(): Promise<ContentFilterRegex[]> {
  const regexes = await prisma.contentFilterRegex.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, pattern: true, flags: true, matchMode: true, createdAt: true },
  });
  return regexes.map((regex) => ({ ...regex, createdAt: regex.createdAt.toISOString() }));
}

export async function GET(request: Request) {
  return withCmsRequest(request, async () => {
    await requireCmsSession(request.headers, permissions.CONTENT_FILTER_SHOW);
    const { searchParams } = new URL(request.url);
    const kind = searchParams.get("kind");
    if (kind !== null) {
      if (kind !== "keyword" && kind !== "regex") throw new CmsHttpError(422, "errors.validation");
      const { page, search } = await ruleQuerySchema.validate(Object.fromEntries(searchParams), {
        abortEarly: false,
        stripUnknown: true,
      });
      return cmsJson(kind === "keyword" ? await readKeywordPage(page, search) : await readRegexPage(page, search));
    }

    const [keywords, regexes] = await Promise.all([
      prisma.contentFilterKeyword.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: keywordFields,
      }),
      readRegexes(),
    ]);
    return cmsJson({
      keywords: keywords.map((keyword) => ({ ...keyword, createdAt: keyword.createdAt.toISOString() })),
      regexes,
    } satisfies ContentFilterList);
  });
}

export async function POST(request: Request) {
  return withCmsRequest(request, async () => {
    const actor = await requireCmsSession(request.headers);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new CmsHttpError(400, "errors.invalidJson");
    }
    const kind = body && typeof body === "object" && "kind" in body ? body.kind : undefined;
    if (kind !== "keyword" && kind !== "regex") throw new CmsHttpError(422, "errors.validation");
    if (!checkPermission(actor.scopes, contentFilterActions[kind].create))
      throw new CmsHttpError(403, "errors.forbidden");

    const input = kind === "keyword"
      ? { kind: "keyword" as const, ...await contentFilterKeywordSchema.validate(body, { abortEarly: false, stripUnknown: true }) }
      : { kind: "regex" as const, ...await contentFilterRegexSchema.validate(body, { abortEarly: false, stripUnknown: true }) };
    if (input.kind === "regex") {
      try {
        compileContentRegex(input.pattern, input.flags);
      } catch {
        throw new CmsHttpError(422, "errors.validation", { pattern: ["contentFilter.errors.patternSyntax"] });
      }
    }

    try {
      const record = input.kind === "keyword"
        ? await prisma.contentFilterKeyword.create({
          data: { keyword: input.keyword, normalized: normalizeKeyword(input.keyword) },
          select: { id: true, keyword: true, createdAt: true },
        })
        : await prisma.contentFilterRegex.create({
          data: { pattern: input.pattern, flags: input.flags },
          select: { id: true, pattern: true, flags: true, matchMode: true, createdAt: true },
        });
      invalidateContentFilterCache();
      return cmsJson({ ...record, createdAt: record.createdAt.toISOString() }, 201);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new CmsHttpError(409, "contentFilter.errors.duplicate");
      throw error;
    }
  });
}
