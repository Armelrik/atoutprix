import { NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/permissions";
import { apiError, privateHeaders } from "@/lib/http";
import { listRecentImports } from "@/server/services/imports";
export async function GET() {
  try {
    await requirePlatformPermission("imports:review");
    return NextResponse.json(await listRecentImports(), {
      headers: privateHeaders,
    });
  } catch (error) {
    return apiError(error);
  }
}
