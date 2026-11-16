import { NextResponse } from "next/server";
import {
  apiError,
  limitSignedInUser,
  privateHeaders,
  readLimitedJson,
  requireSameOrigin,
} from "@/lib/http";
import {
  getQuoteWorkspace,
  mutateQuotes,
} from "@/server/services/procurement/quotes";
type Context = {
  params: Promise<{ organizationId: string; requestId: string }>;
};
export async function GET(_request: Request, context: Context) {
  try {
    const { organizationId, requestId } = await context.params;
    return NextResponse.json(
      await getQuoteWorkspace(organizationId, requestId),
      { headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    await limitSignedInUser("quotes:mutate", 60);
    const { organizationId, requestId } = await context.params;
    return NextResponse.json(
      await mutateQuotes(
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
