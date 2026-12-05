import "server-only";
import { domainToASCII } from "node:url";
import { RE2JS, RE2Set } from "re2js";
import { parse } from "tldts";
import type { ContentFilterRegexMatch } from "@prisma/client";
import type { KeywordMatcher } from "@/lib/contentFilterKeywords";
import type { ContentMatches } from "@/services/shared/content-filter";

type RegexRule = { pattern: string; flags: string; matchMode: ContentFilterRegexMatch };
type CompiledRule = Omit<RegexRule, "flags"> & { order: number; regex: RE2JS };
type RegexGroup = { rules: CompiledRule[]; candidates?: RE2Set };

function regexFlags(flags: string) {
  return (flags.includes("i") ? RE2JS.CASE_INSENSITIVE : 0) |
    (flags.includes("m") ? RE2JS.MULTILINE : 0) |
    (flags.includes("s") ? RE2JS.DOTALL : 0);
}

export function compileContentRegex(pattern: string, flags: string) {
  return RE2JS.compile(pattern, regexFlags(flags));
}

export function compileContentRegexes(rules: readonly RegexRule[]): RegexGroup[] {
  const groups = new Map<number, CompiledRule[]>();
  rules.forEach(({ pattern, flags, matchMode }, order) => {
    const mask = regexFlags(flags);
    const rule = { pattern, matchMode, order, regex: RE2JS.compile(pattern, mask) };
    const group = groups.get(mask);
    if (group) group.push(rule);
    else groups.set(mask, [rule]);
  });

  return Array.from(groups, ([mask, rules]) => {
    if (rules.length < 2) return { rules };
    try {
      const candidates = new RE2Set(RE2Set.UNANCHORED, mask);
      for (const { pattern } of rules) candidates.add(pattern);
      candidates.compile();
      return { rules, candidates };
    } catch {
      // Nếu bộ máy gộp không biên dịch được, vẫn giữ các regex riêng đã biên dịch.
      return { rules };
    }
  });
}

function selectRegexRules(description: string, groups: RegexGroup[]) {
  const selected: CompiledRule[] = [];
  for (const group of groups) {
    if (group.candidates) {
      try {
        for (const index of group.candidates.match(description)) selected.push(group.rules[index]);
        continue;
      } catch {
        // Dùng regex riêng cho nhóm này đến khi nạp lại bộ lọc.
        group.candidates = undefined;
      }
    }
    for (const rule of group.rules) selected.push(rule);
  }
  return selected.sort((a, b) => a.order - b.order);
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
  matchKeywords: KeywordMatcher,
  regexGroups: RegexGroup[],
): ContentMatches {
  const matchedKeywords = matchKeywords(description);

  const fragments: { text: string; start: number; end: number }[] = [];
  for (const { regex, matchMode } of selectRegexRules(description, regexGroups)) {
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
