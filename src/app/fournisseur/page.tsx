import Link from "next/link";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { supplierRoleLabel } from "@/features/supplier-portal/schema";
import { listMySuppliers } from "@/server/services/supplier-portal";
import { ActionForm } from "./action-form";
import { acceptInvitation } from "./actions";
import { guarded } from "./guard";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Espace fournisseur",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const { suppliers, invitations } = await guarded(listMySuppliers);
  return (
    <DashboardShell active="supplier">
      <main id="contenu" className="workspace-content space-y-5">
        <h1>Espace fournisseur</h1>
        {invitations.map((i) => (
          <section key={i.id} className="tour-card space-y-3">
            <h2 className="text-xl font-semibold">{i.name} vous invite</h2>
            <p>Rôle : {i.roles.map(supplierRoleLabel).join(", ")}</p>
            <ActionForm
              action={acceptInvitation}
              hidden={{ id: i.id }}
              submit="Accepter l’invitation"
            />
          </section>
        ))}
        {suppliers.map((s) => (
          <Link
            key={s.id}
            href={`/fournisseur/${s.id}`}
            className="tour-card block text-xl font-semibold hover:border-teal-600"
          >
            {s.legalName}
          </Link>
        ))}
        {!suppliers.length && !invitations.length && (
          <section className="tour-card">
            <h2 className="text-xl font-semibold">
              Aucun espace fournisseur pour ce compte
            </h2>
            <p className="my-4">
              Vous vendez des produits ? Présentez votre entreprise à Atoutprix.
            </p>
            <Link className="cta" href="/demande?profil=Fournisseur">
              Devenir fournisseur
            </Link>
          </section>
        )}
      </main>
    </DashboardShell>
  );
}
