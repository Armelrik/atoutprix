import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Réseau du visiteur, d'après l'en-tête que Vercel écrit lui-même : une valeur
 * envoyée par le client est remplacée. X-Forwarded-For n'est jamais lu, car il
 * serait falsifiable derrière un autre hébergeur. En IPv6, un abonné dispose
 * d'un /64 entier : c'est donc le préfixe qui est compté.
 */
export function visitorNetwork(headers: Headers) {
  const ip =
    headers.get("x-vercel-forwarded-for")?.split(",")[0].trim().toLowerCase() ??
    "";
  const mapped = ip.replace(/^::ffff:(?=\d+\.)/, "");
  if (isIP(mapped) === 4) return mapped;
  if (isIP(ip) !== 6) return "inconnu";
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups =
    tail === undefined
      ? left
      : [
          ...left,
          ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill(
            "0",
          ),
          ...right,
        ];
  return (
    groups
      .slice(0, 4)
      .map((g) => parseInt(g, 16).toString(16))
      .join(":") + "::/64"
  );
}

/** Empreinte à clé : ni adresse IP ni e-mail en clair dans les compteurs. */
const pseudonym = (value: string) =>
  createHmac("sha256", process.env.NEXTAUTH_SECRET || "developpement")
    .update(value)
    .digest("hex")
    .slice(0, 32);

/** Un visiteur qui dépasse sa limite ne bloque que son propre réseau. */
export const limitVisitor = (
  scope: string,
  headers: Headers,
  limit: number,
  seconds?: number,
) =>
  rateLimit(`${scope}:${pseudonym(visitorNetwork(headers))}`, limit, seconds);

/** Liens de connexion : 5 par adresse e-mail et par quart d'heure. */
export const limitSignInEmail = (email: string) =>
  rateLimit(`auth:email:${pseudonym(email)}`, 5, 15 * 60);
