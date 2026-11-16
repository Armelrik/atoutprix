import { NextResponse } from "next/server";
import {
  apiError,
  privateHeaders,
  readLimitedBody,
  limitSignedInUser,
  requireSameOrigin,
} from "@/lib/http";
import { requirePurchaseRequestsEnabled } from "@/features/purchase-requests/config";
import { MAX_NEEDS_CSV_BYTES } from "@/features/purchase-requests/csv";
import { importPurchaseCsv } from "@/server/services/procurement/purchase-requests";
export async function POST(
  request: Request,
  context: { params: Promise<{ organizationId: string }> },
) {
  try {
    requirePurchaseRequestsEnabled();
    requireSameOrigin(request);
    await limitSignedInUser("requests:csv", 20);
    return NextResponse.json(
      await importPurchaseCsv(
        (await context.params).organizationId,
        await readLimitedBody(request, MAX_NEEDS_CSV_BYTES),
      ),
      { headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
