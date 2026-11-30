import { ApiError } from "@/services/shared/errors";

export const INVALID_CONTENT = "invalid_content";

export interface ContentMatches {
  matchedKeywords: string[];
  matchedFragments: string[];
}

export function normalizeKeyword(value: string) {
  return value.trim().normalize("NFC").toLowerCase().normalize("NFC");
}

export function getInvalidContent(error: unknown) {
  if (!(error instanceof ApiError) || error.status !== 422) return null;
  const body = error.data;
  if (!body || typeof body !== "object" || !("code" in body) || body.code !== INVALID_CONTENT)
    return null;

  const matches = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  return [...new Set([
    ...matches("matchedKeywords" in body ? body.matchedKeywords : undefined),
    ...matches("matchedFragments" in body ? body.matchedFragments : undefined),
  ])];
}
