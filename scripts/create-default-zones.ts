import "./load-env";
import { getDb } from "../src/lib/db";
import { countrySchema } from "../src/features/countries";
import {
  DEFAULT_ZONE_CODE,
  DEFAULT_ZONE_NAME,
  planDefaultZones,
} from "../src/features/countries/default-zones";

// Usage : node --import tsx scripts/create-default-zones.ts ADRESSE_ADMIN [--country=ML] [--apply]
// Sans --apply : aperçu en lecture seule.
const email = process.argv[2];
const apply = process.argv.includes("--apply");
const country = countrySchema.parse(
  process.argv.find((a) => a.startsWith("--country="))?.split("=")[1] ?? "ML",
);
if (!email || email.startsWith("--"))
  throw Error("Adresse du compte administrateur vérifié requise");

const db = getDb();
try {
  const actor = await db.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true },
  });
  if (!actor?.emailVerified) throw Error("Compte vérifié requis");
  const role = await db.platformUserRole.findFirst({
    where: {
      userId: actor.id,
      role: {
        platform: true,
        permissions: { some: { permission: { key: "catalog:publish" } } },
      },
    },
    select: { userId: true },
  });
  if (!role) throw Error("Permission catalogue requise");

  const result = await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(20261116, 1)`;
      const cities = await tx.city.findMany({
        where: { countryCode: country },
        select: {
          id: true,
          code: true,
          name: true,
          active: true,
          zones: { select: { code: true, active: true } },
        },
        orderBy: { name: "asc" },
      });
      const plan = planDefaultZones(cities);
      if (apply)
        for (const city of plan.create) {
          const zone = await tx.deliveryZone.create({
            data: {
              cityId: city.cityId,
              code: DEFAULT_ZONE_CODE,
              name: DEFAULT_ZONE_NAME,
              active: true,
            },
            select: { id: true },
          });
          await tx.auditLog.create({
            data: {
              actorId: actor.id,
              action: "commerce.default-zone.create",
              entityId: zone.id,
              metadata: {
                cityId: city.cityId,
                cityName: city.cityName,
                code: DEFAULT_ZONE_CODE,
                deliveryRulesCreated: false,
              },
            },
          });
        }
      return {
        country,
        apply,
        toCreate: plan.create.map((c) => c.cityName),
        alreadyPresent: plan.existing,
        deactivatedKept: plan.inactive,
        skipped: plan.skipped,
      };
    },
    { isolationLevel: "Serializable", timeout: 30000 },
  );
  console.log(JSON.stringify(result, null, 2));
} finally {
  await db.$disconnect();
}
