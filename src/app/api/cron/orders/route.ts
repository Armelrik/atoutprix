import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ordersEnabled } from "@/features/orders/config";
import { expireOrders } from "@/server/services/orders";
import { apiError, privateHeaders } from "@/lib/http";
export const dynamic = "force-dynamic";
// Appelé par Vercel Cron, qui transmet CRON_SECRET.
export async function GET(request: Request) {
  const expected = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  if (
    !process.env.CRON_SECRET ||
    given.length !== expected.length ||
    !timingSafeEqual(given, expected)
  )
    return NextResponse.json(
      { error: "Accès refusé" },
      { status: 401, headers: privateHeaders },
    );
  try {
    return NextResponse.json(
      { expired: ordersEnabled() ? await expireOrders() : 0 },
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
