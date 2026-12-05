import "server-only";
import { appendFile } from "node:fs/promises";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";

const MODEL = "omni-moderation-latest";
const ENDPOINT = "https://api.openai.com/v1/moderations";
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_PAYLOAD_BYTES = 8_000;
const pending = { status: "published", validity: "need_inspect", moderateState: "uncheck" } as const;
const emptyRequestBytes = Buffer.byteLength(JSON.stringify({ model: MODEL, input: [] }));

const responseSchema = z.object({
  id: z.string().min(1),
  model: z.string().min(1),
  results: z.array(z.object({
    flagged: z.boolean(),
    categories: z.record(z.string(), z.boolean().nullable()),
    category_scores: z.record(z.string(), z.number().min(0).max(1)),
    category_applied_input_types: z.record(z.string(), z.array(z.enum(["text", "image"]))),
  })),
});

async function requestModeration(input: string[], apiKey: string) {
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: MODEL, input }),
      redirect: "error",
      signal,
    });
    if (!response.ok) return { kind: "failed", reason: `Omni returned HTTP ${response.status}` } as const;

    const payload: unknown = await response.json();
    const parsed = responseSchema.safeParse(payload);
    if (!parsed.success || parsed.data.results.length !== input.length)
      return { kind: "failed", reason: "Unexpected Omni response" } as const;

    return { kind: "received", payload, results: parsed.data.results } as const;
  } catch (error) {
    const reason = signal.aborted
      ? "Omni request timed out"
      : error instanceof SyntaxError ? "Unexpected Omni response" : "Omni request failed";
    return { kind: "failed", reason } as const;
  }
}

export async function moderatePendingSubmissions(
  prisma: Pick<PrismaClient, "submission" | "$transaction">,
  { apiKey, logPath }: { apiKey: string; logPath?: string },
) {
  const rows = await prisma.submission.findMany({
    where: pending,
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
    // Mỗi chuỗi trong JSON tốn ít nhất hai dấu nháy và một dấu phẩy, trừ phần tử đầu.
    take: Math.floor(MAX_PAYLOAD_BYTES / 3),
    select: { id: true, description: true, updated_at: true },
  });
  if (rows.length === 0) return { kind: "empty" } as const;

  // Tính cả ký tự JSON phải escape để giới hạn đúng số byte thực gửi.
  const input: string[] = [];
  let bodyBytes = emptyRequestBytes;
  for (const { description } of rows) {
    bodyBytes += Buffer.byteLength(JSON.stringify(description)) + (input.length ? 1 : 0);
    if (bodyBytes > MAX_PAYLOAD_BYTES) break;
    input.push(description);
  }
  if (input.length === 0)
    return { kind: "failed", reason: "Oldest pending thought exceeds the Omni payload limit" } as const;

  const moderation = await requestModeration(input, apiKey);
  if (moderation.kind === "failed") return moderation;

  type Version = Pick<(typeof rows)[number], "id" | "updated_at">;
  const flagged = new Map<string, Version[]>();
  const clear: Version[] = [];
  moderation.results.forEach(({ flagged: isFlagged, categories }, index) => {
    const { id, updated_at } = rows[index];
    if (!isFlagged) {
      clear.push({ id, updated_at });
      return;
    }
    const reason = Object.keys(categories).filter((category) => categories[category] === true).join(", ");
    const group = flagged.get(reason) ?? [];
    group.push({ id, updated_at });
    flagged.set(reason, group);
  });

  let updated = 0;
  try {
    // Đối chiếu phiên bản đã gửi để không ghi đè quyết định CMS trong lúc chờ Omni.
    const updates = Array.from(flagged, ([reason, versions]) => prisma.submission.updateMany({
      where: { ...pending, OR: versions },
      data: {
        status: "unpublished",
        validity: "invalid",
        moderateState: "layer_2_checked",
        updatedBy: "Layer 2",
        ...(reason ? { rejectReason: reason } : {}),
      },
    }));
    if (clear.length) updates.push(prisma.submission.updateMany({
      where: { ...pending, OR: clear },
      data: { moderateState: "layer_2_checked", updatedBy: "Layer 2" },
    }));
    const outcomes = await prisma.$transaction(updates);
    updated = outcomes.reduce((total, outcome) => total + outcome.count, 0);
  } finally {
    if (logPath) {
      const entry = `\n## ${new Date().toISOString()}\n\nUpdated ${updated} of ${input.length} thoughts.\n\n\`\`\`json\n${JSON.stringify(moderation.payload, null, 2)}\n\`\`\`\n`;
      await appendFile(logPath, entry, "utf8").catch(() => {
        console.warn("Could not write the local Omni moderation log.");
      });
    }
  }

  return { kind: "complete", sent: input.length, updated } as const;
}
