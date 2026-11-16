import { NextResponse } from "next/server";
import {
  apiError,
  limitSignedInUser,
  privateHeaders,
  readLimitedJson,
  requireSameOrigin,
} from "@/lib/http";
import {
  listBuyers,
  setBuyerVerification,
} from "@/server/services/procurement/buyer-verification";
export async function GET(request: Request) {
  try {
    return NextResponse.json(
      await listBuyers(Object.fromEntries(new URL(request.url).searchParams)),
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    await limitSignedInUser("buyers:verify", 30);
    return NextResponse.json(
      await setBuyerVerification(await readLimitedJson(request)),
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
