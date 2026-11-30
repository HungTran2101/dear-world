import { requireCmsSession } from "@/app/api/_handlers/auth";
import { cmsJson, CmsHttpError, withCmsRequest } from "@/app/api/_handlers/http";
import { advanceContentFilterVersion } from "@/lib/contentFilter";
import { ContentFilterCsvError, parseContentFilterCsv, readContentFilterCsv } from "@/lib/contentFilterCsv";
import { prisma } from "@/lib/prisma";
import type { ContentFilterImportErrorBody, ContentFilterImportResult } from "@/services/cms/content-filters/types";
import { contentFilterActions } from "@/services/permission";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: RouteContext<"/api/cms/content-filters/[kind]/import">,
) {
  return withCmsRequest(request, async () => {
    const { kind } = await context.params;
    if (kind !== "keyword" && kind !== "regex") throw new CmsHttpError(404, "errors.notFound");
    await requireCmsSession(request.headers, contentFilterActions[kind].create);

    try {
      const batch = parseContentFilterCsv(kind, await readContentFilterCsv(request));
      const { count } = await prisma.$transaction(async (tx) => {
        // Giữ thứ tự khóa phiên bản trước khi ghi, giống thao tác thêm và xóa từng quy tắc.
        await advanceContentFilterVersion(tx);
        return batch.kind === "keyword"
          ? tx.contentFilterKeyword.createMany({ data: batch.data, skipDuplicates: true })
          : tx.contentFilterRegex.createMany({ data: batch.data, skipDuplicates: true });
      });
      return cmsJson({
        added: count,
        skippedDuplicates: batch.data.length - count,
      } satisfies ContentFilterImportResult);
    } catch (error) {
      if (!(error instanceof ContentFilterCsvError)) throw error;
      return cmsJson({
        error: error.message,
        ...(error.rowErrors ? { rowErrors: error.rowErrors } : {}),
      } satisfies ContentFilterImportErrorBody, error.status);
    }
  });
}
