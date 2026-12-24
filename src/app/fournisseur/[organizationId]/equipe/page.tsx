import {
  supplierRoleLabel,
  supplierRoles,
} from "@/features/supplier-portal/schema";
import { supplierTeam } from "@/server/services/supplier-portal";
import { ActionForm } from "../../action-form";
import { invite, removeMember, revoke } from "../../actions";
import { SupplierFrame } from "../../frame";
import { guarded } from "../../guard";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Équipe fournisseur",
  robots: { index: false, follow: false },
};
const danger = "text-sm font-bold text-red-800 underline";
export default async function Page({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const data = await guarded(() => supplierTeam(organizationId));
  return (
    <SupplierFrame
      organizationId={organizationId}
      supplier={data}
      tab="/equipe"
    >
      <section className="tour-card space-y-4">
        <h2 className="text-xl font-semibold">Membres</h2>
        <ul className="divide-y divide-border">
          {data.members.map((m) => (
            <li
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <span className="min-w-0 break-words">
                <b>{m.email}</b>
                <span className="block text-sm text-muted-foreground">
                  {m.roles.map(supplierRoleLabel).join(", ")}
                  {!m.active && " · désactivé"}
                </span>
              </span>
              {m.self ? (
                <span className="text-sm">Vous</span>
              ) : (
                <details>
                  <summary className="cursor-pointer text-sm underline">
                    Retirer l’accès
                  </summary>
                  <div className="mt-2">
                    <ActionForm
                      action={removeMember}
                      hidden={{ organizationId, id: m.id }}
                      submit="Confirmer le retrait"
                      className={danger}
                    />
                  </div>
                </details>
              )}
            </li>
          ))}
          {data.invitations.map((i) => (
            <li
              key={i.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <span className="min-w-0 break-words">
                {i.email}
                <span className="block text-sm text-muted-foreground">
                  Invitation en attente
                </span>
              </span>
              <ActionForm
                action={revoke}
                hidden={{ organizationId, id: i.id }}
                submit="Annuler l’invitation"
                className={danger}
              />
            </li>
          ))}
        </ul>
      </section>
      <section className="tour-card">
        <h2 className="mb-4 text-xl font-semibold">Inviter une personne</h2>
        <ActionForm
          action={invite}
          hidden={{ organizationId }}
          submit="Envoyer l’invitation"
          clearOnDone
        >
          <label>
            Adresse e-mail
            <input name="email" type="email" required maxLength={254} />
          </label>
          <label>
            Rôle
            <select name="role" defaultValue="supplier:catalog">
              {supplierRoles.map((r) => (
                <option key={r} value={r}>
                  {supplierRoleLabel(r)}
                </option>
              ))}
            </select>
          </label>
        </ActionForm>
      </section>
    </SupplierFrame>
  );
}
