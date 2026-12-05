import type { ContentFilterKind, ContentFilterList } from "./types";

export const CONTENT_FILTER_CSV_MIME = "text/csv";
export const CONTENT_FILTER_CSV_MAX_BYTES = 1024 * 1024;
export const CONTENT_FILTER_CSV_MAX_ROWS = {
  keyword: 5000,
  regex: 1000,
} as const;
export const contentFilterCsvHeaders = {
  keyword: ["keyword"],
  regexTemplate: ["pattern", "flags"],
  regexExport: ["pattern", "flags", "matchMode"],
} as const;

function needsSpreadsheetEscape(value: string) {
  return /^[\t\r\n]/.test(value) || /^[=+\-@＝＋－＠]/u.test(value.trimStart());
}

function quoteCsvCell(value: string) {
  const safe = needsSpreadsheetEscape(value) ? `\t${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function decodeExportedRegexPattern(value: string) {
  const withoutEscape = value.slice(1);
  // File export thoát cả tab thật ở đầu pattern để khi nhập lại chỉ bỏ đúng một tab.
  return value.startsWith("\t") && needsSpreadsheetEscape(withoutEscape) ? withoutEscape : value;
}

export function serializeContentFilterCsv(kind: ContentFilterKind, list?: ContentFilterList) {
  const header = kind === "keyword"
    ? contentFilterCsvHeaders.keyword
    : list ? contentFilterCsvHeaders.regexExport : contentFilterCsvHeaders.regexTemplate;
  const rows = kind === "keyword"
    ? list?.keywords.map(({ keyword }) => [keyword])
    : list?.regexes.map(({ pattern, flags, matchMode }) => [pattern, flags, matchMode]);

  return `\uFEFF${[
    header.join(","),
    ...(rows ?? []).map((row) => row.map(quoteCsvCell).join(",")),
    "",
  ].join("\r\n")}`;
}
