"use client";
import { useState, type FormEvent } from "react";
export function CreateOrganizationForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legalName: values.get("legalName"),
          registrationNumber: values.get("registrationNumber") || undefined,
          administratorEmail: values.get("administratorEmail"),
          countryCode: "ML",
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setFailed(false);
      setMessage(
        "Entreprise créée. Son administrateur peut la retrouver dans Mes entreprises. L’accès aux tarifs professionnels reste soumis à une vérification distincte.",
      );
      form.reset();
    } catch (e) {
      setFailed(true);
      setMessage(e instanceof Error ? e.message : "Création impossible");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      className="max-w-xl space-y-5 rounded-2xl border border-border p-6"
    >
      <p className="text-sm text-muted-foreground">
        Marché pilote : Mali. Utilisez les informations réelles d’une
        entreprise. L’administrateur désigné doit déjà posséder un compte dont
        l’adresse e-mail est vérifiée.
      </p>
      {[
        ["legalName", "Raison sociale", "text"],
        ["registrationNumber", "Immatriculation (facultative)", "text"],
        ["administratorEmail", "E-mail de l’administrateur", "email"],
      ].map(([name, label, type]) => (
        <label key={name} className="block text-sm font-medium">
          {label}
          <input
            name={name}
            type={type}
            required={name !== "registrationNumber"}
            maxLength={name === "administratorEmail" ? 254 : 160}
            className="mt-1 w-full rounded-lg border border-border p-2"
          />
        </label>
      ))}
      <button
        disabled={busy}
        className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50"
      >
        Créer l’entreprise
      </button>
      {message && <p role={failed ? "alert" : "status"}>{message}</p>}
    </form>
  );
}
