import Link from "next/link";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { procurementEnabled } from "@/features/organizations/config";
import { requireOrganizationCreation } from "@/lib/permissions/organization";
import { AccessError } from "@/lib/permissions";
import { CreateOrganizationForm } from "./form";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Créer une entreprise",
  robots: { index: false, follow: false },
};
export default async function Page() {
  let allowed = false;
  if (procurementEnabled()) {
    try {
      await requireOrganizationCreation("ML");
      allowed = true;
    } catch (e) {
      if (!(e instanceof AccessError)) throw e;
    }
  }
  return (
    <DashboardShell active="admin">
      <main id="contenu" className="workspace-content">
        <Link href="/compte" className="text-primary underline">
          Mon compte
        </Link>
        <h1 className="my-5 text-3xl font-bold">Créer une entreprise</h1>
        {allowed ? (
          <CreateOrganizationForm />
        ) : (
          <p>
            Accès réservé aux opérateurs autorisés, après activation de l’espace
            entreprise.
          </p>
        )}
      </main>
    </DashboardShell>
  );
}
