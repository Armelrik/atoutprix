import Link from "next/link";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { accountAccess, hasAdminAccess } from "@/lib/permissions/account";
import { supplierPortalEnabled } from "@/features/supplier-portal/config";
import { SignOutButton } from "./sign-out";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Mon compte",
  robots: { index: false, follow: false },
};
export default async function AccountPage() {
  const access = await accountAccess();
  return (
    <DashboardShell active="account" admin={hasAdminAccess(access)}>
      <main id="contenu" className="workspace-content">
        <p className="mb-3 text-xs font-bold uppercase tracking-widest text-primary">
          Votre espace Atoutprix
        </p>
        <h1 className="text-3xl font-bold">Mon compte</h1>
        {!access.authenticated ? (
          <div className="mt-8 rounded-2xl border border-border p-6">
            <p>Connectez-vous pour accéder à votre espace.</p>
            <Link
              className="mt-4 inline-block text-primary underline"
              href="/connexion"
            >
              Se connecter par e-mail
            </Link>
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            <p className="text-muted-foreground">
              Votre connexion est active. Retrouvez les espaces auxquels votre
              compte est autorisé.
            </p>
            <div className="grid gap-5 md:grid-cols-2">
              <Link
                className="rounded-2xl border border-border p-6 hover:border-primary"
                href="/comparaison"
              >
                <h2 className="font-bold">Comparer les offres</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Choisissez votre destination et votre quantité.
                </p>
              </Link>
              {supplierPortalEnabled() && (
                <Link
                  className="rounded-2xl border border-border p-6 hover:border-primary"
                  href="/fournisseur"
                >
                  <h2 className="font-bold">Espace fournisseur</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Vos offres, votre stock et vos commandes à préparer.
                  </p>
                </Link>
              )}
              {access.canManageRequests && (
                <Link
                  className="rounded-2xl border border-border p-6 font-bold"
                  href="/admin/demandes"
                >
                  Demandes d’accès
                </Link>
              )}
              {hasAdminAccess(access) && (
                <Link
                  className="rounded-2xl border border-teal-200 bg-teal-50 p-6"
                  href="/admin"
                >
                  <h2 className="font-bold">Administration</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Tableau de bord et outils de gestion autorisés.
                  </p>
                </Link>
              )}
            </div>
            <Link
              href="/entreprise"
              className="inline-block text-primary underline"
            >
              Mes entreprises et approbations
            </Link>
            <SignOutButton />
          </div>
        )}
      </main>
    </DashboardShell>
  );
}
