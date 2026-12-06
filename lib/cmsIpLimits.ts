import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { CLIENT_LIMITS } from "@/app/api/client/constant";
import { constants } from "@/app/api/constant";
import { prisma } from "@/lib/prisma";
import { normalizeIp } from "@/lib/submissionIp";
import type { CmsIpLimitRecord, IpLimitSource } from "@/services/cms/ip-limits/types";
import type { PaginatedResponse } from "@/services/shared/pagination";

type LimitRow = Omit<CmsIpLimitRecord, "blockedUntil" | "expiresAt" | "createdAt"> & {
  blockedUntil: Date;
  expiresAt: Date;
  createdAt: Date;
};

function activeWebsiteLimits(now: Date) {
  const { AUTH_IP_BLOCK_DURATION_MS, MAX_CREATED_ACCOUNTS_PER_IP, REGISTRATION_CREATION_WINDOW_MS } = CLIENT_LIMITS;
  const windowStart = new Date(now.getTime() - REGISTRATION_CREATION_WINDOW_MS);
  return Prisma.sql`
    SELECT split_part(l.key, ':', 2) AS id, l.ip, NULL::text AS username,
      restriction.reason, restriction.retry_at, l."expiresAt" AS expires_at,
      COALESCE(l."createdAt", history.first_attempt,
        l."blockedUntil" - (${AUTH_IP_BLOCK_DURATION_MS} * interval '1 millisecond')) AS created_at,
      l."createdAt" IS NULL AS estimated
    FROM client_auth_ip_limits l
    LEFT JOIN LATERAL (
      SELECT attempt + (${REGISTRATION_CREATION_WINDOW_MS} * interval '1 millisecond') AS retry_at
      FROM unnest(l."createdAccountsAt") AS attempts(attempt)
      WHERE l.key LIKE 'register:%' AND attempt > ${windowStart}::timestamp
      ORDER BY attempt DESC
      OFFSET ${MAX_CREATED_ACCOUNTS_PER_IP - 1}::bigint LIMIT 1
    ) quota ON true
    CROSS JOIN LATERAL (
      SELECT min(attempt) AS first_attempt
      FROM unnest(l."requestsAt" || l."createdAccountsAt" || l."attemptsAt") AS attempts(attempt)
    ) history
    CROSS JOIN LATERAL (VALUES
      (split_part(l.key, ':', 1), l."blockedUntil"),
      ('accountCreation', quota.retry_at)
    ) restriction(reason, retry_at)
    WHERE l.key ~ '^(login|register):[0-9a-f]{64}$'
      AND l."expiresAt" > ${now}::timestamp AND restriction.retry_at > ${now}::timestamp
  `;
}

function activeCmsLimits(now: Date) {
  const { CMS_LOGIN_RATE_LIMIT_WINDOW_MS, CMS_LOGIN_MAX_ATTEMPTS_PER_IP,
    CMS_LOGIN_MAX_ATTEMPTS_PER_IP_USERNAME } = constants;
  const windowStart = new Date(now.getTime() - CMS_LOGIN_RATE_LIMIT_WINDOW_MS);
  return Prisma.sql`
    SELECT split_part(l."ipKey", ':', 2) AS id, l.ip, l.username,
      CASE WHEN l.key = l."ipKey" THEN 'cmsIp' ELSE 'cmsUsername' END AS reason,
      quota.retry_at, l."expiresAt" AS expires_at,
      COALESCE(l."createdAt", history.first_attempt) AS created_at,
      l."createdAt" IS NULL AS estimated
    FROM cms_login_limits l
    CROSS JOIN LATERAL (
      SELECT attempt + (${CMS_LOGIN_RATE_LIMIT_WINDOW_MS} * interval '1 millisecond') AS retry_at
      FROM unnest(l."attemptsAt") AS attempts(attempt)
      WHERE attempt > ${windowStart}::timestamp
      ORDER BY attempt DESC
      OFFSET (CASE WHEN l.key = l."ipKey" THEN ${CMS_LOGIN_MAX_ATTEMPTS_PER_IP - 1}::bigint
        ELSE ${CMS_LOGIN_MAX_ATTEMPTS_PER_IP_USERNAME - 1}::bigint END) LIMIT 1
    ) quota
    CROSS JOIN LATERAL (
      SELECT min(attempt) AS first_attempt FROM unnest(l."attemptsAt") AS attempts(attempt)
    ) history
    WHERE l."ipKey" IS NOT NULL AND l."expiresAt" > ${now}::timestamp
  `;
}

export async function listCmsIpLimits(
  source: IpLimitSource,
  params: { page: number; pageSize: number; search: string },
  now = new Date(),
): Promise<PaginatedResponse<CmsIpLimitRecord>> {
  const { pageSize, search } = params;
  const normalizedIp = normalizeIp(search);
  const websiteHash = normalizedIp && source === "website"
    ? createHash("sha256").update(normalizedIp).digest("hex")
    : null;
  const matchIp = normalizedIp
    ? Prisma.sql`ip = ${normalizedIp}`
    : Prisma.sql`strpos(ip, lower(${search})) > 0`;
  const matchUsername = source === "cms"
    ? Prisma.sql`OR bool_or(strpos(username, lower(${search})) > 0)`
    : Prisma.empty;
  const matchHash = websiteHash ? Prisma.sql`OR id = ${websiteHash}` : Prisma.empty;
  const searchGroups = search
    ? Prisma.sql`HAVING bool_or(${matchIp}) ${matchUsername} ${matchHash}`
    : Prisma.empty;
  // Lọc theo cả nhóm để tìm theo username vẫn giữ đủ các giới hạn đang áp dụng cho IP.
  const grouped = Prisma.sql`
    SELECT id, max(ip) AS ip,
      array_agg(DISTINCT reason ORDER BY reason) AS reasons,
      array_remove(array_agg(DISTINCT username ORDER BY username), NULL) AS usernames,
      max(retry_at) AS "blockedUntil", max(expires_at) AS "expiresAt", min(created_at) AS "createdAt",
      COALESCE(min(created_at) FILTER (WHERE NOT estimated) = min(created_at), false) AS "createdAtExact"
    FROM (${source === "website" ? activeWebsiteLimits(now) : activeCmsLimits(now)}) active
    GROUP BY id ${searchGroups}
  `;
  return prisma.$transaction(async (tx) => {
    const [{ total }] = await tx.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total FROM (${grouped}) grouped
    `;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(params.page, totalPages);
    const rows = total ? await tx.$queryRaw<LimitRow[]>`
      SELECT * FROM (${grouped}) grouped
      ORDER BY "blockedUntil" DESC, id
      LIMIT ${pageSize}::bigint OFFSET ${(page - 1) * pageSize}::bigint
    ` : [];
    return {
      items: rows.map((row) => ({
        ...row,
        blockedUntil: row.blockedUntil.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
      })),
      metadata: { page, pageSize, total, totalPages },
    };
  }, { isolationLevel: "RepeatableRead" });
}
