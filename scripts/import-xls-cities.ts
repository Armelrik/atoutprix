import "./load-env";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { getDb } from "../src/lib/db";

// Correspondance explicite des noms des bulletins : aucune zone de livraison déduite.
const names: Record<string, string> = {
  Bko: "Bamako",
  Bougouni: "Bougouni",
  Dioila: "Dioïla",
  Gao: "Gao",
  Kayes: "Kayes",
  Kidal: "Kidal",
  Koulikoro: "Koulikoro",
  Koutiala: "Koutiala",
  Menaka: "Ménaka",
  Mopti: "Mopti",
  Nioro: "Nioro",
  Segou: "Ségou",
  Sikasso: "Sikasso",
  Taoudeni: "Taoudéni",
  Tombouctou: "Tombouctou",
};
const inventory = JSON.parse(
  await readFile("data/reports/xls/inventory.json", "utf8"),
) as { file: string; sha256: string }[];
const cities = new Map<
  string,
  { name: string; code: string; sources: string[] }
>();
for (const source of inventory) {
  if (path.basename(source.file) !== source.file)
    throw Error("Chemin source invalide");
  const match = source.file
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/Result (\w+)21(?:-1)?\.xls$/);
  if (!match || !names[match[1]])
    throw Error("Ville source inconnue : " + source.file);
  const checksum = createHash("sha256")
    .update(await readFile(path.join("data/incoming", source.file)))
    .digest("hex");
  if (checksum !== source.sha256) throw Error("Empreinte source modifiée");
  const key = match[1],
    city = cities.get(key) ?? {
      name: names[key],
      code: key === "Bko" ? "BAMAKO" : key.toUpperCase(),
      sources: [],
    };
  city.sources.push(checksum);
  cities.set(key, city);
}
console.log(
  JSON.stringify({
    cities: [...cities.values()].map((c) => c.name),
    count: cities.size,
    apply: process.argv.includes("--apply"),
  }),
);
if (process.argv.includes("--apply")) {
  const db = getDb();
  try {
    const actor = await db.user.findUnique({
      where: { email: process.argv[2] },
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
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(20261114, 15)`;
        let created = 0,
          reused = 0;
        for (const city of cities.values()) {
          const existing = await tx.city.findMany({
            where: {
              countryCode: "ML",
              OR: [
                { code: city.code },
                { name: { equals: city.name, mode: "insensitive" } },
              ],
            },
            select: { id: true, active: true, name: true },
          });
          if (existing.length > 1) throw Error("Ville ambiguë : " + city.name);
          if (existing[0]) {
            if (!existing[0].active)
              throw Error("Ville désactivée à revoir : " + city.name);
            reused++;
            continue;
          }
          const row = await tx.city.create({
            data: {
              countryCode: "ML",
              code: city.code,
              name: city.name,
              active: true,
            },
            select: { id: true },
          });
          await tx.auditLog.create({
            data: {
              actorId: actor.id,
              action: "catalog.import-xls-city",
              entityId: row.id,
              metadata: {
                name: city.name,
                sourceHashes: city.sources,
                zonesCreated: false,
              },
            },
          });
          created++;
        }
        return { created, reused, zonesCreated: 0 };
      },
      { timeout: 30000 },
    );
    console.log(JSON.stringify(result));
  } finally {
    await db.$disconnect();
  }
}
