import "server-only";
import { domainToASCII } from "node:url";
import { RE2JS } from "re2js";
import { parse } from "tldts";
import type { ContentFilterRegexMatch } from "@prisma/client";
import { normalizeKeyword, type ContentMatches } from "@/services/shared/content-filter";

export const contentFilterRevisionId = 1;

type KeywordRule = { keyword: string; normalized: string };
type CompiledRule = { regex: RE2JS; matchMode: ContentFilterRegexMatch };

export function compileContentRegex(pattern: string, flags: string) {
  return RE2JS.compile(pattern,
    (flags.includes("i") ? RE2JS.CASE_INSENSITIVE : 0) |
    (flags.includes("m") ? RE2JS.MULTILINE : 0) |
    (flags.includes("s") ? RE2JS.DOTALL : 0));
}

function isPublicDomain(hostname: string) {
  const normalized = hostname.replace(
    /[ \t]*(?:\[(?:\.|dot)\]|\((?:\.|dot)\))[ \t]*|[ \t]+(?:\.|dot)[ \t]+|[。．｡]/gi,
    ".",
  );
  const ascii = domainToASCII(normalized);
  if (!ascii) return false;
  const result = parse(ascii, { extractHostname: false });
  return Boolean(result.domain && result.isIcann);
}

export function matchContent(
  description: string,
  keywords: KeywordRule[],
  rules: CompiledRule[],
): ContentMatches {
  const normalized = normalizeKeyword(description);
  const matchedKeywords = keywords
    .filter(({ normalized: keyword }) => normalized.includes(keyword))
    .map(({ keyword }) => keyword);

  const fragments: { text: string; start: number; end: number }[] = [];
  for (const { regex, matchMode } of rules) {
    for (const result of regex.matchAll(description)) {
      if (!result[0] || result.index === undefined) continue;
      if (matchMode === "public_domain" &&
          (!result.groups?.host || !isPublicDomain(result.groups.host))) continue;
      const match = matchMode === "text" ? result[0] : result.groups?.fragment;
      if (!match?.trim()) continue;
      const text = matchMode === "text" ? match : match.replace(/[.,!?;:)\]}]+$/, "");
      if (!text) continue;
      const start = result.index + (matchMode === "text" ? 0 : result[0].length - match.length);
      fragments.push({ text, start, end: start + text.length });
    }
  }

  // Khi nhiều quy tắc khớp cùng một địa chỉ, ưu tiên đoạn đầy đủ thay vì tên miền nằm bên trong.
  fragments.sort((a, b) => a.start - b.start || b.end - a.end);
  let coveredUntil = -1;
  const matchedFragments = new Set<string>();
  for (const fragment of fragments) {
    if (fragment.end <= coveredUntil) continue;
    coveredUntil = fragment.end;
    matchedFragments.add(fragment.text);
  }
  return { matchedKeywords, matchedFragments: [...matchedFragments] };
}
