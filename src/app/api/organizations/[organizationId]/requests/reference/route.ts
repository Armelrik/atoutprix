import { NextResponse } from "next/server";
import { apiError, limitSignedInUser, privateHeaders } from "@/lib/http";
import { requirePurchaseRequestsEnabled } from "@/features/purchase-requests/config";
import { purchaseReferenceData } from "@/server/services/procurement/purchase-requests";
export async function GET(
  request: Request,
  context: { params: Promise<{ organizationId: string }> },
) {
  try {
    requirePurchaseRequestsEnabled();
    await limitSignedInUser("requests:reference", 120);
    return NextResponse.json(
      await purchaseReferenceData(
        (await context.params).organizationId,
        Object.fromEntries(new URL(request.url).searchParams),
      ),
      { headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
