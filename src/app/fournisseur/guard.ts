import "server-only";
import { notFound, redirect } from "next/navigation";
import { AccessError } from "@/lib/permissions";
import { supplierPortalEnabled } from "@/features/supplier-portal/config";
/** Charge une page du portail, ou renvoie vers la connexion ou l'accueil fournisseur. */
export async function guarded<T>(load: () => Promise<T>): Promise<T> {
  if (!supplierPortalEnabled()) notFound();
  try {
    return await load();
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
    redirect(
      error.status === 401 ? "/connexion?suite=/fournisseur" : "/fournisseur",
    );
  }
}
