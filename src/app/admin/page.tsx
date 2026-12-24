import Link from "next/link";
import {
  ArrowUpRight,
  Inbox,
  ShoppingBag,
  Store,
  FileSpreadsheet,
  Boxes,
  Building2,
  ShieldCheck,
  Presentation,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { accountAccess, hasAdminAccess } from "@/lib/permissions/account";
import { getDb } from "@/lib/db";
import { supplierPortalEnabled } from "@/features/supplier-portal/config";
import { ordersEnabled } from "@/features/orders/config";
import { countOrdersToConfirm } from "@/server/services/orders";
import { procurementEnabled } from "@/features/organizations/config";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Administration",
  robots: { index: false, follow: false },
};

async function Activity() {
  const db = getDb();
  const [pending, retry, approved, rejected, events, profiles, activation] =
    await Promise.all([
      db.accessRequest.count({ where: { status: "pending" } }),
      db.accessRequest.count({
        where: { status: "approved", invitedAt: null },
      }),
      db.accessRequest.count({ where: { status: "approved" } }),
      db.accessRequest.count({ where: { status: "rejected" } }),
      db.visitCount.findMany(),
      db.accessRequest.groupBy({
        by: ["profile"],
        _count: { _all: true },
        orderBy: { profile: "asc" },
      }),
      db.$queryRaw<
        { verified: number }[]
      >`SELECT COUNT(*)::int AS verified FROM access_requests a JOIN users u ON a.email=u.email WHERE a.status='approved' AND a."invitedAt" IS NOT NULL AND u."emailVerified" IS NOT NULL AND u."createdAt" >= a."invitedAt"`,
    ]);
  const total = pending + approved + rejected;
  const n = (event: string) =>
    events.find((e) => e.event === event)?.count ?? 0;
  return (
    <>
      <section className="my-7 rounded-3xl bg-teal-950 p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <p className="text-sm text-teal-100">Demandes à examiner</p>
            <p className="mt-1 text-5xl font-semibold tabular-nums">
              {pending}
            </p>
          </div>
          <Link
            className="inline-flex items-center gap-2 rounded-xl bg-teal-100 px-5 py-3 font-semibold text-teal-950"
            href="/admin/demandes"
          >
            Ouvrir les demandes <ArrowUpRight size={18} />
          </Link>
        </div>
        <div className="mt-6 grid gap-4 border-t border-white/20 pt-5 sm:grid-cols-3">
          {[
            [retry, "Invitations à envoyer", "retry"],
            [approved - retry, "Invitations envoyées", "sent"],
            [rejected, "Demandes refusées", "rejected"],
          ].map(([value, label, key]) => (
            <Link
              className="text-sm text-teal-100 hover:underline"
              key={key}
              href={"/admin/demandes?etat=" + key}
            >
              <b className="mr-2 text-xl text-white">{value}</b>
              {label}
            </Link>
          ))}
        </div>
      </section>
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="tour-card">
          <h2 className="text-xl font-semibold">Activité du site</h2>
          <dl className="my-4 space-y-3">
            {[
              ["Vues de l’accueil", n("home")],
              ["Visites de la démo", n("demo")],
              ["Simulations terminées", n("finish")],
              ["Demandes reçues", total],
            ].map(([label, v]) => (
              <div
                key={label}
                className="flex justify-between gap-2 border-b border-border pb-2"
              >
                <dt>{label}</dt>
                <dd className="font-bold">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs leading-5 text-muted-foreground">
            Cumuls depuis l’ouverture. Une personne peut effectuer plusieurs
            visites et simulations.
          </p>
        </section>
        <section className="tour-card">
          <h2 className="text-xl font-semibold">Décisions et profils</h2>
          <p className="my-3 text-3xl font-semibold text-primary">
            {approved + rejected
              ? Math.round((100 * approved) / (approved + rejected)) + " %"
              : "—"}
          </p>
          <p className="mb-5 text-sm">
            Demandes acceptées sur {approved + rejected} décisions
          </p>
          <p className="mb-4 rounded-lg bg-muted p-3 text-sm">
            Comptes créés et vérifiés après invitation ·{" "}
            <b>
              {activation[0].verified} sur {approved - retry}
            </b>
            {approved > retry
              ? " (" +
                Math.round(
                  (100 * activation[0].verified) / (approved - retry),
                ) +
                " %)"
              : ""}
          </p>
          {profiles.map((p) => (
            <div key={p.profile} className="mt-3">
              <div className="flex justify-between text-sm">
                <span>{p.profile}</span>
                <b>{p._count._all}</b>
              </div>
              <progress
                className="h-2 w-full accent-teal-700"
                aria-label={p.profile}
                value={p._count._all}
                max={total || 1}
              />
            </div>
          ))}
          {!total && <p>Aucune demande reçue.</p>}
        </section>
      </div>
    </>
  );
}
async function Imports() {
  const groups = await getDb().importBatch.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  return (
    <section className="my-6 grid gap-3 sm:grid-cols-3">
      {[
        ["PREVIEW", "Lots à examiner"],
        ["READY", "Lots validés"],
        ["APPLIED", "Lots publiés"],
      ].map(([key, title]) => (
        <div key={key} className="tour-card">
          <b className="block text-3xl">
            {groups.find((g) => g.status === key)?._count._all ?? 0}
          </b>
          {title}
        </div>
      ))}
    </section>
  );
}
export default async function AdminPage() {
  const a = await accountAccess(),
    allowed = hasAdminAccess(a);
  const toConfirm = a.canManageOffers ? await countOrdersToConfirm() : 0;
  const modules = [
    {
      show: a.canManageOffers && ordersEnabled(),
      title: toConfirm ? `Commandes · ${toConfirm} à confirmer` : "Commandes",
      href: "commandes",
      icon: ShoppingBag,
      detail: "Appeler les clients, confirmer et suivre les livraisons.",
    },
    {
      show: a.canManageRequests,
      title: "Demandes d’accès",
      href: "demandes",
      icon: Inbox,
      detail: "Examiner les dossiers et retrouver les invitations.",
    },
    {
      show: a.canManageOrganizations && procurementEnabled(),
      title: "Entreprises",
      href: "entreprises",
      icon: Building2,
      detail: "Créer une entreprise et son premier accès.",
    },
    {
      show: a.canManageOrganizations,
      title: "Acheteurs",
      href: "acheteurs",
      icon: ShieldCheck,
      detail: "Vérifier les dossiers professionnels au Mali.",
    },
    {
      show: a.canManageOffers,
      title: "Fournisseurs et offres",
      href: "offres",
      icon: Store,
      detail: "Gérer les tarifs, les stocks et la livraison.",
    },
    {
      show: a.canManageOffers && supplierPortalEnabled(),
      title: "Accès fournisseurs",
      href: "fournisseurs",
      icon: ShieldCheck,
      detail: "Inviter un fournisseur à gérer ses propres offres.",
    },
    {
      show: a.canManageOffers,
      title: "Importer des offres",
      href: "offres/import",
      icon: FileSpreadsheet,
      detail: "Prévisualiser un tarif fournisseur CSV ou Excel.",
    },
    {
      show: a.canReviewImports,
      title: "Catalogue",
      href: "catalogue",
      icon: Boxes,
      detail: "Consulter les références et leurs variantes.",
    },
    {
      show: a.canReviewImports,
      title: "Imports catalogue",
      href: "imports",
      icon: FileSpreadsheet,
      detail: a.canPublishCatalog
        ? "Vérifier et publier les lots CSV ou Excel."
        : "Examiner les lots CSV ou Excel avant publication.",
    },
    {
      show: allowed,
      title: "Scénarios de démo",
      href: "demo",
      icon: Presentation,
      detail: "Préparer une comparaison et copier son lien.",
    },
  ];
  return (
    <DashboardShell active="admin" admin={allowed}>
      <main id="contenu" className="workspace-content">
        <p className="workspace-eyebrow">Espace de gestion</p>
        <h1>Administration</h1>
        {allowed ? (
          <>
            {a.canManageRequests && <Activity />}
            {a.canReviewImports && <Imports />}
            <h2 className="mb-4 mt-8 text-xl font-bold">Outils de gestion</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {modules
                .filter((m) => m.show)
                .map((m) => (
                  <Link
                    key={m.href}
                    href={"/admin/" + m.href}
                    className="group rounded-2xl border border-border bg-white p-5 hover:border-teal-600"
                  >
                    <div className="flex items-center gap-3">
                      <m.icon className="shrink-0 text-primary" size={20} />
                      <span className="grow font-semibold">{m.title}</span>
                      <ArrowUpRight size={16} />
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {m.detail}
                    </p>
                  </Link>
                ))}
            </div>
          </>
        ) : (
          <section className="tour-card mt-6">
            <h2 className="font-bold">Accès administrateur requis</h2>
            <p className="my-4">
              Cet espace est réservé aux comptes autorisés.
            </p>
            <Link
              className="cta"
              href={a.authenticated ? "/compte" : "/connexion"}
            >
              {a.authenticated ? "Mon compte" : "Se connecter"}
            </Link>
          </section>
        )}
      </main>
    </DashboardShell>
  );
}
