import { moderatePendingSubmissions } from "@/lib/omniModeration";
import { prisma } from "@/lib/prisma";
import { moderateSafeguardSubmissions } from "@/lib/safeguardModeration";

export const runtime = "nodejs";

export async function POST(request: Request, context: RouteContext<"/api/internal/moderation/[job]">) {
  const secret = process.env.CRON_SECRET;
  // Vercel gửi secret trong header Authorization khi gọi lịch theo đường dẫn.
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { job } = await context.params;
  if (job !== "omni" && job !== "safeguard") {
    return new Response("Not found", { status: 404 });
  }

  const isOmni = job === "omni";
  const enabled = isOmni ? process.env.OPENAI_MODERATION_ENABLED : process.env.GROQ_MODERATION_ENABLED;
  if (enabled !== "1") {
    console.log(`Moderation ${job}: disabled`);
    return Response.json({ status: "disabled" });
  }

  const apiKey = (isOmni ? process.env.OPENAI_API_KEY : process.env.GROQ_API_KEY)?.trim();
  if (!apiKey) {
    console.error(`Moderation ${job}: missing API key`);
    return Response.json({ status: "misconfigured" }, { status: 500 });
  }

  try {
    const result = isOmni
      ? await moderatePendingSubmissions(prisma, { apiKey })
      : await moderateSafeguardSubmissions(prisma, apiKey);

    if (result.kind === "failed") {
      console.error(`Moderation ${job}: ${result.reason}`);
      return Response.json({ status: "failed" }, { status: 502 });
    }

    console.log(`Moderation ${job}`, result);
    return Response.json(result);
  } catch (error) {
    console.error(`Moderation ${job}: job failed`, error instanceof Error ? error.name : undefined);
    return Response.json({ status: "failed" }, { status: 500 });
  }
}
