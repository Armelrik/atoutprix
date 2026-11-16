import { NextResponse } from "next/server";
import { z } from "zod";
import {
  apiError,
  privateHeaders,
  readLimitedJson,
  limitSignedInUser,
  requireSameOrigin,
} from "@/lib/http";
import { requirePurchaseRequestsEnabled } from "@/features/purchase-requests/config";
import {
  getPurchaseRequest,
  mutatePurchaseRequest,
} from "@/server/services/procurement/purchase-requests";
export const maxDuration = 120;
type Context = {
  params: Promise<{ organizationId: string; requestId: string }>;
};
export async function GET(request: Request, context: Context) {
  try {
    requirePurchaseRequestsEnabled();
    const { organizationId, requestId } = await context.params;
    const raw = new URL(request.url).searchParams.get("revision");
    const revision =
      raw === null
        ? undefined
        : z.coerce.number().int().nonnegative().parse(raw);
    return NextResponse.json(
      await getPurchaseRequest(organizationId, requestId, revision),
      { headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request, context: Context) {
  try {
    requirePurchaseRequestsEnabled();
    requireSameOrigin(request);
    await limitSignedInUser("requests:mutate", 60);
    const { organizationId, requestId } = await context.params;
    return NextResponse.json(
      await mutatePurchaseRequest(
        organizationId,
        requestId,
        await readLimitedJson(request, 256 * 1024),
      ),
      { headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
