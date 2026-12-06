"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo } from "react";
import type { PaginatedResponse } from "@/services/shared/pagination";
import type { CrudListParams } from "@/services/shared/types";
import { patchCrudQuery, readCrudQuery } from "@/services/query-state";
import { useCmsStore } from "@/store/cmsStore";

const NO_FILTERS: readonly string[] = [];
export function useCRUDPage<T>({
  queryKey,
  services,
  filterKeys = NO_FILTERS,
  queryScope = "",
  enabled = true,
  refetchOnReconnect,
}: {
  queryKey: QueryKey;
  services: {
    listService: (params: CrudListParams, signal?: AbortSignal) => Promise<PaginatedResponse<T>>;
    deleteService?: (ids: string[]) => Promise<unknown>;
  };
  filterKeys?: readonly string[];
  queryScope?: string;
  enabled?: boolean;
  refetchOnReconnect?: boolean;
}) {
  const searchParams = useSearchParams();
  const userId = useCmsStore(state => state.user?.id);
  const queryClient = useQueryClient();
  const queryString = searchParams.toString();
  const params = useMemo(() => readCrudQuery(new URLSearchParams(queryString), filterKeys, queryScope), [queryString, filterKeys, queryScope]);
  const scopedKey = [...queryKey, userId];
  const canFetch = enabled && Boolean(userId);
  const query = useQuery({
    queryKey: [...scopedKey, params],
    queryFn: ({
      signal
    }) => services.listService(params, signal),
    enabled: canFetch,
    refetchOnReconnect,
  });
  const changeQuery = useCallback((patch: Record<string, string | number>, replace = false) => {
    // Đọc URL mới nhất ngay lúc cập nhật để các thao tác liên tiếp không ghi đè nhau.
    const next = patchCrudQuery(new URLSearchParams(window.location.search), patch, queryScope).toString();
    const url = `${window.location.pathname}${next ? `?${next}` : ""}${window.location.hash}`;
    window.history[replace ? "replaceState" : "pushState"](null, "", url);
  }, [queryScope]);
  useEffect(() => {
    if (canFetch && query.data && query.data.metadata.page !== params.page && !query.isFetching) {
      changeQuery({ page: query.data.metadata.page }, true);
    }
  }, [canFetch, changeQuery, query.data, query.isFetching, params.page]);
  const deletion = useMutation({
    mutationFn: (ids: string[]) => {
      if (!services.deleteService) throw new Error("Deletion is unavailable for this list");
      return services.deleteService(ids);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: scopedKey
      });
    }
  });
  const onChangePage = useCallback((page: number) => changeQuery({
    page
  }), [changeQuery]);
  const onChangePageSize = useCallback((pageSize: number) => changeQuery({
    pageSize,
    page: 1
  }), [changeQuery]);
  const {
    refetch
  } = query;
  const onSearch = useCallback((search: string) => {
    const normalized = search.trim();
    if (normalized === params.search) void refetch(); else changeQuery({
      search: normalized,
      page: 1
    }, true);
  }, [params.search, refetch, changeQuery]);
  const onChangeFilters = useCallback((filters: Record<string, string>) => changeQuery({
    ...Object.fromEntries(Object.entries(filters).filter(([key]) => filterKeys.includes(key))),
    page: 1
  }), [changeQuery, filterKeys]);
  return {
    list: query.data,
    dataUpdatedAt: query.dataUpdatedAt,
    currentPage: query.data?.metadata.page ?? params.page,
    currentPageSize: params.pageSize,
    onChangePage,
    onChangePageSize,
    onDelete: async (ids: string[]) => {
      if (ids.length) await deletion.mutateAsync([...new Set(ids)]);
    },
    fetching: query.isFetching,
    deleteLoading: deletion.isPending,
    deleteRecords: deletion.mutate,
    search: params.search,
    filters: params.filters,
    onSearch,
    onChangeFilters,
    refetch,
    error: query.error ?? deletion.error
  };
}
