import type { ContentFilterRegexMatch } from "@prisma/client";
import type { InferType } from "yup";
import type { contentFilterKeywordSchema, contentFilterRegexSchema } from "@/services/schemas";

export type ContentFilterKeywordValues = InferType<typeof contentFilterKeywordSchema>;
export type ContentFilterRegexValues = InferType<typeof contentFilterRegexSchema>;

export interface ContentFilterKeyword {
  id: string;
  keyword: string;
  createdAt: string;
}

export interface ContentFilterRegex {
  id: string;
  pattern: string;
  flags: string;
  matchMode: ContentFilterRegexMatch;
  createdAt: string;
}

export interface ContentFilterList {
  keywords: ContentFilterKeyword[];
  regexes: ContentFilterRegex[];
}

export type ContentFilterKind = "keyword" | "regex";

export interface ContentFilterImportResult {
  added: number;
  skippedDuplicates: number;
}

export interface ContentFilterImportIssue {
  line: number;
  message: string;
}

export interface ContentFilterImportErrorBody {
  error: string;
  rowErrors?: ContentFilterImportIssue[];
}
