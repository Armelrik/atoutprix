import { DashboardShell } from "@/components/layout/dashboard-shell";
import type { Prisma } from "@/generated/prisma/client";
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
  if (decision !== "retry") {
    const result = await db.accessRequest.updateMany({
      where: { id, status: "pending" },
      data: { status: decision, reviewer },
    });
    if (!result.count) redirect(path + "?envoi=traite");
  }
  if (decision !== "rejected") {
    const request = await db.accessRequest.findFirst({
      where: { id, status: "approved", invitedAt: null },
    });
    if (!request) redirect(path + "?envoi=traite");
    if (!(await rateLimit("invite:" + id, 1, 30)))
      redirect(path + "?envoi=attendre");
    try {
      if (!authConfigured() || !process.env.NEXTAUTH_URL) throw Error();
      const result = await createTransport(process.env.EMAIL_SERVER!).sendMail({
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
  revalidatePath("/admin");
  revalidatePath(path);
  redirect(path + "?envoi=" + decision);
}
const filters = [
  ["pending", "À examiner", { status: "pending" }],
  ["retry", "À envoyer", { status: "approved", invitedAt: null }],
  [
    "sent",
    "Invitations envoyées",
    { status: "approved", invitedAt: { not: null } },
  ],
  ["rejected", "Refusées", { status: "rejected" }],
  ["all", "Toutes", {}],
] as const;
const messages = new Map([
  ["approved", "Demande acceptée et invitation envoyée."],
  ["retry", "Invitation envoyée."],
  ["rejected", "Demande refusée."],
  ["traite", "Cette demande a déjà été traitée."],
  ["attendre", "Patientez 30 secondes avant de relancer l’envoi."],
  [
    "echec",
    "Demande acceptée, mais envoi non confirmé. Vérifiez le service d’envoi puis ouvrez « À envoyer » pour réessayer après 30 secondes.",
  ],
]);
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    await requirePlatformPermission("access-requests:review");
  } catch (e) {
    if (e instanceof AccessError) redirect("/compte");
    throw e;
  }
  const params = await searchParams;
  const [key, label, condition] =
    filters.find((f) => f[0] === params.etat) ?? filters[0];
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const notice = messages.get(String(params.envoi));
  const where: Prisma.AccessRequestWhereInput = {
    ...condition,
    ...(q
      ? {
          OR: ["name", "email", "company", "city", "profile", "phone"].map(
            (field) => ({
              [field]: {
                contains: q.replace(/[\\%_]/g, "\\$&"),
                mode: "insensitive",
              },
            }),
          ),
        }
      : {}),
  };
  const db = getDb();
  const count = await db.accessRequest.count({ where });
  const pages = Math.max(1, Math.ceil(count / 12));
  const page = Math.min(
    pages,
    Math.max(1, parseInt(String(params.page), 10) || 1),
  );
  const rows = await db.accessRequest.findMany({
    where,
    orderBy: [{ createdAt: key === "pending" ? "asc" : "desc" }, { id: "asc" }],
    take: 12,
    skip: 12 * (page - 1),
  });
  function url(etat: string, p = 1) {
    return path + "?" + new URLSearchParams({ etat, q, page: String(p) });
  }
  return (
    <DashboardShell active="admin" admin>
      <main id="contenu" className="workspace-content space-y-5">
        <Link href="/admin" className="text-sm font-bold text-primary">
          ← Administration
        </Link>
        <h1>Demandes d’accès</h1>
        {notice && (
          <p
            role="status"
            className="rounded-xl bg-amber-50 p-4 text-amber-950"
          >
            {notice}
          </p>
        )}
        <nav aria-label="État des demandes" className="flex flex-wrap gap-2">
          {filters.map(([id, text]) => (
            <Link
              className="rounded-full border border-border bg-white px-4 py-2 text-sm aria-[current=page]:bg-teal-900! aria-[current=page]:text-white"
              aria-current={key === id ? "page" : undefined}
              key={id}
              href={url(id)}
            >
              {text}
            </Link>
          ))}
        </nav>
        <form className="flex flex-wrap gap-2" action={path}>
          <input type="hidden" name="etat" value={key} />
          <input
            key={q}
            className="min-w-0 flex-1 rounded-xl border border-border bg-white p-3"
            type="search"
            aria-label="Rechercher une demande"
            name="q"
            maxLength={100}
            defaultValue={q}
            placeholder="Nom, entreprise, ville, profil…"
          />
          <button className="cta">Rechercher</button>
          {q && (
            <Link className="cta secondary" href={path + "?etat=" + key}>
              Effacer
            </Link>
          )}
        </form>
        <h2 className="font-semibold">
          {label} · {count}
        </h2>
        {!count && (
          <p className="tour-card">
            {q
              ? "Aucun résultat pour cette recherche."
              : "Aucun dossier dans cette rubrique."}
          </p>
        )}
        {rows.map((r) => (
          <article key={r.id} className="tour-card space-y-3 break-words">
            <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
              <span>
                {r.profile} · {r.city}
              </span>
              <span>
                Demande du{" "}
                {r.createdAt.toLocaleDateString("fr-FR", {
                  timeZone: "Africa/Bamako",
                })}
              </span>
            </div>
            <h3 className="text-xl font-semibold">
              {r.name} {r.company && " · " + r.company}
            </h3>
            <p>
              {r.email} · {r.phone}
            </p>
            {r.status === "rejected" ? (
              <p>Demande refusée</p>
            ) : r.invitedAt ? (
              <p className="text-primary">
                Invitation envoyée le{" "}
                {r.invitedAt.toLocaleDateString("fr-FR", {
                  timeZone: "Africa/Bamako",
                })}
              </p>
            ) : (
              <form
                className="flex flex-wrap items-start gap-3"
                action={decide}
              >
                <input type="hidden" name="id" value={r.id} />
                {r.status === "pending" ? (
                  <>
                    <button className="cta" name="decision" value="approved">
                      Accepter et inviter
                    </button>
                    <details>
                      <summary className="cta secondary">Refuser</summary>
                      <p className="my-2 text-sm">
                        Cette décision est définitive.
                      </p>
                      <button
                        className="font-bold text-red-800 underline"
                        name="decision"
                        value="rejected"
                      >
                        Confirmer le refus
                      </button>
                    </details>
                  </>
                ) : (
                  <button className="cta" name="decision" value="retry">
                    Réessayer l’invitation
                  </button>
                )}
              </form>
            )}
          </article>
        ))}
        {pages > 1 && (
          <nav aria-label="Pagination" className="flex justify-between gap-3">
            {page > 1 && <Link href={url(key, page - 1)}>← Précédent</Link>}
            <span>
              {page} / {pages}
            </span>
            {page < pages && <Link href={url(key, page + 1)}>Suivant →</Link>}
          </nav>
        )}
      </main>
    </DashboardShell>
  );
}
