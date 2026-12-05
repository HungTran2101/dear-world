import "server-only";

import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { ValidationError, type AnyObjectSchema, type InferType } from "yup";
import { ClientHttpError } from "@/lib/clientErrors";
import { Prisma } from "@prisma/client";

export class CmsHttpError extends Error {
  retryAt?: Date;

  constructor(
    public status: number,
    message: string,
    public fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

export function cmsJson(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function assertTrustedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expected = new URL(
    process.env.CMS_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || request.url,
  ).origin;
  if (!origin || origin !== expected || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new CmsHttpError(403, "errors.forbidden");
  }
}

export async function withCmsRequest(
  request: Request,
  action: () => Promise<Response>,
): Promise<Response> {
  try {
    // HEAD dùng chung GET; chỉ kiểm tra Origin trước các thao tác thay đổi dữ liệu.
    if (request.method === "POST" || request.method === "PATCH") assertTrustedOrigin(request);
    return await action();
  } catch (error) {
    // Để Next.js xử lý các tín hiệu điều hướng thay vì chuyển thành lỗi JSON 500.
    unstable_rethrow(error);
    return cmsError(error);
  }
}

export async function parseBody<S extends AnyObjectSchema>(
  request: Request,
  schema: S,
): Promise<InferType<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new CmsHttpError(400, "errors.invalidJson");
  }
  return schema.validate(body, { abortEarly: false, stripUnknown: true });
}

export function cmsError(error: unknown) {
  if (error instanceof ClientHttpError)
    return cmsJson({ error: `clientUser.errors.${error.code}` }, error.status);
  if (error instanceof CmsHttpError) {
    const response = cmsJson(
      {
        error: error.message,
        ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
      },
      error.status,
    );
    if (error.retryAt) {
      response.headers.set("Retry-After", String(Math.max(
        1, Math.ceil((error.retryAt.getTime() - Date.now()) / 1_000),
      )));
    }
    return response;
  }
  if (error instanceof ValidationError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.inner.length ? error.inner : [error]) {
      const key = issue.path || "root";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return cmsJson({ error: "errors.validation", fieldErrors }, 422);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return cmsJson({ error: "errors.duplicate" }, 409);
    if (error.code === "P2003") return cmsJson({ error: "errors.roleInUse" }, 409);
    if (error.code === "P2025") return cmsJson({ error: "errors.notFound" }, 404);
    if (error.code === "P2034") return cmsJson({ error: "errors.conflict" }, 409);
  }
  // Không gửi exception, truy vấn hoặc thông tin xác thực về trình duyệt.
  return cmsJson({ error: "errors.server" }, 500);
}
