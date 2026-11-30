import type { ApiRequestOptions } from "@/services/shared/api";
import { cmsRequest } from "@/services/shared/cms-api";
import type { PaginatedResponse } from "@/services/shared/pagination";
import type { CmsSuccessResponse, CrudListParams } from "@/services/shared/types";
import { CONTENT_FILTER_CSV_MIME } from "./csv";
import type {
  ContentFilterImportResult,
  ContentFilterKeyword,
  ContentFilterKeywordValues,
  ContentFilterKind,
  ContentFilterList,
  ContentFilterRegex,
  ContentFilterRegexValues,
} from "./types";

export function getContentFilters(options?: ApiRequestOptions) {
  return cmsRequest<ContentFilterList>("/content-filters", options);
}

export function getContentFilterKeywords(
  { page, search }: Pick<CrudListParams, "page" | "search">,
  options?: ApiRequestOptions,
) {
  const query = new URLSearchParams({ kind: "keyword", page: String(page), search });
  return cmsRequest<PaginatedResponse<ContentFilterKeyword>>(`/content-filters?${query}`, options);
}

export function getContentFilterRegexes(
  { page, search }: Pick<CrudListParams, "page" | "search">,
  options?: ApiRequestOptions,
) {
  const query = new URLSearchParams({ kind: "regex", page: String(page), search });
  return cmsRequest<PaginatedResponse<ContentFilterRegex>>(`/content-filters?${query}`, options);
}

export function createContentFilterKeyword(values: ContentFilterKeywordValues, options?: ApiRequestOptions) {
  return cmsRequest<ContentFilterKeyword>("/content-filters", {
    ...options,
    method: "POST",
    body: { ...values, kind: "keyword" },
  });
}

export function createContentFilterRegex(values: ContentFilterRegexValues, options?: ApiRequestOptions) {
  return cmsRequest<ContentFilterRegex>("/content-filters", {
    ...options,
    method: "POST",
    body: { ...values, kind: "regex" },
  });
}

export function deleteContentFilter(kind: ContentFilterKind, id: string, options?: ApiRequestOptions) {
  return cmsRequest<CmsSuccessResponse>(`/content-filters/${kind}/${encodeURIComponent(id)}/delete`, {
    ...options,
    method: "POST",
  });
}

export function importContentFilters(kind: ContentFilterKind, file: File, options?: ApiRequestOptions) {
  return cmsRequest<ContentFilterImportResult>(`/content-filters/${kind}/import`, {
    ...options,
    method: "POST",
    headers: { "Content-Type": `${CONTENT_FILTER_CSV_MIME}; charset=utf-8` },
    body: file,
  });
}
