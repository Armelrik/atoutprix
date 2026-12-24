import NextAuth from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import { authConfigured, getAuthOptions } from "@/lib/auth/options";
import { apiError } from "@/lib/http";
import { absoluteUrl } from "@/lib/site";
import { limitVisitor } from "@/lib/visitor-limit";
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
    const params = await context.params;
    if (
      request.method === "POST" &&
      !(await limitVisitor("auth:mutations", request.headers, 30))
    )
      return NextResponse.json(
        {
          error: "Trop de demandes de connexion",
          // Le client next-auth lit le motif dans cette adresse.
          ...(params.nextauth[0] === "signin"
            ? { url: absoluteUrl("/connexion?error=RateLimited") }
            : {}),
        },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    return await NextAuth(getAuthOptions())(request, { params });
  } catch (error) {
    return apiError(error);
  }
}
export { handler as GET, handler as POST };
