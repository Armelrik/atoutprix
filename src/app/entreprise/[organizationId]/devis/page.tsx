import Link from "next/link";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { quotesEnabled } from "@/features/quotes/config";
import { requireOrganizationPermission } from "@/lib/permissions/organization";
import { AccessError } from "@/lib/permissions";
import { QuotesPanel } from "./panel";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Devis et comparaison",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<{ liste?: string }>;
}) {
  const { organizationId } = await params;
  const { liste } = await searchParams;
  let name: string | null = null,
    error = "Les devis sont en préparation.";
  if (quotesEnabled()) {
    try {
      const context = await requireOrganizationPermission(
        organizationId,
        "quotes:read",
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
        <Link
          href={`/entreprise/${organizationId}/besoins`}
          className="text-sm text-primary underline"
        >
          Listes de besoins
        </Link>
        <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-primary">
          {name ?? "Atoutprix Procurement"}
        </p>
        <h1 className="mt-2 text-3xl font-bold">Devis et comparaison</h1>
        <p className="my-5 max-w-3xl text-muted-foreground">
          Saisissez ou importez les devis reçus, associez chaque ligne à un
          besoin, puis figez un dossier explicable. Ces devis restent privés à
          votre entreprise.
        </p>
        {name ? (
          <QuotesPanel
            organizationId={organizationId}
            initialRequestId={liste}
          />
        ) : (
          <p role="alert">{error}</p>
        )}
      </main>
    </DashboardShell>
  );
}
