import { permissions } from "@/services/permission";
import {
  assertModerationPermission,
  submissionModerationData,
  serializeSubmission,
} from "@/app/api/_shared";
import { prisma } from "@/lib/prisma";
import { requireCmsSession } from "@/app/api/_handlers/auth";
import {
  cmsJson,
  CmsHttpError,
  parseBody,
  withCmsRequest,
} from "@/app/api/_handlers/http";
import { submissionUpdateSchema } from "@/services/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Login required - Permission: submission.show
export async function GET(
  request: Request,
  context: RouteContext<"/api/cms/submissions/[id]">,
) {
  return withCmsRequest(request, async () => {
    await requireCmsSession(request.headers, permissions.SUBMISSION_SHOW);
    const { id } = await context.params;
    const row = await prisma.submission.findUnique({ where: { id } });
    if (!row) throw new CmsHttpError(404, "errors.notFound");
    return cmsJson(serializeSubmission(row));
  });
}

// Login required - Permission: submission.update / submission.updateSubmissionStatus / submission.updateSubmissionValidity, checked per changed field
export async function PATCH(
  request: Request,
  context: RouteContext<"/api/cms/submissions/[id]">,
) {
  return withCmsRequest(request, async () => {
    const actor = await requireCmsSession(request.headers);
    const { id } = await context.params;
    const data = await parseBody(request, submissionUpdateSchema);
    assertModerationPermission(actor, data);
    const row = await prisma.submission.update({
      where: { id },
      data: submissionModerationData(data, actor.name),
    });
    return cmsJson(serializeSubmission(row));
  });
}
