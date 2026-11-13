import { NextResponse } from "next/server";
import {
  apiError,
  privateHeaders,
  readLimitedJson,
  requireSameOrigin,
} from "@/lib/http";
import { listCommerce, mutateCommerce } from "@/server/services/commerce";
export async function GET(request: Request) {
  try {
    return NextResponse.json(
      await listCommerce(Object.fromEntries(new URL(request.url).searchParams)),
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    return NextResponse.json(
      await mutateCommerce(await readLimitedJson(request)),
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
