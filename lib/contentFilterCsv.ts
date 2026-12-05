import "server-only";
import { CsvError, parse } from "csv-parse/sync";
import { ValidationError } from "yup";
import { compileContentRegex } from "@/lib/contentFilterPatterns";
import {
  CONTENT_FILTER_CSV_MAX_BYTES,
  CONTENT_FILTER_CSV_MAX_ROWS,
  CONTENT_FILTER_CSV_MIME,
  contentFilterCsvHeaders,
  decodeExportedRegexPattern,
} from "@/services/cms/content-filters/csv";
import type { ContentFilterImportIssue, ContentFilterKind, ContentFilterRegex } from "@/services/cms/content-filters/types";
import { contentFilterKeywordSchema, contentFilterRegexSchema } from "@/services/schemas";
import { normalizeKeyword } from "@/services/shared/content-filter";

export class ContentFilterCsvError extends Error {
  constructor(
    message: string,
    public status: 413 | 422 = 422,
    public rowErrors?: ContentFilterImportIssue[],
  ) {
    super(message);
  }
}

const invalidRowsMessage = "contentFilter.csv.errors.invalidRows";
const malformedCsvMessage = "contentFilter.csv.errors.malformed";

export async function readContentFilterCsv(request: Request) {
  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== CONTENT_FILTER_CSV_MIME || !request.body)
    throw new ContentFilterCsvError("contentFilter.csv.errors.fileType");
  if (Number(request.headers.get("content-length")) > CONTENT_FILTER_CSV_MAX_BYTES)
    throw new ContentFilterCsvError("contentFilter.csv.errors.fileSize", 413);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      // Content-Length có thể vắng mặt, nên vẫn đếm số byte thực tế khi đọc file.
      if (size > CONTENT_FILTER_CSV_MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new ContentFilterCsvError("contentFilter.csv.errors.fileSize", 413);
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size));
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new ContentFilterCsvError("contentFilter.csv.errors.encoding");
  }
}

type CsvRow = { line: number; fields: string[] };

function readCsvRows(kind: ContentFilterKind, csv: string) {
  const rows: CsvRow[] = [];
  const maxRows = CONTENT_FILTER_CSV_MAX_ROWS[kind];
  let columnCount = 0;
  let hasMatchMode = false;
  const headers = kind === "keyword"
    ? [contentFilterCsvHeaders.keyword]
    : [contentFilterCsvHeaders.regexTemplate, contentFilterCsvHeaders.regexExport];

  try {
    parse(csv, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
      on_record(fields, { lines }) {
        if ((fields.length === 1 || fields.length === columnCount)
          && fields.every((field) => !field.trim())) return null;
        if (!columnCount) {
          const header = headers.find((columns) =>
            fields.length === columns.length && columns.every((column, index) => column === fields[index]));
          if (!header) throw new ContentFilterCsvError("contentFilter.csv.errors.header");
          columnCount = header.length;
          hasMatchMode = header === contentFilterCsvHeaders.regexExport;
          return null;
        }
        if (rows.length >= maxRows)
          throw new ContentFilterCsvError("contentFilter.csv.errors.rowLimit", 413);
        rows.push({ line: lines, fields });
        return null;
      },
    });
  } catch (error) {
    if (!(error instanceof CsvError)) throw error;
    const line = typeof error.lines === "number" ? error.lines : undefined;
    throw new ContentFilterCsvError(
      line ? invalidRowsMessage : malformedCsvMessage,
      422,
      line ? [{ line, message: malformedCsvMessage }] : undefined,
    );
  }

  if (!columnCount) throw new ContentFilterCsvError("contentFilter.csv.errors.header");
  if (!rows.length) throw new ContentFilterCsvError("contentFilter.csv.errors.empty");
  return { columnCount, hasMatchMode, rows };
}

function validateCsvRows<T>(
  rows: CsvRow[],
  columnCount: number,
  validate: (fields: string[]) => T,
) {
  const data: T[] = [];
  const rowErrors: ContentFilterImportIssue[] = [];
  for (const { line, fields } of rows) {
    if (fields.length !== columnCount) {
      rowErrors.push({ line, message: "contentFilter.csv.errors.columns" });
      continue;
    }
    if (fields.some((field) => field.includes("\0"))) {
      rowErrors.push({ line, message: "contentFilter.csv.errors.invalidCharacter" });
      continue;
    }
    try {
      data.push(validate(fields));
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      rowErrors.push({ line, message: error.message });
    }
  }
  if (rowErrors.length) throw new ContentFilterCsvError(invalidRowsMessage, 422, rowErrors);
  return data;
}

function readRegexRow(
  [pattern, flags, mode]: string[],
  hasMatchMode: boolean,
): Pick<ContentFilterRegex, "pattern" | "flags" | "matchMode"> {
  const matchMode = hasMatchMode ? mode : "text";
  if (matchMode !== "text" && matchMode !== "link" && matchMode !== "public_domain")
    throw new ValidationError("contentFilter.csv.errors.matchMode");

  const values = contentFilterRegexSchema.validateSync({
    pattern: hasMatchMode ? decodeExportedRegexPattern(pattern) : pattern,
    flags,
  });
  let groups: Record<string, number>;
  try {
    groups = compileContentRegex(values.pattern, values.flags).namedGroups();
  } catch {
    throw new ValidationError("contentFilter.errors.patternSyntax");
  }
  if (matchMode !== "text" && !Object.hasOwn(groups, "fragment"))
    throw new ValidationError("contentFilter.csv.errors.fragment");
  if (matchMode === "public_domain" && !Object.hasOwn(groups, "host"))
    throw new ValidationError("contentFilter.csv.errors.host");
  return { ...values, matchMode };
}

export function parseContentFilterCsv(kind: ContentFilterKind, csv: string) {
  const { columnCount, hasMatchMode, rows } = readCsvRows(kind, csv);
  if (kind === "keyword") {
    return {
      kind: "keyword" as const,
      data: validateCsvRows(rows, columnCount, ([value]) => {
        const { keyword } = contentFilterKeywordSchema.validateSync({ keyword: value });
        return { keyword, normalized: normalizeKeyword(keyword) };
      }),
    };
  }
  return {
    kind: "regex" as const,
    data: validateCsvRows(rows, columnCount, (fields) => readRegexRow(fields, hasMatchMode)),
  };
}
