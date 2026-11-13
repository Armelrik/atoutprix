import "./load-env";
import { createTransport } from "nodemailer";
const required = [
  "DATABASE_URL",
  "NEXTAUTH_URL",
  "NEXTAUTH_SECRET",
  "EMAIL_SERVER",
  "EMAIL_FROM",
];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error("Configuration manquante : " + missing.join(", "));
  process.exitCode = 1;
} else {
  const transport = createTransport(process.env.EMAIL_SERVER!, {
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    await transport.verify();
    console.log(
      "PASS SMTP : connexion et authentification acceptées. Aucun e-mail envoyé ; livraison à vérifier avec un lien de connexion.",
    );
  } catch (error) {
    console.error(
      "FAIL SMTP :",
      error instanceof Error ? error.name : "Erreur inconnue",
    );
    process.exitCode = 1;
  } finally {
    transport.close();
  }
}
