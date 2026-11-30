"use client";

import { useMutation } from "@tanstack/react-query";
import { Download, FileDown, FileUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { ErrorNotice, useCmsText } from "@/components/shared/Forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { getContentFilters, importContentFilters } from "@/services/cms/content-filters";
import {
  CONTENT_FILTER_CSV_MAX_BYTES,
  CONTENT_FILTER_CSV_MAX_ROWS,
  CONTENT_FILTER_CSV_MIME,
  serializeContentFilterCsv,
} from "@/services/cms/content-filters/csv";
import type {
  ContentFilterImportErrorBody,
  ContentFilterKind,
  ContentFilterList,
} from "@/services/cms/content-filters/types";
import { ApiError } from "@/services/shared/errors";

const headerButton = "max-md:size-9 max-md:px-0";

function downloadCsv(kind: ContentFilterKind, list?: ContentFilterList) {
  const name = kind === "keyword" ? "keywords" : "regexes";
  const blob = new Blob([serializeContentFilterCsv(kind, list)], {
    type: `${CONTENT_FILTER_CSV_MIME};charset=utf-8`,
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `content-filter-${name}${list ? "" : "-template"}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ContentFilterCsvActions({
  kind,
  active,
  canImport,
  onImported,
}: {
  kind: ContentFilterKind;
  active: boolean;
  canImport: boolean;
  onImported: () => Promise<unknown>;
}) {
  const t = useTranslations();
  const text = useCmsText();
  const fileId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const exportCsv = useMutation({
    mutationFn: () => getContentFilters(),
    onSuccess: (list) => downloadCsv(kind, list),
  });
  const upload = useMutation({
    mutationFn: (file: File) => importContentFilters(kind, file),
    onSuccess: async () => {
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await onImported();
    },
  });
  const result = upload.data;
  const fileError = file && (
    !file.name.toLowerCase().endsWith(".csv") ? "contentFilter.csv.errors.fileType"
      : file.size > CONTENT_FILTER_CSV_MAX_BYTES ? "contentFilter.csv.errors.fileSize"
        : null
  );
  const errorBody = upload.error instanceof ApiError
    ? upload.error.data as ContentFilterImportErrorBody | undefined
    : undefined;
  const rowErrors = Array.isArray(errorBody?.rowErrors) ? errorBody.rowErrors : [];

  if (!active) return null;

  return (
    <>
      <div className="min-w-0 max-md:max-w-36">
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            className={headerButton}
            title={t("contentFilter.csv.template")}
            onClick={() => downloadCsv(kind)}
          >
            <FileDown aria-hidden="true" />
            <span className="max-md:sr-only">{t("contentFilter.csv.template")}</span>
          </Button>
          {canImport && (
            <Button
              type="button"
              variant="outline"
              className={headerButton}
              title={t("contentFilter.csv.import")}
              disabled={upload.isPending}
              onClick={() => {
                setFile(null);
                upload.reset();
                setOpen(true);
              }}
            >
              <FileUp aria-hidden="true" />
              <span className="max-md:sr-only">{t("contentFilter.csv.import")}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            className={headerButton}
            title={t("contentFilter.csv.export")}
            loading={exportCsv.isPending}
            onClick={() => exportCsv.mutate()}
          >
            <Download aria-hidden="true" />
            <span className="max-md:sr-only">{t("contentFilter.csv.export")}</span>
          </Button>
        </div>
        {exportCsv.error && <ErrorNotice error={exportCsv.error} />}
      </div>
      {canImport && (
        <Modal
          open={open}
          title={t(kind === "keyword" ? "contentFilter.csv.keywordTitle" : "contentFilter.csv.regexTitle")}
          description={t(kind === "keyword" ? "contentFilter.csv.keywordHint" : "contentFilter.csv.regexHint")}
          closeLabel={t("common.close")}
          cancelText={t(result ? "common.close" : "common.cancel")}
          okText={t("contentFilter.csv.import")}
          closable={!upload.isPending}
          keyboard={!upload.isPending}
          maskClosable={!upload.isPending}
          confirmLoading={upload.isPending}
          cancelButtonProps={{ disabled: upload.isPending }}
          okButtonProps={{ disabled: !file || Boolean(fileError) }}
          onCancel={() => {
            if (!upload.isPending) setOpen(false);
          }}
          onOk={() => {
            if (file && !fileError && !upload.isPending) upload.mutate(file);
          }}
        >
          <div className="mt-3 grid gap-2">
            <FieldLabel htmlFor={fileId}>{t("contentFilter.csv.file")}</FieldLabel>
            <Input
              ref={fileInput}
              id={fileId}
              type="file"
              accept=".csv,text/csv"
              disabled={upload.isPending}
              aria-invalid={Boolean(fileError)}
              aria-describedby={fileError ? `${fileId}-hint ${fileId}-error` : `${fileId}-hint`}
              onChange={(event) => {
                setFile(event.currentTarget.files?.[0] ?? null);
                upload.reset();
              }}
            />
            <p id={`${fileId}-hint`} className="text-xs text-muted-foreground">
              {t("contentFilter.csv.fileHint", { maxRows: CONTENT_FILTER_CSV_MAX_ROWS[kind] })}
            </p>
            {fileError && <p id={`${fileId}-error`} role="alert" className="text-sm text-destructive">{text(fileError)}</p>}
          </div>
          <div role="status" className={result ? "mt-3 flex flex-wrap gap-2" : undefined}>
            {result && (
              <>
                <Badge color={result.added > 0 ? "success" : "default"}>
                  {t("contentFilter.csv.added", { count: result.added })}
                </Badge>
                <Badge color={result.skippedDuplicates > 0 ? "warning" : "default"}>
                  {t("contentFilter.csv.skippedDuplicates", { count: result.skippedDuplicates })}
                </Badge>
              </>
            )}
          </div>
          {upload.error && (
            <div className="mt-2">
              <ErrorNotice error={upload.error} />
            </div>
          )}
          {rowErrors.length > 0 && (
            <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm">
              {rowErrors.map(({ line, message }) => (
                <li key={line}>{t("contentFilter.csv.rowError", { line, message: text(message) })}</li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </>
  );
}
