import Link from "next/link";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { accountAccess } from "@/lib/permissions/account";
import { getDb } from "@/lib/db";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Administration",
  robots: { index: false, follow: false },
};
export default async function AdminPage() {
  const access = await accountAccess();
  const counts = access.canReviewImports
    ? await Promise.all([
        getDb().importBatch.count({ where: { status: "PREVIEW" } }),
        getDb().importBatch.count({ where: { status: "READY" } }),
        getDb().importBatch.count({ where: { status: "APPLIED" } }),
      ])
    : null;
  return (
    <DashboardShell active="admin" admin={access.canReviewImports}>
      <main id="contenu" className="workspace-content">
        <p className="mb-3 text-xs font-bold uppercase tracking-widest text-primary">
          Espace de gestion
        </p>
        <h1 className="text-3xl font-bold">Administration</h1>
        {access.canManageRequests && (
          <Link href="/admin/demandes" className="mr-5 text-primary underline">
            Demandes d’accès
          </Link>
        )}
        <Link
          href="/admin/entreprises"
          className="mt-4 inline-block text-primary underline"
        >
          Gestion des entreprises
        </Link>
        {counts ? (
          <>
            <div className="my-8 grid gap-4 sm:grid-cols-3">
              {["Lots à examiner", "Lots validés", "Lots publiés"].map(
                (label, i) => (
                  <div
                    key={label}
                    className="rounded-xl border border-border p-6"
                  >
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="mt-3 text-3xl font-bold">{counts[i]}</p>
                  </div>
                ),
              )}
            </div>
            <Link
              className="inline-block rounded-lg bg-primary px-5 py-3 font-semibold text-white"
              href="/admin/imports"
            >
              Gérer les imports CSV
            </Link>
            <Link
              href="/admin/catalogue"
              className="ml-4 inline-block py-3 font-semibold text-primary underline"
            >
              Consulter le catalogue
            </Link>
            <Link
              href="/admin/offres"
              className="ml-4 inline-block py-3 font-semibold text-primary underline"
            >
              Fournisseurs et offres
            </Link>
            <Link
              href="/admin/offres/import"
              className="ml-4 inline-block py-3 font-semibold text-primary underline"
            >
              Importer des offres
            </Link>
            <Link
              href="/admin/acheteurs"
              className="ml-4 inline-block py-3 font-semibold text-primary underline"
            >
              Vérifier les acheteurs
            </Link>
            <p className="mt-5 text-sm text-muted-foreground">
              {access.canPublishCatalog
                ? "Votre compte peut examiner les lots et publier le catalogue."
                : "Votre compte peut examiner les lots. La publication nécessite une autorisation distincte."}
            </p>
            <Link
              href="/compte"
              className="mt-6 inline-block text-sm text-primary underline"
            >
              Retour à mon compte
            </Link>
          </>
        ) : (
          <div className="mt-8 rounded-xl border border-border p-6">
            <h2 className="font-bold">Accès administrateur requis</h2>
            <p className="mt-2 text-sm">
              Cet espace est réservé aux comptes autorisés.
            </p>
            <Link
              href="/connexion"
              className="mt-4 inline-block text-primary underline"
            >
              Se connecter
            </Link>
          </div>
        )}
      </main>
    </DashboardShell>
  );
}
