"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Buyer = {
  id: string;
  legalName: string;
  registrationNumber: string | null;
  createdAt: string;
  verifiedAt: string | null;
  activeMembers: number;
};
async function responseData<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Requête impossible");
  return data;
}
const date = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { dateStyle: "medium" });

export function BuyerVerificationPanel() {
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");

  const [filters, setFilters] = useState({ q: "", status: "pending" });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    fetch(`/api/admin/buyers?${new URLSearchParams(filters)}`)
      .then((r) => responseData<{ buyers: Buyer[]; truncated: boolean }>(r))
      .then((data) => {
        if (!active) return;
        setBuyers(data.buyers);
        setTruncated(data.truncated);
      })
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [filters, version]);

  async function decide(buyer: Buyer, verified: boolean) {
    setBusy(buyer.id);
    setError("");
    setMessage("");
    try {
      await responseData(
        await fetch("/api/admin/buyers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            organizationId: buyer.id,
            verified,
            expectedVerifiedAt: buyer.verifiedAt,
            note: notes[buyer.id] ?? "",
          }),
        }),
      );
      setMessage(
        `${buyer.legalName} : ${verified ? "vérifiée" : "vérification retirée"}.`,
      );
      setNotes((n) => ({ ...n, [buyer.id]: "" }));
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Décision impossible");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-6">
      <form
        className="flex flex-wrap items-end gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          setFilters({ q, status });
        }}
      >
        <label className="block">
          <span className="text-sm font-medium">Recherche</span>
          <input
            className="mt-1 block rounded-md border border-border bg-background p-2"
            value={q}
            maxLength={120}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">Statut</span>
          <select
            className="mt-1 block rounded-md border border-border bg-background p-2"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="pending">À vérifier</option>
            <option value="verified">Vérifiées</option>
            <option value="all">Toutes</option>
          </select>
        </label>
        <Button type="submit" variant="outline">
          Rechercher
        </Button>
      </form>
      {error && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 p-3 text-destructive"
        >
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {buyers.length === 0 ? (
        <p className="text-muted-foreground">Aucune entreprise.</p>
      ) : (
        <ul className="space-y-4">
          {buyers.map((b) => (
            <li key={b.id} className="rounded-xl border border-border p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">{b.legalName}</h2>
                <span
                  className={
                    b.verifiedAt
                      ? "rounded-full bg-primary/10 px-3 py-1 text-sm text-primary"
                      : "rounded-full bg-muted px-3 py-1 text-sm"
                  }
                >
                  {b.verifiedAt
                    ? `Vérifiée le ${date(b.verifiedAt)}`
                    : "À vérifier"}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Immatriculation : {b.registrationNumber ?? "non renseignée"} ·{" "}
                {b.activeMembers} membre(s) actif(s) · créée le{" "}
                {date(b.createdAt)}
              </p>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className="block min-w-64 flex-1">
                  <span className="text-sm font-medium">
                    Motif (pièces contrôlées, contact…)
                  </span>
                  <input
                    className="mt-1 block w-full rounded-md border border-border bg-background p-2"
                    value={notes[b.id] ?? ""}
                    maxLength={1000}
                    onChange={(e) =>
                      setNotes((n) => ({ ...n, [b.id]: e.target.value }))
                    }
                  />
                </label>
                <Button
                  disabled={
                    busy === b.id || (notes[b.id] ?? "").trim().length < 5
                  }
                  variant={b.verifiedAt ? "outline" : "default"}
                  onClick={() => decide(b, !b.verifiedAt)}
                >
                  {b.verifiedAt ? "Retirer la vérification" : "Vérifier"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {truncated && (
        <p className="text-sm text-muted-foreground">
          100 premières entreprises affichées : affinez la recherche.
        </p>
      )}
    </div>
  );
}
