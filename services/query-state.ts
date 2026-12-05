import { PAGE_SIZES } from "@/services/constant";
import type { CrudListParams } from "@/services/shared/types";

export function listQuery(params: CrudListParams) {
  return new URLSearchParams({
    ...params.filters,
    page: String(params.page),
    pageSize: String(params.pageSize),
    search: params.search,
  }).toString();
}

function crudQueryKey(key: string, scope: string) {
  return scope ? `${scope}${key.charAt(0).toUpperCase()}${key.slice(1)}` : key;
}

export function readCrudQuery(
  query: URLSearchParams,
  filterKeys: readonly string[] = [],
  scope = "",
): CrudListParams {
  const get = (key: string) => query.get(crudQueryKey(key, scope));
  const inputPage = Number(get("page") || 1);
  const inputSize = Number(get("pageSize") || 20);
  return {
    page:
      Number.isSafeInteger(inputPage) && inputPage > 0 && inputPage <= 1_000_000
        ? inputPage
        : 1,
    pageSize: PAGE_SIZES.includes(inputSize as (typeof PAGE_SIZES)[number])
      ? inputSize
      : 20,
    search: (get("search") || "").trim(),
    filters: Object.fromEntries(
      filterKeys.map((key) => [key, get(key) || ""]),
    ),
  };
}

export function patchCrudQuery(
  query: URLSearchParams,
  patch: Record<string, string | number>,
  scope = "",
) {
  const next = new URLSearchParams(query);
  for (const [key, value] of Object.entries(patch)) {
    const param = crudQueryKey(key, scope);
    if (
      value === "" ||
      (key === "page" && value === 1) ||
      (key === "pageSize" && value === 20)
    )
      next.delete(param);
    else next.set(param, String(value));
  }
  return next;
}
