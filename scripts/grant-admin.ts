import "./load-env";
import { z } from "zod";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
const offers = process.argv.includes("--offers");
const publish = process.argv.includes("--publish");
const roleKey = offers
  ? "platform-offer-manager"
  : publish
    ? "platform-catalog-publisher"
    : "platform-import-reviewer";
const email = z.email().parse(process.argv[2]?.trim().toLowerCase());
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL requis");
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
try {
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true },
  });
  if (!user?.emailVerified)
    throw new Error(
      "Le compte doit exister et son e-mail doit être vérifié avant attribution.",
    );
  await db.$transaction(async (tx) => {
    const role = await tx.role.upsert({
      where: { key: roleKey },
      create: { key: roleKey, platform: true },
      update: {},
    });
    if (!role.platform) throw new Error("Périmètre du rôle incompatible");
    for (const key of offers
      ? ["offers:manage"]
      : publish
        ? ["imports:review", "catalog:publish"]
        : ["imports:review"]) {
      const permission = await tx.permission.upsert({
        where: { key },
        create: { key },
        update: {},
      });
      await tx.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: role.id, permissionId: permission.id },
        },
        create: { roleId: role.id, permissionId: permission.id },
        update: {},
      });
    }
    await tx.platformUserRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      create: { userId: user.id, roleId: role.id },
      update: {},
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: offers
          ? "access.bootstrap-offer-manager"
          : publish
            ? "access.bootstrap-catalog-publisher"
            : "access.bootstrap-import-reviewer",
        entityId: user.id,
        metadata: { method: "trusted-operator-cli", role: roleKey },
      },
    });
  });
  console.log(`Rôle ${roleKey} attribué au compte existant et audité.`);
} finally {
  await db.$disconnect();
}
