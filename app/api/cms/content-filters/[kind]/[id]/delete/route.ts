import { requireCmsSession } from "@/app/api/_handlers/auth";
import { cmsJson, CmsHttpError, withCmsRequest } from "@/app/api/_handlers/http";
import { advanceContentFilterVersion } from "@/lib/contentFilter";
import { prisma } from "@/lib/prisma";
import { checkPermission, contentFilterActions } from "@/services/permission";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: RouteContext<"/api/cms/content-filters/[kind]/[id]/delete">,
) {
  return withCmsRequest(request, async () => {
    const actor = await requireCmsSession(request.headers);
    const { kind, id } = await context.params;
    if (kind !== "keyword" && kind !== "regex") throw new CmsHttpError(404, "errors.notFound");
    if (!checkPermission(actor.scopes, contentFilterActions[kind].delete))
      throw new CmsHttpError(403, "errors.forbidden");
    await prisma.$transaction(async (tx) => {
      await advanceContentFilterVersion(tx);
      if (kind === "keyword") await tx.contentFilterKeyword.delete({ where: { id } });
      else await tx.contentFilterRegex.delete({ where: { id } });
    });
    return cmsJson({ ok: true });
  });
}
