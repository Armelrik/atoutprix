import Link from "next/link";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import type { OrganizationPermission } from "@/features/organizations/roles";
const tabs = [
  ["", "Mes offres", "supplier:catalog:manage"],
  ["/import", "Importer un fichier", "supplier:catalog:manage"],
  ["/commandes", "Commandes à préparer", "supplier:logistics:manage"],
  ["/equipe", "Équipe", "supplier:members:manage"],
] as const;
export function SupplierFrame({
  organizationId,
  supplier,
  tab,
  children,
}: {
  organizationId: string;
  supplier: {
    name: string;
    status: string;
    can: (p: OrganizationPermission) => boolean;
  };
  tab: (typeof tabs)[number][0];
  children: React.ReactNode;
}) {
  return (
    <DashboardShell active="supplier">
      <main id="contenu" className="workspace-content space-y-5">
        <p className="workspace-eyebrow">Espace fournisseur</p>
        <h1 className="break-words">{supplier.name}</h1>
        {supplier.status === "PENDING" && (
          <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
            Votre compte attend l’approbation d’Atoutprix. Préparez vos offres :
            elles pourront être activées ensuite.
          </p>
        )}
        {["SUSPENDED", "REJECTED"].includes(supplier.status) && (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
            Votre compte est suspendu. Vos offres ne sont plus visibles et ne
            peuvent pas être modifiées. Contactez Atoutprix.
          </p>
        )}
        <nav aria-label="Espace fournisseur" className="flex flex-wrap gap-2">
          {tabs
            .filter(([, , permission]) => supplier.can(permission))
            .map(([path, label]) => (
              <Link
                key={path}
                href={`/fournisseur/${organizationId}${path}`}
                aria-current={tab === path ? "page" : undefined}
                className="rounded-full border border-border bg-white px-4 py-2 text-sm aria-[current=page]:bg-teal-900! aria-[current=page]:text-white"
              >
                {label}
              </Link>
            ))}
        </nav>
        {children}
      </main>
    </DashboardShell>
  );
}
