import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ComparisonWorkspace } from "./workspace";
export const metadata = { title: "Comparer les offres" };
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export default async function ComparisonPage({
  searchParams,
}: {
  searchParams: Promise<{ variante?: string | string[] }>;
}) {
  const { variante } = await searchParams;
  const initialVariantId =
    typeof variante === "string" && uuid.test(variante) ? variante : undefined;
  return (
    <DashboardShell active="comparison">
      <main id="contenu" className="workspace-content">
        <p className="workspace-eyebrow">Décidez en toute clarté</p>
        <h1 className="workspace-title">Votre prochain achat, au bon prix.</h1>
        <p className="mt-3 mb-8 text-sm text-muted-foreground">
          Une même référence. Des offres comparées, taxes et livraison
          comprises.
        </p>
        <ComparisonWorkspace initialVariantId={initialVariantId} />
      </main>
    </DashboardShell>
  );
}
