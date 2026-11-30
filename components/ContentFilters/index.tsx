"use client";

import { Tabs } from "@base-ui/react/tabs";
import { yupResolver } from "@hookform/resolvers/yup";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { CmsPageContent } from "@/components/shared/CmsPageContent";
import { applyFormError, ErrorNotice, useCmsText } from "@/components/shared/Forms";
import { Header } from "@/components/shared/Header";
import { LoadingDots } from "@/components/shared/LoadingDots";
import { Pagination } from "@/components/shared/Pagination";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useModal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCRUDPage } from "@/hooks/useCRUDPage";
import {
  createContentFilterKeyword,
  createContentFilterRegex,
  deleteContentFilter,
  getContentFilterKeywords,
  getContentFilterRegexes,
} from "@/services/cms/content-filters";
import type {
  ContentFilterKeyword,
  ContentFilterKeywordValues,
  ContentFilterKind,
  ContentFilterRegex,
  ContentFilterRegexValues,
} from "@/services/cms/content-filters/types";
import { contentFilterActions } from "@/services/permission";
import { contentFilterKeywordSchema, contentFilterRegexSchema } from "@/services/schemas";
import { normalizeKeyword } from "@/services/shared/content-filter";
import type { CmsPageProps, CrudListParams } from "@/services/shared/types";
import { ContentFilterCsvActions } from "./ContentFilterCsvActions";

const filterQueryKey = (kind: ContentFilterKind) => ["cms", "content-filters", kind] as const;
const keywordServices = {
  listService: (params: CrudListParams, signal?: AbortSignal) => getContentFilterKeywords(params, { signal }),
};
const card = "min-w-0 rounded-lg border border-border bg-card p-4 sm:p-5";
const formCard = "min-w-0 rounded-lg border border-border bg-card p-3";
const tab = "cursor-pointer border-b-2 border-transparent px-3 pb-2 pt-1 text-sm font-medium text-muted-foreground data-active:border-primary data-active:text-foreground focus-visible:outline-2 focus-visible:outline-ring";

function KeywordForm() {
  const t = useTranslations("contentFilter");
  const text = useCmsText();
  const id = useId();
  const client = useQueryClient();
  const { register, reset, setError, handleSubmit, formState: { errors } } =
    useForm<ContentFilterKeywordValues>({
      resolver: yupResolver(contentFilterKeywordSchema),
      defaultValues: { keyword: "" },
    });
  const create = useMutation({
    mutationFn: (values: ContentFilterKeywordValues) => createContentFilterKeyword(values),
    onError: (error) => applyFormError(error, setError),
    onSuccess: async () => {
      reset();
      await client.invalidateQueries({ queryKey: filterQueryKey("keyword") });
    },
  });
  return (
    <form className={formCard} onSubmit={handleSubmit((values) => create.mutate(values))} noValidate>
      <h2 className="mb-2 text-sm font-semibold">{t("addKeyword")}</h2>
      {create.error && !errors.keyword && <ErrorNotice error={create.error} />}
      <fieldset disabled={create.isPending} className="min-w-0 space-y-2">
        <Field className="gap-1" data-invalid={Boolean(errors.keyword)}>
          <FieldLabel htmlFor={id} required>{t("keyword")}</FieldLabel>
          <Input
            id={id}
            className="h-8"
            maxLength={600}
            aria-required="true"
            aria-invalid={Boolean(errors.keyword)}
            aria-describedby={errors.keyword ? `${id}-error` : undefined}
            {...register("keyword")}
          />
          <FieldError id={`${id}-error`}>{errors.keyword?.message && text(errors.keyword.message)}</FieldError>
        </Field>
        <Button type="submit" variant="primary" size="sm" className="h-8" loading={create.isPending}>
          <Plus aria-hidden="true" /> {t("add")}
        </Button>
      </fieldset>
    </form>
  );
}

function RegexForm() {
  const t = useTranslations("contentFilter");
  const text = useCmsText();
  const id = useId();
  const client = useQueryClient();
  const { register, reset, setError, handleSubmit, formState: { errors } } =
    useForm<ContentFilterRegexValues>({
      resolver: yupResolver(contentFilterRegexSchema),
      defaultValues: { pattern: "", flags: "i" },
    });
  const create = useMutation({
    mutationFn: (values: ContentFilterRegexValues) => createContentFilterRegex(values),
    onError: (error) => applyFormError(error, setError),
    onSuccess: async () => {
      reset();
      await client.invalidateQueries({ queryKey: filterQueryKey("regex") });
    },
  });
  return (
    <form className={formCard} onSubmit={handleSubmit((values) => create.mutate(values))} noValidate>
      <h2 className="mb-2 text-sm font-semibold">{t("addRegex")}</h2>
      {create.error && !errors.pattern && !errors.flags && <ErrorNotice error={create.error} />}
      <fieldset disabled={create.isPending} className="min-w-0 space-y-2">
        <Field className="gap-1" data-invalid={Boolean(errors.pattern)}>
          <FieldLabel htmlFor={`${id}-pattern`} required>{t("pattern")}</FieldLabel>
          <Textarea
            id={`${id}-pattern`}
            rows={2}
            spellCheck={false}
            title={t("patternHint")}
            className="min-h-12 max-h-28 overflow-y-auto py-1.5 font-mono"
            maxLength={512}
            aria-required="true"
            aria-invalid={Boolean(errors.pattern)}
            aria-describedby={`${id}-pattern-hint ${id}-pattern-error`}
            {...register("pattern")}
          />
          <FieldError id={`${id}-pattern-error`}>{errors.pattern?.message && text(errors.pattern.message)}</FieldError>
        </Field>
        <p id={`${id}-pattern-hint`} className="sr-only">{t("patternHint")}</p>
        <div className="flex items-end justify-between gap-2">
          <Field className="min-w-0 max-w-18 gap-1" data-invalid={Boolean(errors.flags)}>
            <FieldLabel htmlFor={`${id}-flags`}>{t("flags")}</FieldLabel>
            <Input
              id={`${id}-flags`}
              spellCheck={false}
              className="h-8 font-mono"
              title={t("flagsHint")}
              maxLength={3}
              aria-invalid={Boolean(errors.flags)}
              aria-describedby={`${id}-flags-hint ${id}-flags-error`}
              {...register("flags")}
            />
          </Field>
          <Button type="submit" variant="primary" size="sm" className="h-8" loading={create.isPending}>
            <Plus aria-hidden="true" /> {t("add")}
          </Button>
        </div>
        <FieldError id={`${id}-flags-error`}>{errors.flags?.message && text(errors.flags.message)}</FieldError>
        <p id={`${id}-flags-hint`} className="sr-only">{t("flagsHint")}</p>
      </fieldset>
    </form>
  );
}

function FilterPanel({
  kind,
  rules,
  permission,
  list,
  keywordList,
}: {
  kind: ContentFilterKind;
  rules: (ContentFilterKeyword | ContentFilterRegex)[];
  permission: CmsPageProps["permission"];
  list: { isPending: boolean; isFetching: boolean; error: Error | null; refetch: () => unknown };
  keywordList?: Pick<ReturnType<typeof useCRUDPage<ContentFilterKeyword>>, "search" | "currentPage" | "list" | "onSearch" | "onChangePage">;
}) {
  const t = useTranslations();
  const id = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [regexSearch, setRegexSearch] = useState("");
  const [modal, contextHolder] = useModal();
  const client = useQueryClient();
  const canCreate = permission.custom.includes(contentFilterActions[kind].create);
  const canDelete = permission.custom.includes(contentFilterActions[kind].delete);
  const isKeyword = kind === "keyword";
  const keywordSearch = keywordList?.search;
  const currentPage = keywordList?.currentPage;
  const searchText = normalizeKeyword(keywordSearch ?? regexSearch);
  const pagination = keywordList?.list?.metadata;
  const visible = rules.flatMap((rule) => {
    if ("keyword" in rule) return [{ id: rule.id, label: rule.keyword }];
    const label = `/${rule.pattern}/${rule.flags}`;
    return normalizeKeyword(label).includes(searchText) ? [{ id: rule.id, label }] : [];
  });

  useEffect(() => {
    // Khôi phục nội dung ô tìm kiếm khi đổi trang hoặc quay lại bằng lịch sử trình duyệt.
    if (keywordSearch !== undefined && searchRef.current) searchRef.current.value = keywordSearch;
    return () => clearTimeout(searchTimer.current);
  }, [keywordSearch, currentPage]);

  function changeSearch(value: string) {
    if (!keywordList) {
      setRegexSearch(value);
      return;
    }
    const { search, onSearch } = keywordList;
    clearTimeout(searchTimer.current);
    if (value.trim() !== search) searchTimer.current = setTimeout(() => onSearch(value), 350);
  }

  function confirmDelete(rule: { id: string; label: string }, opener: HTMLButtonElement) {
    const confirmation = modal.confirm({
      title: t("contentFilter.deleteTitle"),
      description: t("contentFilter.deleteDescription"),
      content: <p className="wrap-anywhere">{rule.label}</p>,
      okText: t("common.delete"),
      cancelText: t("common.cancel"),
      okButtonProps: { variant: "destructive" },
      contentProps: {
        onCloseAutoFocus: (event) => {
          if (opener.isConnected || !searchRef.current) return;
          event.preventDefault();
          searchRef.current.focus();
        },
      },
      onOk: async () => {
        await deleteContentFilter(kind, rule.id);
        await client.invalidateQueries({ queryKey: filterQueryKey(kind) });
      },
      onError: (error) => confirmation.update({
        content: <ErrorNotice error={error} />,
      }),
    });
  }

  return (
    <Tabs.Panel value={kind} keepMounted>
      <div className={canCreate ? "grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,8fr)]" : undefined}>
        {canCreate && (isKeyword ? <KeywordForm /> : <RegexForm />)}
        <section className={card} aria-labelledby={`${id}-title`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id={`${id}-title`} className="text-base font-semibold">
              {t(isKeyword ? "contentFilter.keywordList" : "contentFilter.regexList")}
            </h2>
            <div className="relative w-full sm:max-w-64">
              <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                type="search"
                className="ps-9"
                value={isKeyword ? undefined : regexSearch}
                defaultValue={keywordSearch}
                aria-label={t(isKeyword ? "contentFilter.searchKeywords" : "contentFilter.searchRegexes")}
                placeholder={t(isKeyword ? "contentFilter.searchKeywords" : "contentFilter.searchRegexes")}
                onChange={(event) => changeSearch(event.target.value)}
              />
            </div>
          </div>
          {list.error && <ErrorNotice error={list.error} onRetry={() => void list.refetch()} retryLoading={list.isFetching} />}
          {list.isPending ? (
            <p role="status" aria-label={t("common.loading")}><LoadingDots /></p>
          ) : visible.length ? (
            <ul className={isKeyword ? "flex flex-wrap gap-2" : "flex flex-col items-start gap-2"}>
              {visible.map((rule) => (
                <li key={rule.id} className="inline-flex max-w-full min-w-0 items-center gap-2 rounded-md border border-border bg-muted pl-2.5 pr-1 py-1 text-sm">
                  {isKeyword
                    ? <span className="wrap-anywhere">{rule.label}</span>
                    : <code className="font-mono text-xs wrap-anywhere whitespace-pre-wrap">{rule.label}</code>}
                  {canDelete && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon-xs"
                          variant="default"
                          className="bg-transparent hover:bg-background hover:text-destructive"
                          type="button"
                          aria-label={t("contentFilter.deleteLabel", { rule: rule.label })}
                          onClick={(event) => confirmDelete(rule, event.currentTarget)}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("common.delete")}</TooltipContent>
                    </Tooltip>
                  )}
                </li>
              ))}
            </ul>
          ) : !list.error && (
            <p role="status" className="text-sm text-muted-foreground">
              {t(searchText ? "contentFilter.noResults" : isKeyword ? "contentFilter.noKeywords" : "contentFilter.noRegexes")}
            </p>
          )}
          {keywordList && pagination && (
            <Pagination
              className="mt-4"
              pagination={pagination}
              disabled={list.isFetching}
              onChangePage={keywordList.onChangePage}
            />
          )}
        </section>
      </div>
      {contextHolder}
    </Tabs.Panel>
  );
}

export function ContentFilters({ permission }: CmsPageProps) {
  const t = useTranslations();
  const client = useQueryClient();
  const [activeTab, setActiveTab] = useState<ContentFilterKind>("keyword");
  const keywords = useCRUDPage({ queryKey: filterQueryKey("keyword"), services: keywordServices });
  const regexes = useQuery({
    queryKey: filterQueryKey("regex"),
    queryFn: ({ signal }) => getContentFilterRegexes({ signal }),
    enabled: activeTab === "regex",
  });
  return (
    <>
      <Header
        title={t("nav.contentFilters")}
        actions={(["keyword", "regex"] as const).map((kind) => (
          <ContentFilterCsvActions
            key={kind}
            kind={kind}
            active={kind === activeTab}
            canImport={permission.custom.includes(contentFilterActions[kind].create)}
            onImported={() => client.invalidateQueries({ queryKey: filterQueryKey(kind) })}
          />
        ))}
      />
      <CmsPageContent>
        <Tabs.Root
          value={activeTab}
          onValueChange={(value) => {
            if (value === "keyword" || value === "regex") setActiveTab(value);
          }}
        >
          <Tabs.List aria-label={t("nav.contentFilters")} className="mb-4 flex gap-3 border-b border-border">
            <Tabs.Tab value="keyword" className={tab}>{t("contentFilter.keywords")}</Tabs.Tab>
            <Tabs.Tab value="regex" className={tab}>{t("contentFilter.regexes")}</Tabs.Tab>
          </Tabs.List>
          <FilterPanel
            kind="keyword"
            rules={keywords.list?.items ?? []}
            permission={permission}
            list={{ isPending: keywords.loading, isFetching: keywords.fetching, error: keywords.error, refetch: keywords.refetch }}
            keywordList={keywords}
          />
          <FilterPanel kind="regex" rules={regexes.data ?? []} permission={permission} list={regexes} />
        </Tabs.Root>
      </CmsPageContent>
    </>
  );
}
