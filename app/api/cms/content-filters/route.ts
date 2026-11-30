import { requireCmsSession } from "@/app/api/_handlers/auth";
import { cmsJson, CmsHttpError, withCmsRequest } from "@/app/api/_handlers/http";
import { advanceContentFilterVersion } from "@/lib/contentFilter";
import { compileContentRegex } from "@/lib/contentFilterPatterns";
import { prisma } from "@/lib/prisma";
import type { ContentFilterKeyword, ContentFilterList, ContentFilterRegex } from "@/services/cms/content-filters/types";
import { checkPermission, contentFilterActions, permissions } from "@/services/permission";
import { contentFilterKeywordSchema, contentFilterRegexSchema, listSchema } from "@/services/schemas";
import { normalizeKeyword } from "@/services/shared/content-filter";
import type { PaginatedResponse } from "@/services/shared/pagination";
import { Prisma } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const keywordPageSize = 100;
const keywordQuerySchema = listSchema.pick(["page", "search"]);
const keywordFields = { id: true, keyword: true, createdAt: true } as const;

async function readKeywordPage(params: URLSearchParams): Promise<PaginatedResponse<ContentFilterKeyword>> {
  const { page: requestedPage, search } = await keywordQuerySchema.validate(Object.fromEntries(params), {
    abortEarly: false,
    stripUnknown: true,
  });
  // Prisma dùng LIKE cho contains, nên các ký tự đặc biệt vẫn phải được tìm theo nghĩa đen.
  const term = normalizeKeyword(search).replace(/[\\%_]/g, "\\$&");
  const where: Prisma.ContentFilterKeywordWhereInput = term ? { normalized: { contains: term } } : {};
  return prisma.$transaction(async (tx) => {
    const total = await tx.contentFilterKeyword.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / keywordPageSize));
    const page = Math.min(requestedPage, totalPages);
    const keywords = await tx.contentFilterKeyword.findMany({
      where,
      orderBy: { normalized: "asc" },
      skip: (page - 1) * keywordPageSize,
      take: keywordPageSize,
      select: keywordFields,
    });
    return {
      items: keywords.map((keyword) => ({ ...keyword, createdAt: keyword.createdAt.toISOString() })),
      metadata: { page, pageSize: keywordPageSize, total, totalPages },
    };
  }, { isolationLevel: "RepeatableRead" });
}

async function readRegexes(): Promise<ContentFilterRegex[]> {
  const regexes = await prisma.contentFilterRegex.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, pattern: true, flags: true, matchMode: true, createdAt: true },
  });
  return regexes.map((regex) => ({ ...regex, createdAt: regex.createdAt.toISOString() }));
}

export async function GET(request: Request) {
  return withCmsRequest(request, async () => {
    await requireCmsSession(request.headers, permissions.CONTENT_FILTER_SHOW);
    const { searchParams } = new URL(request.url);
    const kind = searchParams.get("kind");
    if (kind === "keyword") return cmsJson(await readKeywordPage(searchParams));
    if (kind === "regex") return cmsJson(await readRegexes());
    if (kind !== null) throw new CmsHttpError(422, "errors.validation");

    const [keywords, regexes] = await Promise.all([
      prisma.contentFilterKeyword.findMany({
        orderBy: { normalized: "asc" },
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
      const record = await prisma.$transaction(async (tx) => {
        await advanceContentFilterVersion(tx);
        return input.kind === "keyword"
          ? tx.contentFilterKeyword.create({
            data: { keyword: input.keyword, normalized: normalizeKeyword(input.keyword) },
            select: { id: true, keyword: true, createdAt: true },
          })
          : tx.contentFilterRegex.create({
            data: { pattern: input.pattern, flags: input.flags },
            select: { id: true, pattern: true, flags: true, matchMode: true, createdAt: true },
          });
      });
      return cmsJson({ ...record, createdAt: record.createdAt.toISOString() }, 201);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new CmsHttpError(409, "contentFilter.errors.duplicate");
      throw error;
    }
  });
}
