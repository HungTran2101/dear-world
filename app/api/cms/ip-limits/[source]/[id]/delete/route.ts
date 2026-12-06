import { requireCmsSession } from "@/app/api/_handlers/auth";
import { cmsJson, CmsHttpError, withCmsRequest } from "@/app/api/_handlers/http";
import { clearClientAuthIpLimits } from "@/lib/clientAuthLimits";
import { clearCmsLoginIpLimits } from "@/lib/cmsLoginLimits";
import { checkPermission, permissions } from "@/services/permission";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: RouteContext<"/api/cms/ip-limits/[source]/[id]/delete">,
) {
  return withCmsRequest(request, async () => {
    const actor = await requireCmsSession(request.headers, permissions.IP_LIMIT_SHOW);
    if (!checkPermission(actor.scopes, permissions.IP_LIMIT_DELETE))
      throw new CmsHttpError(403, "errors.forbidden");
    const { source, id } = await context.params;
    if ((source !== "website" && source !== "cms") || !/^[0-9a-f]{64}$/.test(id))
      throw new CmsHttpError(404, "errors.notFound");
    if (source === "website") await clearClientAuthIpLimits(id);
    else await clearCmsLoginIpLimits(id);
    return cmsJson({ ok: true });
  });
}
