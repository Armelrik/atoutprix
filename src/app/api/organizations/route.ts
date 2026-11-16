import { NextResponse } from "next/server";
import {
  apiError,
  privateHeaders,
  readLimitedJson,
  limitSignedInUser,
  requireSameOrigin,
} from "@/lib/http";
import { requireProcurementEnabled } from "@/features/organizations/config";
import {
  listMyOrganizations,
  createOrganization,
} from "@/server/services/procurement/organizations";
export async function GET() {
  try {
    requireProcurementEnabled();
    return NextResponse.json(await listMyOrganizations(), {
      headers: privateHeaders,
    });
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request) {
  try {
    requireProcurementEnabled();
    requireSameOrigin(request);
    await limitSignedInUser("organizations:create", 10);
    return NextResponse.json(
      await createOrganization(await readLimitedJson(request)),
      { status: 201, headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
