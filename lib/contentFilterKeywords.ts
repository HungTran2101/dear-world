import "server-only";
import { normalizeKeyword } from "@/services/shared/content-filter";

type KeywordRule = { keyword: string; normalized: string };
type Terminal = { length: number; indexes: number[]; next?: Terminal };
type KeywordNode = {
  edges?: Map<string, number>;
  failure: number;
  output?: Terminal;
  terminal?: Terminal;
};

export type KeywordMatcher = (description: string) => string[];

const wordCharacter = /^[\p{L}\p{M}\p{N}_]$/u;

export function compileContentKeywords(rules: readonly KeywordRule[]): KeywordMatcher {
  const nodes: KeywordNode[] = [{ failure: 0 }];
  const keywords = rules.map(({ keyword }) => keyword);

  rules.forEach(({ normalized }, index) => {
    let state = 0;
    let length = 0;
    for (const character of normalized.replace(/\s+/g, " ")) {
      const edges = nodes[state].edges ??= new Map();
      let next = edges.get(character);
      if (next === undefined) {
        next = nodes.length;
        edges.set(character, next);
        nodes.push({ failure: 0 });
      }
      state = next;
      length++;
    }
    if (length > 0) {
      const terminal = nodes[state].terminal ??= { length, indexes: [] };
      terminal.indexes.push(index);
    }
  });

  // Duyệt theo độ sâu tăng dần để mỗi liên kết trỏ tới hậu tố đã được xử lý.
  const queue = [...(nodes[0].edges?.values() ?? [])];
  for (let index = 0; index < queue.length; index++) {
    const node = nodes[queue[index]];
    if (!node.edges) continue;
    for (const [character, child] of node.edges) {
      let fallback = node.failure;
      while (fallback && !nodes[fallback].edges?.has(character)) fallback = nodes[fallback].failure;
      const failure = nodes[fallback].edges?.get(character) ?? 0;
      const childNode = nodes[child];
      childNode.failure = failure;
      // Dùng liên kết tới nút kết thúc gần nhất thay vì sao chép các kết quả ở hậu tố.
      childNode.output = nodes[failure].terminal ?? nodes[failure].output;
      if (childNode.terminal) childNode.terminal.next = childNode.output;
      queue.push(child);
    }
  }

  return (description) => {
    if (!nodes[0].edges) return [];
    const text = Array.from(normalizeKeyword(description).replace(/\s+/g, " "));
    const matched = new Set<number>();
    let state = 0;

    for (let index = 0; index < text.length; index++) {
      const character = text[index];
      while (state && !nodes[state].edges?.has(character)) state = nodes[state].failure;
      state = nodes[state].edges?.get(character) ?? 0;

      const next = text[index + 1];
      let terminal = nodes[state].terminal ?? nodes[state].output;
      if (!terminal || (next && wordCharacter.test(next))) continue;
      while (terminal) {
        const previous = text[index - terminal.length];
        if (!previous || !wordCharacter.test(previous)) {
          for (const ruleIndex of terminal.indexes) matched.add(ruleIndex);
        }
        terminal = terminal.next;
      }
    }

    return [...matched].sort((a, b) => a - b).map((index) => keywords[index]);
  };
}
