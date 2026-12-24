import "server-only";
import { createTransport } from "nodemailer";
import { authConfigured } from "@/lib/auth/options";

/** Courriels de service. Les échecs sont journalisés, jamais propagés :
 * à appeler dans `after()`, une fois l'opération enregistrée. */
export async function sendServiceMails(
  event: string,
  mails: { to: string; subject: string; text: string }[],
) {
  if (!authConfigured() || !mails.length) return;
  const transport = createTransport({
    url: process.env.EMAIL_SERVER!,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
  });
  const results = await Promise.allSettled(
    mails.map((mail) =>
      transport.sendMail({
        ...mail,
        from: process.env.EMAIL_FROM,
        disableFileAccess: true,
        disableUrlAccess: true,
      }),
    ),
  );
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed) console.error("atoutprix.service_mail", { event, failed });
}
