import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ActionForm } from "@/app/fournisseur/action-form";
import { inviteAdmin } from "@/app/fournisseur/actions";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { supplierPortalEnabled } from "@/features/supplier-portal/config";
import { AccessError } from "@/lib/permissions";
import { listSuppliersForAdmin } from "@/server/services/supplier-portal";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Accès fournisseurs",
  robots: { index: false, follow: false },
};
const statuses: Record<string, string> = {
  PENDING: "En attente d’approbation",
  APPROVED: "Approuvé",
  SUSPENDED: "Suspendu",
  REJECTED: "Refusé",
};
export default async function Page() {
  if (!supplierPortalEnabled()) notFound();
  let suppliers: Awaited<ReturnType<typeof listSuppliersForAdmin>>;
  try {
    suppliers = await listSuppliersForAdmin();
  } catch (error) {
    if (error instanceof AccessError) redirect("/compte");
    throw error;
  }
  return (
    <DashboardShell active="admin" admin>
      <main id="contenu" className="workspace-content space-y-5">
        <Link
          href="/admin"
          className="text-sm font-semibold text-primary underline"
        >
          Administration
        </Link>
        <h1>Accès fournisseurs</h1>
        <p>
          Donnez à chaque fournisseur l’accès à ses offres et à ses commandes.
          Pour créer ou approuver un fournisseur, ouvrez{" "}
          <Link href="/admin/offres" className="text-primary underline">
            Fournisseurs et offres
          </Link>
          .
        </p>
        {!suppliers.length && (
          <p className="tour-card">Aucun fournisseur enregistré.</p>
        )}
        {suppliers.map((s) => (
          <article key={s.id} className="tour-card space-y-4 break-words">
            <div>
              <h2 className="text-xl font-semibold">{s.legalName}</h2>
              <p className="text-sm text-muted-foreground">
                {statuses[s.supplier?.status ?? ""]} · {s._count.offers} offre
                {s._count.offers > 1 ? "s" : ""}
              </p>
            </div>
            <ul className="text-sm leading-6">
              {s.members.map((m) => (
                <li key={m.id}>{m.user.email}</li>
              ))}
              {s.invitations
                .filter((i) => JSON.stringify(i.roleKeys).includes("supplier:"))
                .map((i) => (
                  <li key={i.id}>{i.email} · invitation en attente</li>
                ))}
            </ul>
            <ActionForm
              action={inviteAdmin}
              hidden={{ organizationId: s.id }}
              submit="Inviter l’administrateur"
              clearOnDone
            >
              <label>
                Adresse e-mail du fournisseur
                <input name="email" type="email" required maxLength={254} />
              </label>
            </ActionForm>
          </article>
        ))}
      </main>
    </DashboardShell>
  );
}
