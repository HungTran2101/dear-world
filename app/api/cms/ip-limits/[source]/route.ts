import { requireCmsSession } from "@/app/api/_handlers/auth";
import { cmsJson, CmsHttpError, withCmsRequest } from "@/app/api/_handlers/http";
import { listCmsIpLimits } from "@/lib/cmsIpLimits";
import { permissions } from "@/services/permission";
import { listSchema } from "@/services/schemas";

export const runtime = "nodejs";

export async function GET(request: Request, context: RouteContext<"/api/cms/ip-limits/[source]">) {
  return withCmsRequest(request, async () => {
    await requireCmsSession(request.headers, permissions.IP_LIMIT_SHOW);
    const { source } = await context.params;
    if (source !== "website" && source !== "cms") throw new CmsHttpError(404, "errors.notFound");
    const params = await listSchema.validate(
      Object.fromEntries(new URL(request.url).searchParams),
      { abortEarly: false, stripUnknown: true },
    );
    return cmsJson(await listCmsIpLimits(source, params));
  });
}
