"use client";

import { Tabs } from "@base-ui/react/tabs";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CmsPageContent } from "@/components/shared/CmsPageContent";
import { Header } from "@/components/shared/Header";
import { Table, type Column } from "@/components/shared/Table";
import { Button } from "@/components/ui/button";
import { useModal } from "@/components/ui/modal";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCRUDPage } from "@/hooks/useCRUDPage";
import { formatDateTime } from "@/lib/utils";
import { deleteCmsIpLimits, getCmsIpLimits } from "@/services/cms/ip-limits";
import type { CmsIpLimitRecord, IpLimitSource } from "@/services/cms/ip-limits/types";
import type { PagePermission } from "@/services/permission";
import type { CmsPageProps, CrudListParams } from "@/services/shared/types";

const sources = ["website", "cms"] as const;
const tabClass = "cursor-pointer border-b-2 border-transparent px-3 pb-2 pt-1 text-sm font-medium text-muted-foreground data-active:border-primary data-active:text-foreground focus-visible:outline-2 focus-visible:outline-ring";
const minuteMs = 60_000;
const hourMs = 60 * minuteMs;
const dayMs = 24 * hourMs;

function Deadline({ value, checkedAt }: { value: string; checkedAt: number }) {
  const t = useTranslations("ipLimit");
  const remaining = new Date(value).getTime() - checkedAt;
  let label = t("expired");
  if (remaining >= dayMs) label = t("remainingDays", { count: Math.floor(remaining / dayMs) });
  else if (remaining >= hourMs) label = t("remainingHours", { count: Math.floor(remaining / hourMs) });
  else if (remaining >= minuteMs) label = t("remainingMinutes", { count: Math.floor(remaining / minuteMs) });
  else if (remaining > 0) label = t("lessThanMinute");
  return <time className="whitespace-nowrap" dateTime={value}>{formatDateTime(value)} ({label})</time>;
}

function IpLimitsTable({ source, permission }: { source: IpLimitSource; permission: PagePermission }) {
  const t = useTranslations();
  const [modal, contextHolder] = useModal();
  const navigationKey = useSearchParams().toString();
  const [workingId, setWorkingId] = useState<string | null>(null);
  const crud = useCRUDPage({
    queryKey: ["cms", "ip-limits", source],
    queryScope: source === "cms" ? "cms" : "",
    refetchOnReconnect: false,
    services: {
      listService: (params: CrudListParams, signal?: AbortSignal) => getCmsIpLimits(source, params, { signal }),
      deleteService: async ([id]) => {
        if (id) await deleteCmsIpLimits(source, id);
      },
    },
  });
  useEffect(() => () => modal.destroyAll(), [modal, navigationKey]);

  async function remove(record: CmsIpLimitRecord) {
    if (workingId || crud.fetching) return;
    setWorkingId(record.id);
    const confirmed = await modal.confirm({
      title: t("ipLimit.remove"),
      content: t("ipLimit.confirmRemove", { identity: record.ip ?? record.id, source: t(`ipLimit.tabs.${source}`) }),
      okText: t("ipLimit.remove"),
      cancelText: t("common.cancel"),
      okButtonProps: { variant: "destructive" },
    });
    if (confirmed) crud.deleteRecords([record.id], { onSettled: () => setWorkingId(null) });
    else setWorkingId(null);
  }

  const columns: Column<CmsIpLimitRecord>[] = [
    {
      key: "ip",
      title: t("ipLimit.ip"),
      render: (_, row) => row.ip ?? (
        <span className="inline-block max-w-40 truncate align-middle" title={t("ipLimit.hash", { hash: row.id })}>
          {t("ipLimit.hash", { hash: row.id })}
        </span>
      ),
    },
    {
      key: "reasons",
      title: t("ipLimit.restrictions"),
      render: (_, row) => row.reasons.map((reason) => t(`ipLimit.reasons.${reason}`)).join(", "),
    },
  ];
  if (source === "cms") columns.push({
    key: "usernames",
    title: t("account.username"),
    render: (_, row) => row.usernames.join(", ") || "—",
  });
  columns.push(
    {
      key: "blockedUntil",
      title: t("ipLimit.blockedUntil"),
      render: (_, row) => <Deadline value={row.blockedUntil} checkedAt={crud.dataUpdatedAt} />,
    },
    {
      key: "expiresAt",
      title: t("ipLimit.expiresAt"),
      render: (_, row) => <Deadline value={row.expiresAt} checkedAt={crud.dataUpdatedAt} />,
    },
    {
      key: "createdAt",
      title: t("common.createdAt"),
      render: (_, row) => (
        <time
          className="whitespace-nowrap"
          dateTime={row.createdAt}
          title={row.createdAtExact ? undefined : t("ipLimit.estimatedCreatedAt")}
        >
          {formatDateTime(row.createdAt)}
        </time>
      ),
    },
    {
      key: "actions",
      title: t("common.actions"),
      align: "center",
      width: 100,
      render: (_, row) => permission.delete ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex">
              <Button
                type="button"
                size="icon"
                variant="destructive"
                aria-label={t("ipLimit.removeLabel", { identity: row.ip ?? row.id })}
                disabled={workingId !== null || crud.fetching}
                loading={workingId === row.id && crud.deleteLoading}
                onClick={() => void remove(row)}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>{t("ipLimit.remove")}</TooltipContent>
        </Tooltip>
      ) : "—",
    },
  );

  return (
    <>
      <Table
        navigationKey={navigationKey}
        datasource={crud.list?.items ?? []}
        columns={columns}
        rowKey="id"
        pagination={crud.list?.metadata ?? {
          page: crud.currentPage, pageSize: crud.currentPageSize, total: 0, totalPages: 1,
        }}
        search={crud.search}
        searchPlaceholder={t(`ipLimit.search.${source}`)}
        onSearch={crud.onSearch}
        onChangePage={crud.onChangePage}
        onChangePageSize={crud.onChangePageSize}
        loading={crud.fetching}
        error={crud.error}
        onRetry={() => void crud.refetch()}
      />
      {contextHolder}
    </>
  );
}

export function IpLimitsPage({ permission }: CmsPageProps) {
  const t = useTranslations();
  const active = useSearchParams().get("tab") === "cms" ? "cms" : "website";

  return (
    <>
      <Header title={t("nav.ipLimits")} />
      <CmsPageContent>
        <Tabs.Root
          value={active}
          onValueChange={(source) => {
            if (source === active) return;
            const url = new URL(window.location.href);
            if (source === "cms") url.searchParams.set("tab", source);
            else url.searchParams.delete("tab");
            window.history.pushState(null, "", url);
          }}
        >
          <Tabs.List aria-label={t("nav.ipLimits")} className="mb-4 flex gap-3 border-b border-border">
            {sources.map((source) => (
              <Tabs.Tab key={source} value={source} className={tabClass}>{t(`ipLimit.tabs.${source}`)}</Tabs.Tab>
            ))}
          </Tabs.List>
          {sources.map((source) => (
            <Tabs.Panel key={source} value={source}>
              {source === active && <IpLimitsTable source={source} permission={permission} />}
            </Tabs.Panel>
          ))}
        </Tabs.Root>
      </CmsPageContent>
    </>
  );
}
