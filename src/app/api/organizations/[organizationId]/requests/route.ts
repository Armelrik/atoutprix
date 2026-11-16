import { NextResponse } from "next/server";
import {
  apiError,
  privateHeaders,
  readLimitedJson,
  limitSignedInUser,
  requireSameOrigin,
} from "@/lib/http";
import { requirePurchaseRequestsEnabled } from "@/features/purchase-requests/config";
import {
  createPurchaseRequest,
  listPurchaseRequests,
} from "@/server/services/procurement/purchase-requests";
export const maxDuration = 120;
type Context = { params: Promise<{ organizationId: string }> };
export async function GET(request: Request, context: Context) {
  try {
    requirePurchaseRequestsEnabled();
    return NextResponse.json(
      await listPurchaseRequests(
        (await context.params).organizationId,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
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
    await limitSignedInUser("requests:create", 20);
    return NextResponse.json(
      await createPurchaseRequest(
        (await context.params).organizationId,
        await readLimitedJson(request, 256 * 1024),
      ),
      { status: 201, headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
