import {
  assertModerationPermission,
  submissionModerationData,
} from "@/app/api/_shared";
import { prisma } from "@/lib/prisma";
import { requireCmsSession } from "@/app/api/_handlers/auth";
import {
  cmsJson,
  CmsHttpError,
  parseBody,
  withCmsRequest,
} from "@/app/api/_handlers/http";
import { submissionBulkSchema } from "@/services/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Login required - Permission: submission.updateSubmissionStatus / submission.updateSubmissionValidity, checked per changed field
export async function POST(request: Request) {
  return withCmsRequest(request, async () => {
    const actor = await requireCmsSession(request.headers);
    const { ids: input, ...data } = await parseBody(
      request,
      submissionBulkSchema,
    );
    const ids = [...new Set(input)];
    assertModerationPermission(actor, data);
    await prisma.$transaction(
      async (tx) => {
        const { count } = await tx.submission.updateMany({
          where: { id: { in: ids } },
          data: submissionModerationData(data, actor.name),
        });
        // Rollback cả lô nếu có thought đã bị xóa.
        if (count !== ids.length) throw new CmsHttpError(409, "errors.conflict");
      },
      { isolationLevel: "Serializable" },
    );
    return cmsJson({ ok: true });
  });
}
