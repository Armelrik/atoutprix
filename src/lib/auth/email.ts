import "server-only";
import { createTransport } from "nodemailer";
import { z } from "zod";
import type { SendVerificationRequestParams } from "next-auth/providers/email";
export async function sendVerificationRequest({
  identifier,
  url,
  provider,
}: SendVerificationRequestParams) {
  const to = z.email().max(254).parse(identifier);
  const parsed = new URL(url);
  if (!["https:", "http:"].includes(parsed.protocol))
    throw new Error("Lien de connexion invalide");
  if (typeof provider.server !== "string") throw new Error("URL SMTP requise");
  const transport = createTransport(provider.server);
  const result = await transport.sendMail({
    to,
    from: provider.from,
    subject: "Votre lien de connexion Atoutprix",
    text: `Connectez-vous à Atoutprix :\n\n${url}\n\nCe lien personnel est valable 15 minutes. Si vous n’avez pas demandé cette connexion, ignorez ce message.`,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  if (result.rejected?.length || result.pending?.length)
    throw new Error("Envoi de connexion refusé");
}
