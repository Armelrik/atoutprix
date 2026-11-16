import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AccessError, currentUserId } from "@/lib/permissions";
import { rateLimit } from "@/lib/rate-limit";
import {
  ImportConflictError,
  ImportValidationError,
} from "@/features/imports/errors";
import { CsvAnalysisError } from "@/features/imports/analyze";
export function apiError(error: unknown) {
  if (error instanceof RateLimitError)
    return NextResponse.json(
      { error: "Trop de requêtes. Réessayez dans une minute." },
      { status: 429, headers: { ...privateHeaders, "Retry-After": "60" } },
    );
  if (error instanceof RequestSizeError)
    return NextResponse.json(
      { error: "Requête trop volumineuse" },
      { status: 413, headers: privateHeaders },
    );
  if (error instanceof SyntaxError)
    return NextResponse.json(
      { error: "JSON invalide" },
      { status: 400, headers: privateHeaders },
    );
  if (error instanceof ImportConflictError)
    return NextResponse.json(
      { error: error.message },
      { status: 409, headers: privateHeaders },
    );
  if (error instanceof ImportValidationError)
    return NextResponse.json(
      { error: error.message },
      { status: 422, headers: privateHeaders },
    );
  if (error instanceof AccessError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  if (error instanceof ZodError)
    return NextResponse.json(
      {
        error: "Paramètres invalides",
        fields: error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 },
    );
  if (error instanceof CsvAnalysisError)
    return NextResponse.json({ error: error.message }, { status: 400 });
  // Ne jamais retourner un message Prisma, une URL de connexion ou une donnée fournisseur.
  console.error("Échec serveur Atoutprix", {
    kind: error instanceof Error ? error.name : "Unknown",
  });
  return NextResponse.json(
    { error: "Service temporairement indisponible" },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}
export function requireSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const expected = process.env.NEXTAUTH_URL
    ? new URL(process.env.NEXTAUTH_URL).origin
    : new URL(request.url).origin;
  if (origin !== expected)
    throw new AccessError(403, "Origine de la requête refusée");
}
export const privateHeaders = { "Cache-Control": "private, no-store" };

export async function readLimitedJson(
  request: Request,
  limit = 32_768,
): Promise<unknown> {
  return JSON.parse((await readLimitedBody(request, limit)).toString("utf8"));
}

export async function readLimitedBody(
  request: Request,
  limit: number,
): Promise<Buffer> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Corps JSON manquant");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new RequestSizeError();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
class RequestSizeError extends Error {}
class RateLimitError extends Error {}

/** Exige une session et limite les appels par utilisateur sur une fenêtre d'une minute. */
export async function limitSignedInUser(scope: string, limit: number) {
  const userId = await currentUserId();
  if (!userId) throw new AccessError(401, "Connexion requise");
  if (!(await rateLimit(`${scope}:${userId}`, limit)))
    throw new RateLimitError();
}
