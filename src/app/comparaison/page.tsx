import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Header } from "@/components/layout/header";
import { ordersEnabled } from "@/features/orders/config";
import { currentUserId } from "@/lib/permissions";
import { ComparisonWorkspace } from "./workspace";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Comparer les offres",
  description:
    "Comparez les offres disponibles au Mali sur leur total réel : produit, taxes et livraison comprises.",
  alternates: { canonical: "/comparaison" },
};
export default async function ComparisonPage() {
  const content = (
    <>
      <h1 className="workspace-title">Comparer les offres</h1>
      <p className="mt-3 mb-8 text-muted-foreground">
        Un produit, une destination, et le total à payer pour chaque offre,
        taxes et livraison comprises.
      </p>
      <ComparisonWorkspace ordersOpen={ordersEnabled()} />
    </>
  );
  // Le visiteur garde la navigation publique ; un compte connecté, son espace.
  return (await currentUserId()) ? (
    <DashboardShell active="comparison">
      <main id="contenu" className="workspace-content">
        {content}
      </main>
    </DashboardShell>
  ) : (
    <>
      <Header />
      <main id="contenu" className="site-container py-14">
        {content}
      </main>
    </>
  );
}
