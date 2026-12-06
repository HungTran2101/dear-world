import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { constants } from "@/app/api/constant";
import { CmsHttpError } from "@/app/api/_handlers/http";
import { prisma } from "@/lib/prisma";
import { submissionClientIp } from "@/lib/submissionIp";

export function cmsLoginIp(request: Request) {
  const ip = submissionClientIp(request.headers, process.env.NODE_ENV === "production");
  if (!ip) throw new CmsHttpError(503, "errors.loginUnavailable");
  return ip;
}

function loginLimitKey(identifier: string) {
  return `rolling:${createHash("sha256").update(identifier).digest("hex")}`;
}

async function lockCmsLoginLimit(tx: Prisma.TransactionClient, key: string) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`cms-login:${key}`}, 0))`;
}

export async function clearCmsLoginIpLimits(hash: string) {
  const ipKey = `rolling:${hash}`;
  await prisma.$transaction(async (tx) => {
    // Mọi lượt đăng nhập đều giữ khóa IP trước khi đọc hoặc ghi các bộ đếm.
    await lockCmsLoginLimit(tx, ipKey);
    await tx.cmsLoginLimit.deleteMany({ where: { OR: [{ key: ipKey }, { ipKey }] } });
  }, { timeout: constants.CMS_LOGIN_TRANSACTION_TIMEOUT_MS });
}

export async function limitCmsLogin(request: Request, username?: string) {
  const ip = cmsLoginIp(request);
  const ipKey = loginLimitKey(`ip:${ip}`);
  const limits: { key: string; maximum: number; username: string | null }[] = [
    { key: ipKey, maximum: constants.CMS_LOGIN_MAX_ATTEMPTS_PER_IP, username: null },
  ];
  if (username) {
    const normalized = username.trim().toLowerCase();
    limits.push({
      key: loginLimitKey(`ip-user:${JSON.stringify([ip, normalized])}`),
      maximum: constants.CMS_LOGIN_MAX_ATTEMPTS_PER_IP_USERNAME,
      username: normalized,
    });
  }
  limits.sort((a, b) => a.key.localeCompare(b.key));

  await prisma.cmsLoginLimit.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  const retryAt = await prisma.$transaction(async (tx) => {
    // Khóa theo cùng thứ tự để các yêu cầu đồng thời không vượt hạn mức hoặc gây deadlock.
    for (const { key } of limits) await lockCmsLoginLimit(tx, key);
    const now = new Date();
    const windowStart = now.getTime() - constants.CMS_LOGIN_RATE_LIMIT_WINDOW_MS;
    const histories = [];
    let retryTime = 0;
    for (const { key, maximum, username } of limits) {
      const row = await tx.cmsLoginLimit.findUnique({ where: { key } });
      const identity = { ip, ipKey, username };
      if (row && !row.ipKey) {
        await tx.cmsLoginLimit.updateMany({ where: { key, ipKey: null }, data: identity });
      }
      const attemptsAt = (row?.attemptsAt ?? []).filter((date) => date.getTime() > windowStart);
      histories.push({ key, maximum, attemptsAt, identity });
      if (attemptsAt.length >= maximum) {
        // Chờ đến khi mọi phạm vi đều còn chỗ; mỗi lượt tự hết hạn sau 15 phút.
        const ordered = attemptsAt.map((date) => date.getTime()).sort((a, b) => a - b);
        retryTime = Math.max(retryTime,
          ordered[ordered.length - maximum] + constants.CMS_LOGIN_RATE_LIMIT_WINDOW_MS);
      }
    }
    // Yêu cầu bị từ chối không ghi thêm thời gian, tránh kéo dài thời gian chờ.
    if (retryTime) return new Date(retryTime);
    for (const { key, maximum, attemptsAt, identity } of histories) {
      const timestamps = [...attemptsAt, now].slice(-maximum);
      const state = {
        attemptsAt: timestamps,
        attempts: timestamps.length,
        expiresAt: new Date(now.getTime() + constants.CMS_LOGIN_RATE_LIMIT_WINDOW_MS),
      };
      await tx.cmsLoginLimit.upsert({
        where: { key },
        create: { key, ...state, ...identity, createdAt: now },
        update: state,
      });
    }
    return null;
  }, { timeout: constants.CMS_LOGIN_TRANSACTION_TIMEOUT_MS });
  if (retryAt) {
    const error = new CmsHttpError(429, "errors.rateLimited");
    error.retryAt = retryAt;
    throw error;
  }
}
