import { listQuery } from "@/services/query-state";
import type { ApiRequestOptions } from "@/services/shared/api";
import { cmsRequest } from "@/services/shared/cms-api";
import type { PaginatedResponse } from "@/services/shared/pagination";
import type { CmsSuccessResponse, CrudListParams } from "@/services/shared/types";
import type { CmsIpLimitRecord, IpLimitSource } from "./types";

export function getCmsIpLimits(source: IpLimitSource, params: CrudListParams, options?: ApiRequestOptions) {
  return cmsRequest<PaginatedResponse<CmsIpLimitRecord>>(`/ip-limits/${source}?${listQuery(params)}`, options);
}

export function deleteCmsIpLimits(source: IpLimitSource, id: string, options?: ApiRequestOptions) {
  return cmsRequest<CmsSuccessResponse>(`/ip-limits/${source}/${encodeURIComponent(id)}/delete`, {
    ...options,
    method: "POST",
  });
}
