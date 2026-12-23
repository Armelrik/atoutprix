import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createTransport } from "nodemailer";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { requirePlatformPermission, AccessError } from "@/lib/permissions";
import { absoluteUrl } from "@/lib/site";
import { authConfigured } from "@/lib/auth/options";
import { rateLimit } from "@/lib/rate-limit";
export const dynamic = "force-dynamic";
export const metadata = { title: "Demandes d’accès", robots: { index: false } };
const path = "/admin/demandes";
async function decide(form: FormData) {
  "use server";
  const reviewer = await requirePlatformPermission("access-requests:review");
  const id = z.uuid().parse(form.get("id"));
  const decision = z
    .enum(["approved", "rejected", "retry"])
    .parse(form.get("decision"));
  const db = getDb();
  if (decision !== "retry")
    await db.accessRequest.updateMany({
      where: { id, status: "pending" },
      data: { status: decision, reviewer },
    });
  if (decision !== "rejected") {
    const request = await db.accessRequest.findFirst({
      where: { id, status: "approved", invitedAt: null },
    });
    if (request && (await rateLimit("invite:" + id, 1, 30))) {
      try {
        if (!authConfigured() || !process.env.NEXTAUTH_URL) throw Error();
        const result = await createTransport(
          process.env.EMAIL_SERVER!,
        ).sendMail({
          from: process.env.EMAIL_FROM,
          to: request.email,
          subject: "Votre accès Atoutprix est validé",
          text:
            "Votre demande est acceptée. Demandez votre lien de connexion personnel sur " +
            absoluteUrl("/connexion"),
          disableFileAccess: true,
          disableUrlAccess: true,
        });
        if (!result.accepted.length) throw Error();
        await db.accessRequest.update({
          where: { id },
          data: { invitedAt: new Date() },
        });
      } catch {
        redirect(path + "?envoi=echec");
      }
    }
  }
  revalidatePath(path);
  redirect(path);
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ envoi?: string }>;
}) {
  try {
    await requirePlatformPermission("access-requests:review");
  } catch (e) {
    if (e instanceof AccessError) redirect("/compte");
    throw e;
  }
  const db = getDb();
  const [rows, events, n] = await Promise.all([
    db.accessRequest.findMany({
      where: {
        OR: [{ status: "pending" }, { status: "approved", invitedAt: null }],
      },
      orderBy: { createdAt: "asc" },
    }),
    db.visitCount.findMany(),
    db.accessRequest.count(),
  ]);
  const count = (name: string) =>
    events.find((e) => e.event === name)?.count ?? 0;
  return (
    <main id="contenu" className="mx-auto max-w-4xl space-y-5 px-5 py-10">
      <Link href="/admin">← Administration</Link>
      <h1 className="text-3xl font-bold">Demandes d’accès</h1>
      <p>
        Accueil · {count("home")} vues / Démo · {count("demo")} visites /
        Simulations terminées · {count("finish")} / Demandes · {n}
      </p>
      {(await searchParams).envoi && (
        <p role="alert">
          Invitation non confirmée. Vérifiez le service d’envoi et réessayez
          après 30 secondes.
        </p>
      )}
      {!rows.length && <p>Aucune demande en attente.</p>}
      {rows.map((r) => (
        <form
          key={r.id}
          action={decide}
          className="tour-card space-y-3 break-words"
        >
          <input type="hidden" name="id" value={r.id} />
          <h2 className="font-bold">
            {r.name} · {r.profile} {r.company}
          </h2>
          <p>
            {r.city} · {r.email} · {r.phone}
          </p>
          {r.status === "pending" ? (
            <div className="flex flex-wrap gap-3">
              <button className="cta" name="decision" value="approved">
                Accepter et inviter
              </button>
              <button
                className="cta secondary"
                name="decision"
                value="rejected"
              >
                Refuser
              </button>
            </div>
          ) : (
            <button className="cta" name="decision" value="retry">
              Réessayer l’invitation
            </button>
          )}
        </form>
      ))}
    </main>
  );
}
