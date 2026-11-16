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
  organizationWorkspace,
  mutateOrganization,
} from "@/server/services/procurement/organizations";
type Context = { params: Promise<{ organizationId: string }> };
export async function GET(_request: Request, context: Context) {
  try {
    requireProcurementEnabled();
    return NextResponse.json(
      await organizationWorkspace((await context.params).organizationId),
      { headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request, context: Context) {
  try {
    requireProcurementEnabled();
    requireSameOrigin(request);
    await limitSignedInUser("organizations:mutate", 60);
    return NextResponse.json(
      await mutateOrganization(
        (await context.params).organizationId,
        await readLimitedJson(request),
      ),
      { headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
