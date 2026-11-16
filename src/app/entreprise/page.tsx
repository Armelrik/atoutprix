import Link from "next/link";
import { purchaseRequestsEnabled } from "@/features/purchase-requests/config";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { procurementEnabled } from "@/features/organizations/config";
import { currentUserId } from "@/lib/permissions";
import { OrganizationPanel } from "./panel";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Mes entreprises",
  robots: { index: false, follow: false },
};
export default async function EnterprisePage() {
  const enabled = procurementEnabled();
  const userId = enabled ? await currentUserId() : null;
  return (
    <DashboardShell active="account">
      <main id="contenu" className="workspace-content">
        <p className="text-sm font-semibold text-primary">
          Atoutprix Procurement
        </p>
        <h1 className="mt-2 text-3xl font-bold">Mes entreprises</h1>
        <p className="my-5 text-muted-foreground">
          Gérez votre équipe et les validations de dépenses de chaque
          entreprise.
        </p>
        {!enabled ? (
          <p>L’espace entreprise est en préparation.</p>
        ) : !userId ? (
          <Link href="/connexion" className="text-primary underline">
            Se connecter pour accéder aux entreprises
          </Link>
        ) : (
          <OrganizationPanel requestsEnabled={purchaseRequestsEnabled()} />
        )}
      </main>
    </DashboardShell>
  );
}
