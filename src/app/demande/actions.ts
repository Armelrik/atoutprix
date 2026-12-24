"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb, databaseConfigured } from "@/lib/db";
import { limitVisitor } from "@/lib/visitor-limit";
import { profiles } from "../demo/data";

const field = z.string().trim().min(2).max(100);
const schema = z.object({
  name: field,
  email: z.email().max(254).toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{8,24}$/)
    .refine((v) => v.replace(/\D/g, "").length >= 8),
  city: field,
  profile: z.enum(profiles),
  company: field.nullable(),
});
export async function requestAccess(_: string, form: FormData) {
  const parsed = schema.safeParse({
    ...Object.fromEntries(form),
    company: form.get("company"),
  });
  if (
    !parsed.success ||
    (parsed.data.profile !== "Particulier" && !parsed.data.company)
  )
    return "Vérifiez les champs et indiquez au moins huit chiffres pour le téléphone.";
  try {
    if (!(await limitVisitor("access:submit", await headers(), 10, 600)))
      return "Trop de demandes. Réessayez dans dix minutes.";
    await getDb().accessRequest.createMany({
      data: [parsed.data],
      skipDuplicates: true,
    });
    return "ok";
  } catch {
    return "Enregistrement impossible pour le moment. Réessayez plus tard.";
  }
}
export async function countVisit(event: string) {
  if (!databaseConfigured() || !["home", "demo", "finish"].includes(event))
    return;
  try {
    if (await limitVisitor("visit", await headers(), 30))
      await getDb().visitCount.upsert({
        where: { event },
        create: { event, count: 1 },
        update: { count: { increment: 1 } },
      });
  } catch {
    /* La mesure est facultative. */
  }
}
