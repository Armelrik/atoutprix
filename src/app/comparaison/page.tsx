import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ordersEnabled } from "@/features/orders/config";
import { ComparisonWorkspace } from "./workspace";
export const dynamic = "force-dynamic";
export const metadata = { title: "Comparer les offres" };
export default function ComparisonPage() {
  return (
    <DashboardShell active="comparison">
      <main id="contenu" className="workspace-content">
        <p className="workspace-eyebrow">Décidez en toute clarté</p>
        <h1 className="workspace-title">Votre prochain achat, au bon prix.</h1>
        <p className="mt-3 mb-8 text-sm text-muted-foreground">
          Une même référence. Des offres comparées, taxes et livraison
          comprises.
        </p>
        <ComparisonWorkspace ordersOpen={ordersEnabled()} />
      </main>
    </DashboardShell>
  );
}
