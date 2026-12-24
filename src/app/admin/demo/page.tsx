import Link from "next/link";
import { redirect } from "next/navigation";
import { accountAccess, hasAdminAccess } from "@/lib/permissions/account";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Builder } from "./builder";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Scénarios de démo",
  robots: { index: false },
};
export default async function Page() {
  if (!hasAdminAccess(await accountAccess())) redirect("/compte");
  return (
    <DashboardShell active="admin" admin>
      <main id="contenu" className="workspace-content space-y-6">
        <Link href="/admin" className="text-primary">
          ← Administration
        </Link>
        <h1>Scénarios de démo</h1>
        <p>
          Préparez une visite entreprise. Le lien contient seulement la
          référence, la quantité et la destination. Les prix sont fictifs et le
          catalogue réel reste inchangé.
        </p>
        <Builder />
      </main>
    </DashboardShell>
  );
}
