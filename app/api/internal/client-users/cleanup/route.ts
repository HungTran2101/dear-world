import { cleanupExpiredClients } from "@/lib/clientAccounts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  // Vercel gửi CRON_SECRET trong header Authorization khi gọi lịch theo đường dẫn.
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const deleted = await cleanupExpiredClients();
    console.log("Client account cleanup completed", { deleted });
    return Response.json({ deleted });
  } catch (error) {
    console.error("Client account cleanup failed", error instanceof Error ? error.name : undefined);
    return Response.json({ status: "failed" }, { status: 500 });
  }
}
