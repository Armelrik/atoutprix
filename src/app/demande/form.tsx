"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { requestAccess } from "./actions";
import { profiles, type Profile } from "../demo/data";
export function RequestForm({
  initial,
  available,
}: {
  initial: Profile;
  available: boolean;
}) {
  const [profile, set] = useState(initial);
  const [state, submit, pending] = useActionState(requestAccess, "");
  if (state === "ok")
    return (
      <div role="status" className="tour-card space-y-4">
        <h2 className="text-xl font-bold">Merci pour votre demande</h2>
        <p>
          Une seule demande est conservée par adresse. Après validation, vous
          recevrez une invitation par e-mail.
        </p>
        <Link className="cta" href="/demo">
          Explorer la démo
        </Link>
      </div>
    );
  return (
    <form action={submit} className="tour-card grid gap-5">
      <label>
        Profil
        <select
          name="profile"
          value={profile}
          onChange={(e) => set(e.target.value as Profile)}
        >
          {profiles.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      {profile !== "Particulier" && (
        <label>
          Entreprise
          <input
            name="company"
            required
            minLength={2}
            maxLength={100}
            autoComplete="organization"
          />
        </label>
      )}
      <label>
        Nom et prénom
        <input
          name="name"
          required
          minLength={2}
          maxLength={100}
          autoComplete="name"
        />
      </label>
      <label>
        Adresse e-mail
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          Téléphone / WhatsApp
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="+223 …"
            required
            minLength={8}
            maxLength={24}
          />
        </label>
        <label>
          Ville
          <input
            name="city"
            autoComplete="address-level2"
            required
            minLength={2}
            maxLength={100}
          />
        </label>
      </div>
      <p className="text-sm">
        Ces coordonnées servent à examiner votre demande et à vous contacter.
        Les droits professionnels sont vérifiés séparément.
      </p>
      {!available && (
        <p role="status">
          Les demandes seront disponibles après configuration de la base de
          données.
        </p>
      )}
      {state && <p role="alert">{state}</p>}
      <button disabled={!available || pending} className="cta">
        {pending ? "Envoi…" : "Envoyer ma demande"}
      </button>
    </form>
  );
}
