import { join } from "node:path";
import dotenv from "dotenv";

const mode = process.env.NODE_ENV || "development";
dotenv.config({
  path: [`.env.${mode}.local`, ...(mode === "test" ? [] : [".env.local"]), `.env.${mode}`, ".env"],
  quiet: true,
});

async function main() {
  if (process.env.OPENAI_MODERATION_ENABLED !== "1") {
    console.log("Omni moderation is disabled.");
    return;
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const maxPayloadBytes = Number(process.env.OPENAI_MODERATION_MAX_PAYLOAD_BYTES?.trim() || 8_000);
  if (!apiKey || !Number.isInteger(maxPayloadBytes) || maxPayloadBytes < 4_000 || maxPayloadBytes > 32_000) {
    console.error(!apiKey
      ? "OPENAI_API_KEY is required when Omni moderation is enabled."
      : "OPENAI_MODERATION_MAX_PAYLOAD_BYTES must be an integer between 4000 and 32000.");
    process.exitCode = 1;
    return;
  }

  const logPath = mode === "development" && process.env.OPENAI_MODERATION_LOG_LOCAL === "1"
    ? join(process.cwd(), "omni-res-test.local.md")
    : undefined;
  const { moderatePendingSubmissions } = await import("../lib/omniModeration");
  const { prisma } = await import("../lib/prisma");
  try {
    const result = await moderatePendingSubmissions(prisma, { apiKey, maxPayloadBytes, logPath });
    if (result.kind === "empty") console.log("No thoughts are waiting for Omni moderation.");
    if (result.kind === "complete") {
      console.log(`Omni moderated ${result.sent} thoughts and updated ${result.updated}.`);
    }
    if (result.kind === "failed") {
      console.error(`${result.reason}. Pending thoughts will be retried on the next run.`);
      process.exitCode = 1;
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => {
  console.error("Omni moderation job failed. Check the job configuration and database connection.");
  process.exitCode = 1;
});
