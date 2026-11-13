import NextAuth from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import { authConfigured, getAuthOptions } from "@/lib/auth/options";
import { apiError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
async function handler(
  request: NextRequest,
  context: { params: Promise<{ nextauth: string[] }> },
) {
  if (!authConfigured())
    return NextResponse.json(
      { error: "Le service de connexion n’est pas encore configuré." },
      { status: 503 },
    );
  try {
    if (request.method === "POST" && !(await rateLimit("auth:mutations", 60)))
      return NextResponse.json(
        { error: "Trop de demandes de connexion" },
        { status: 429 },
      );
    const params = await context.params;
    return await NextAuth(getAuthOptions())(request, { params });
  } catch (error) {
    return apiError(error);
  }
}
export { handler as GET, handler as POST };
