import { join } from "node:path";
import dotenv from "dotenv";

const mode = process.env.NODE_ENV || "development";
dotenv.config({
  path: [`.env.${mode}.local`, ...(mode === "test" ? [] : [".env.local"]), `.env.${mode}`, ".env"],
  quiet: true,
});

async function main() {
  if (process.env.GROQ_MODERATION_ENABLED !== "1") {
    console.log("Safeguard moderation is disabled.");
    return;
  }

  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    console.error("GROQ_API_KEY is required when Safeguard moderation is enabled.");
    process.exitCode = 1;
    return;
  }

  const logPath = mode === "development" && process.env.GROQ_MODERATION_LOG_LOCAL === "1"
    ? join(process.cwd(), "oss-res-test.local.md")
    : undefined;
  const { moderateSafeguardSubmissions } = await import("../lib/safeguardModeration");
  const { prisma } = await import("../lib/prisma");
  try {
    const result = await moderateSafeguardSubmissions(prisma, apiKey, logPath);
    if (result.oversized) {
      console.warn(`${result.oversized} thoughts exceed the Safeguard token budget and remain available for CMS review.`);
    }
    if (result.kind === "empty") console.log("No thoughts fit this Safeguard run.");
    if (result.kind === "complete") {
      console.log(`Safeguard sent ${result.sent} thoughts and updated ${result.updated}.`);
      if (result.deferred) {
        console.warn(`${result.deferred} thoughts without a usable verdict remain queued for the next run.`);
      }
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
  console.error("Safeguard moderation job failed. Check the job configuration and database connection.");
  process.exitCode = 1;
});
