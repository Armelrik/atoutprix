"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { AccessError, currentUserId } from "@/lib/permissions";
import { rateLimit } from "@/lib/rate-limit";
import { orderInput } from "@/features/orders/schema";
import { createOrder, OrderError } from "@/server/services/orders";

export interface OrderFormState {
  error: string;
  values: Record<string, string>;
}
const fieldErrors: Record<string, string> = {
  nom: "Indiquez votre nom.",
  telephone: "Indiquez un numéro de téléphone valide.",
  adresse: "Indiquez l’adresse ou le point de repère pour la livraison.",
};
export async function placeOrder(
  _: OrderFormState,
  form: FormData,
): Promise<OrderFormState> {
  const text = (key: string) => String(form.get(key) ?? "");
  const values = Object.fromEntries(
    ["nom", "telephone", "adresse", "note"].map((k) => [k, text(k)]),
  );
  let id: string;
  try {
    const userId = await currentUserId();
    if (!userId) throw new AccessError(401, "Connectez-vous pour commander.");
    if (!(await rateLimit(`orders:create:${userId}`, 10)))
      throw new OrderError("Trop d’essais. Réessayez dans une minute.");
    const parsed = orderInput.safeParse(Object.fromEntries(form));
    if (!parsed.success)
      return {
        values,
        error:
          fieldErrors[String(parsed.error.issues[0]?.path[0])] ??
          "Commande incomplète. Relancez la comparaison.",
      };
    id = (await createOrder(parsed.data)).id;
  } catch (error) {
    if (error instanceof OrderError) {
      // Affiche immédiatement le nouveau prix ou l'indisponibilité.
      refresh();
      return { values, error: error.message };
    }
    if (error instanceof AccessError) return { values, error: error.message };
    console.error("atoutprix.order_create", {
      kind: error instanceof Error ? error.name : "Unknown",
    });
    return {
      values,
      error:
        "La commande n’a pas pu être enregistrée. Réessayez dans un instant.",
    };
  }
  redirect(`/commandes/${id}?envoi=ok`);
}
