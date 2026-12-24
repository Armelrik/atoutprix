"use client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { OrderSelection } from "@/features/orders/schema";
import { placeOrder } from "./actions";

export function OrderForm({
  selection,
  total,
  orderKey,
}: {
  selection: OrderSelection;
  total: string;
  orderKey: string;
}) {
  const [state, action, pending] = useActionState(placeOrder, {
    error: "",
    values: {},
  });
  return (
    <form action={action} className="tour-card space-y-4">
      <h2 className="text-xl font-semibold">Vos coordonnées de livraison</h2>
      {Object.entries({ ...selection, total, cle: orderKey }).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label>
        Nom complet
        <input
          name="nom"
          autoComplete="name"
          required
          minLength={2}
          maxLength={100}
          defaultValue={state.values.nom}
        />
      </label>
      <label>
        Téléphone
        <input
          name="telephone"
          type="tel"
          autoComplete="tel"
          required
          maxLength={24}
          defaultValue={state.values.telephone}
        />
      </label>
      <label>
        Adresse ou point de repère
        <input
          name="adresse"
          autoComplete="street-address"
          required
          minLength={4}
          maxLength={300}
          defaultValue={state.values.adresse}
        />
      </label>
      <label>
        Précisions (facultatif)
        <textarea
          name="note"
          rows={3}
          maxLength={500}
          defaultValue={state.values.note}
        />
      </label>
      {state.error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 p-4 text-sm text-red-800"
        >
          {state.error}
        </p>
      )}
      <Button disabled={pending} className="w-full">
        {pending ? "Enregistrement…" : "Réserver cette offre"}
      </Button>
      <p className="text-xs leading-5 text-muted-foreground">
        Aucun paiement en ligne. Vos coordonnées servent uniquement à confirmer
        et livrer cette commande.
      </p>
    </form>
  );
}
