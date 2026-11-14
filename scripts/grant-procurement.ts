import "./load-env";
import { z } from "zod";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
const email = z.email().parse(process.argv[2]?.trim().toLowerCase());
const countryArg = process.argv
  .find((arg) => arg.startsWith("--country="))
  ?.split("=")[1];
const country = countryArg
  ? z
      .string()
      .regex(/^[A-Z]{2}$/)
      .parse(countryArg)
  : null;
const roleKey = country ? "platform:country-manager" : "platform:commercial";
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL requis");
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
try {
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true },
  });
  const role = await db.role.findUnique({
    where: { key: roleKey },
    select: { id: true, platform: true },
  });
  if (!user?.emailVerified || !role?.platform)
    throw new Error("Compte vérifié et migration Procurement requis");
  if (!process.argv.includes("--apply")) {
    console.log(
      `Prévisualisation : attribution de ${roleKey}${country ? ` pour ${country}` : ""}. Aucune modification. Ajouter --apply après validation de la cible.`,
    );
  } else {
    await db.$transaction(async (tx) => {
      await tx.platformUserRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        create: { userId: user.id, roleId: role.id },
        update: {},
      });
      if (country)
        await tx.platformCountryGrant.upsert({
          where: {
            userId_roleId_countryCode: {
              userId: user.id,
              roleId: role.id,
              countryCode: country,
            },
          },
          create: { userId: user.id, roleId: role.id, countryCode: country },
          update: {},
        });
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          entityId: user.id,
          action: "procurement.access.bootstrap",
          metadata: { method: "trusted-operator-cli", roleKey, country },
        },
      });
    });
    console.log("Attribution enregistrée et auditée.");
  }
} finally {
  await db.$disconnect();
}
