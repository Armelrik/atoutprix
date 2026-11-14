import { NextResponse } from "next/server";
import { z } from "zod";
import {
  apiError,
  privateHeaders,
  readLimitedJson,
  requireSameOrigin,
} from "@/lib/http";
import { requireProcurementEnabled } from "@/features/organizations/config";
import { acceptInvitation } from "@/server/services/procurement/organizations";
export async function POST(request: Request) {
  try {
    requireProcurementEnabled();
    requireSameOrigin(request);
    const body = z
      .object({ id: z.uuid() })
      .strict()
      .parse(await readLimitedJson(request));
    return NextResponse.json(await acceptInvitation(body.id), {
      headers: privateHeaders,
    });
  } catch (e) {
    return apiError(e);
  }
}
