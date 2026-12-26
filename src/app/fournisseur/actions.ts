"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AccessError } from "@/lib/permissions";
import {
  acceptSupplierInvitation,
  inviteSupplierAdmin,
  inviteTeamMember,
  markOrderReady,
  removeTeamMember,
  revokeSupplierInvitation,
  SupplierPortalError,
  updateSupplierOffer,
} from "@/server/services/supplier-portal";

export interface PortalState {
  error: string;
  done: string;
}
// Les contrôles d'accès sont dans chaque service, jamais ici.
async function run(
  done: string,
  work: () => Promise<unknown>,
): Promise<PortalState> {
  try {
    await work();
  } catch (error) {
    if (error instanceof SupplierPortalError || error instanceof AccessError)
      return { error: error.message, done: "" };
    if (error instanceof z.ZodError)
      return {
        error: error.issues[0]?.message ?? "Saisie invalide.",
        done: "",
      };
    console.error("atoutprix.supplier_portal", {
      kind: error instanceof Error ? error.name : "Unknown",
    });
    return { error: "Enregistrement impossible. Réessayez.", done: "" };
  }
  refresh();
  return { error: "", done };
}
const text = (form: FormData, key: string) => String(form.get(key) ?? "");

export async function acceptInvitation(_: PortalState, form: FormData) {
  let organizationId = "";
  const state = await run("Invitation acceptée.", async () => {
    organizationId = await acceptSupplierInvitation(text(form, "id"));
  });
  if (!state.error) redirect(`/fournisseur/${organizationId}`);
  return state;
}
export async function saveOffer(_: PortalState, form: FormData) {
  return run("Offre enregistrée.", () =>
    updateSupplierOffer(text(form, "organizationId"), {
      id: text(form, "id"),
      expectedVersion: text(form, "version"),
      active: form.get("active") === "on",
      accessories: form.getAll("accessory"),
      onHand: text(form, "onHand").replace(/\s/g, "") || "vide",
      prices: form.getAll("price").map((id) => ({
        id: String(id),
        unitNet: text(form, `net-${id}`),
        validUntil: text(form, `until-${id}`) || null,
      })),
    }),
  );
}
export async function readyOrder(_: PortalState, form: FormData) {
  return run("Atoutprix est prévenu.", () =>
    markOrderReady(text(form, "organizationId"), text(form, "id")),
  );
}
export async function invite(_: PortalState, form: FormData) {
  return run("Invitation créée. Un e-mail part à cette adresse.", () =>
    inviteTeamMember(text(form, "organizationId"), {
      email: text(form, "email"),
      role: text(form, "role"),
    }),
  );
}
export async function inviteAdmin(_: PortalState, form: FormData) {
  return run("Invitation créée. Un e-mail part à cette adresse.", () =>
    inviteSupplierAdmin(text(form, "organizationId"), text(form, "email")),
  );
}
export async function revoke(_: PortalState, form: FormData) {
  return run("Invitation annulée.", () =>
    revokeSupplierInvitation(text(form, "organizationId"), text(form, "id")),
  );
}
export async function removeMember(_: PortalState, form: FormData) {
  return run("Accès retiré.", () =>
    removeTeamMember(text(form, "organizationId"), text(form, "id")),
  );
}
