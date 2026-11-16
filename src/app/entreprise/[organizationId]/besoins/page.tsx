import Link from "next/link";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { purchaseRequestsEnabled } from "@/features/purchase-requests/config";
import { quotesEnabled } from "@/features/quotes/config";
import { requireOrganizationPermission } from "@/lib/permissions/organization";
import { AccessError } from "@/lib/permissions";
import { PurchaseRequestsPanel } from "./panel";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Listes de besoins",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  let name: string | null = null,
    error = "Les listes de besoins sont en préparation.";
  if (purchaseRequestsEnabled()) {
    try {
      const context = await requireOrganizationPermission(
        organizationId,
        "requests:read",
      );
      name = context.member.organization.legalName;
    } catch (e) {
      if (!(e instanceof AccessError)) throw e;
      error = e.message;
    }
  }
  return (
    <DashboardShell active="account">
      <main id="contenu" className="workspace-content">
        <Link href="/entreprise" className="text-sm text-primary underline">
          Mes entreprises
        </Link>
        <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-primary">
          {name ?? "Atoutprix Procurement"}
        </p>
        <h1 className="mt-2 text-3xl font-bold">Listes de besoins</h1>
        <p className="my-5 text-muted-foreground">
          Préparez vos articles, précisez les caractéristiques puis examinez les
          produits proposés.
          {quotesEnabled() && name && (
            <>
              {" "}
              <Link
                href={`/entreprise/${organizationId}/devis`}
                className="text-primary underline"
              >
                Comparer les devis reçus
              </Link>
            </>
          )}
        </p>
        {name ? (
          <PurchaseRequestsPanel organizationId={organizationId} />
        ) : (
          <div>
            <p role="alert">{error}</p>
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
