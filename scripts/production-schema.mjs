import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const projectRoot = new URL("../", import.meta.url);
const prismaPackageUrl = new URL(import.meta.resolve("prisma/package.json"));
const prismaPackage = JSON.parse(readFileSync(prismaPackageUrl, "utf8"));
const prismaCli = fileURLToPath(new URL(prismaPackage.bin.prisma, prismaPackageUrl));

function productionDatabase() {
  const { DATABASE_URL: databaseUrl } = dotenv.parse(
    readFileSync(new URL(".env.production", projectRoot)),
  );
  if (!databaseUrl) throw new Error("Set DATABASE_URL in .env.production.");

  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL in .env.production is not a valid URL.");
  }
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !url.hostname ||
    url.hostname.split(".")[0].endsWith("-pooler") ||
    url.pathname.length <= 1 ||
    url.searchParams.getAll("schema").length > 1 ||
    ["host", "hostaddr", "port", "dbname"].some((key) => url.searchParams.has(key))
  ) {
    throw new Error("Set DATABASE_URL in .env.production to a direct PostgreSQL URL with an explicit database.");
  }
  return url;
}

function runPrisma(databaseUrl, args) {
  // Dùng đúng URL trong file production dù terminal đang có DATABASE_URL của môi trường khác.
  const result = spawnSync(process.execPath, [prismaCli, ...args], {
    cwd: fileURLToPath(projectRoot),
    env: { ...process.env, NODE_ENV: "production", DATABASE_URL: databaseUrl },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  return result.status;
}

function schemaDiff(databaseUrl, sqlFile) {
  const args = [
    "migrate",
    "diff",
    "--from-config-datasource",
    "--to-schema",
    "prisma/schema",
    "--exit-code",
  ];
  if (sqlFile) args.push("--script", "--output", sqlFile);

  const status = runPrisma(databaseUrl, args);
  if (status === 0) return false;
  if (status === 2) return true;
  throw new Error("Prisma could not compare the production schema.");
}

async function confirmApply() {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    process.stdout.write("Type APPLY to update production, or press Enter to cancel. ");
    for await (const answer of prompt) return answer === "APPLY";
    return false;
  } finally {
    prompt.close();
  }
}

async function main() {
  const url = productionDatabase();
  const schema = url.searchParams.get("schema") || "public";
  const database = decodeURIComponent(url.pathname.slice(1));
  console.log("Production target " + url.host + "/" + database + " (" + schema + ")\n");

  const directory = mkdtempSync(join(tmpdir(), "dear-world-schema-"));
  const planFile = join(directory, "plan.sql");
  const currentFile = join(directory, "current.sql");
  const transactionFile = join(directory, "transaction.sql");
  try {
    if (!schemaDiff(url.href, planFile)) {
      console.log("Production already matches the Prisma schema.");
      return;
    }

    const sql = readFileSync(planFile, "utf8");
    console.log("\nReview this SQL against the app currently serving production.\n\n" + sql);
    // Lệnh transaction do Prisma sinh có thể kết thúc transaction bao ngoài.
    if (/^\s*(?:BEGIN|START\s+TRANSACTION|COMMIT|END|ROLLBACK|ABORT|PREPARE\s+TRANSACTION)\b/im.test(sql)) {
      throw new Error("This SQL controls its own transaction and needs a separate rollout.");
    }
    if (!(await confirmApply())) {
      console.log("Canceled.");
      return;
    }

    // Dừng nếu schema live hoặc schema trong checkout đổi trong lúc người dùng xem SQL.
    if (!schemaDiff(url.href, currentFile) || readFileSync(currentFile, "utf8") !== sql) {
      throw new Error("The schema diff changed. Run the command again to review the current SQL.");
    }
    const quotedSchema = '"' + schema.replaceAll('"', '""') + '"';
    writeFileSync(transactionFile, [
      "BEGIN;",
      "SET LOCAL lock_timeout = '5s';",
      "SET LOCAL search_path TO " + quotedSchema + ";",
      sql,
      "COMMIT;",
      "",
    ].join("\n"));
    if (runPrisma(url.href, ["db", "execute", "--file", transactionFile]) !== 0) {
      throw new Error("The production schema transaction failed.");
    }
    if (schemaDiff(url.href)) {
      throw new Error("Production still differs from the Prisma schema. Review the remaining diff before merging.");
    }
    console.log("Production schema now matches the Prisma schema.");
  } finally {
    rmSync(planFile, { force: true });
    rmSync(currentFile, { force: true });
    rmSync(transactionFile, { force: true });
    rmdirSync(directory);
  }
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
