import { NextResponse } from "next/server";
import { accountAccess } from "@/lib/permissions/account";
import { apiError, privateHeaders } from "@/lib/http";
export async function GET() {
  try {
    return NextResponse.json(await accountAccess(), {
      headers: privateHeaders,
    });
  } catch (error) {
    return apiError(error);
  }
}
