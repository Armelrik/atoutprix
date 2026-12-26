"use client";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { listCommerce } from "@/server/services/commerce";
import type { OfferInput } from "@/features/commerce/schema";
import { accessoryNames } from "@/features/commerce/accessories";
import { countries } from "@/features/countries";
import { Button } from "@/components/ui/button";
type Data = Awaited<ReturnType<typeof listCommerce>>;
const empty = (): OfferInput => ({
  kind: "offer",
  organizationId: "",
  variantId: "",
  supplierSku: "",
  active: false,
  onHand: 0,
  accessories: [],
  zoneId: "",
  fixedNet: "",
  perUnitNet: "",
  deliveryTaxRate: "",
  minDays: 0,
  maxDays: 0,
  prices: [
    {
      audience: "PUBLIC",
      minQuantity: 1,
      maxQuantity: null,
      unitNet: "",
      taxRate: "",
      validFrom: new Date().toISOString(),
      validUntil: null,
    },
  ],
});
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-2 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}
async function payload(response: Response) {
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      result.error +
        (result.fields
          ? " : " +
            result.fields
              .map(
                (f: { path: string; message: string }) =>
                  `${f.path} ${f.message}`,
              )
              .join(" ; ")
          : ""),
    );
  return result;
}
export function CommercePanel() {
  const [data, setData] = useState<Data | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [offer, setOffer] = useState<OfferInput>(empty),
    [q, setQ] = useState("");
  async function load(page = 1, search = q) {
    setData(
      await payload(
        await fetch(
          `/api/admin/commerce?${new URLSearchParams({ page: String(page), q: search })}`,
        ),
      ),
    );
  }
  useEffect(() => {
    let active = true;
    fetch("/api/admin/commerce")
      .then(payload)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Échec");
    } finally {
      setBusy(false);
    }
  }
  async function save(body: unknown) {
    await payload(
      await fetch("/api/admin/commerce", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
    await load(data?.page ?? 1);
    setNotice("Modification enregistrée et auditée.");
  }
  function form(event: FormEvent<HTMLFormElement>, kind: "supplier" | "zone") {
    event.preventDefault();
    const node = event.currentTarget;
    const values = Object.fromEntries(new FormData(node));
    void run(async () => {
      await save({
        ...values,
        kind,
        ...(kind === "supplier"
          ? { registrationNumber: values.registrationNumber || null }
          : {}),
      });
      node.reset();
    });
  }
  function set<K extends keyof OfferInput>(key: K, value: OfferInput[K]) {
    setOffer((o) => ({ ...o, [key]: value }));
  }
  if (!data)
    return (
      <div>
        {error ? <p role="alert">{error}</p> : <p role="status">Chargement…</p>}
        <Button variant="outline" onClick={() => run(() => load())}>
          Recharger
        </Button>
      </div>
    );
  return (
    <div className="space-y-8">
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-300 p-4 text-red-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-teal-50 p-4">
          {notice}
        </p>
      )}
      <fieldset disabled={busy} className="space-y-8 disabled:opacity-60">
        <section className="rounded-xl border border-border p-5">
          <h2 className="text-xl font-bold">1. Fournisseurs privés</h2>
          <form
            onSubmit={(e) => form(e, "supplier")}
            className="my-5 grid gap-4 md:grid-cols-3"
          >
            <Field label="Nom légal">
              <input name="legalName" required maxLength={160} />
            </Field>
            <Field label="Immatriculation (facultatif)">
              <input name="registrationNumber" maxLength={160} />
            </Field>
            <Field label="Pays">
              <select name="countryCode">
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Button>Créer un fournisseur à vérifier</Button>
          </form>
          {!data.suppliers.length && <p>Aucun fournisseur enregistré.</p>}
          <ul className="divide-y divide-border">
            {data.suppliers.map((s) => (
              <li className="flex flex-wrap items-center gap-3 py-3" key={s.id}>
                <span className="flex-1 font-medium">
                  {s.legalName} · {s.countryCode} ·{" "}
                  {
                    (
                      {
                        PENDING: "À vérifier",
                        APPROVED: "Approuvé",
                        SUSPENDED: "Suspendu",
                        REJECTED: "Refusé",
                      } as const
                    )[s.supplier!.status]
                  }
                </span>
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void run(() =>
                      save({
                        kind: "supplierStatus",
                        organizationId: s.id,
                        expectedStatus: s.supplier!.status,
                        status: f.get("status"),
                        note: f.get("note"),
                      }),
                    );
                  }}
                >
                  <select
                    name="status"
                    aria-label={`Statut de ${s.legalName}`}
                    defaultValue="APPROVED"
                  >
                    <option value="APPROVED">Approuver</option>
                    <option value="SUSPENDED">Suspendre</option>
                    <option value="REJECTED">Refuser</option>
                  </select>
                  <input
                    name="note"
                    aria-label={`Motif pour ${s.legalName}`}
                    placeholder="Motif de validation ou refus"
                    required
                    minLength={5}
                    maxLength={1000}
                  />
                  <Button variant="outline">Enregistrer</Button>
                </form>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-xl border border-border p-5">
          <h2 className="text-xl font-bold">2. Villes et zones desservies</h2>
          <form
            onSubmit={(e) => form(e, "zone")}
            className="my-5 grid gap-4 md:grid-cols-3"
          >
            <Field label="Pays">
              <select name="countryCode">
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            {[
              ["cityName", "Ville"],
              ["cityCode", "Code ville (lettres, chiffres, tirets)"],
              ["zoneName", "Zone de livraison"],
              ["zoneCode", "Code zone (lettres, chiffres, tirets)"],
            ].map(([name, label]) => (
              <Field key={name} label={label}>
                <input
                  name={name}
                  required
                  maxLength={name.endsWith("Code") ? 40 : 160}
                />
              </Field>
            ))}
            <Button>Ajouter la zone confirmée</Button>
          </form>
          <ul>
            {data.zones.map((z) => (
              <li key={z.id}>
                {z.city.countryCode} · {z.city.name} — {z.name}
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-xl border border-border p-5">
          <h2 className="text-xl font-bold">3. Tarifs, stock et livraison</h2>
          <p className="my-3 text-sm">
            Montants HT en XOF. Saisissez explicitement les taxes : 0.18
            signifie 18 %, 0 signifie sans taxe. Une offre correspond ici à une
            variante et une zone. Un produit non publié reste exclu de la
            comparaison publique.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => load(1, q));
            }}
            className="my-4 flex flex-wrap gap-3"
          >
            <Field label="Rechercher une référence catalogue">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                maxLength={120}
              />
            </Field>
            <Button variant="outline">Chercher</Button>
          </form>
          {!data.variants.length && (
            <p className="my-4 rounded-lg bg-muted p-4">
              Aucune variante en base. Vous pouvez préparer les fournisseurs et
              les zones maintenant. Les offres pourront être rattachées aux
              variantes après publication du catalogue.
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await save(offer);
                setOffer(empty());
              });
            }}
            className="space-y-5"
          >
            <h3 className="font-bold">
              {offer.id ? "Modifier l’offre" : "Nouvelle offre"}
            </h3>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Fournisseur">
                <select
                  required
                  value={offer.organizationId}
                  disabled={!!offer.id}
                  onChange={(e) => set("organizationId", e.target.value)}
                >
                  <option value="">Sélectionner</option>
                  {data.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.legalName}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Variante">
                <select
                  required
                  value={offer.variantId}
                  disabled={!!offer.id}
                  onChange={(e) => set("variantId", e.target.value)}
                >
                  <option value="">Sélectionner</option>
                  {offer.variantId &&
                    !data.variants.some((v) => v.id === offer.variantId) && (
                      <option value={offer.variantId}>
                        Référence de cette offre
                      </option>
                    )}
                  {data.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.product.name} — {v.label} ({v.packSize} × {v.unit})
                      {!v.product.active || !v.active ? " — non publiée" : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Référence fournisseur privée">
                <input
                  required
                  value={offer.supplierSku}
                  maxLength={160}
                  onChange={(e) => set("supplierSku", e.target.value)}
                />
              </Field>
              <Field label="Stock physique (réservations déduites automatiquement)">
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  value={offer.onHand}
                  onChange={(e) => set("onHand", Number(e.target.value))}
                />
              </Field>
              <fieldset className="md:col-span-2">
                <legend className="mb-2 text-sm font-medium">
                  Accessoires inclus dans le prix
                </legend>
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  {accessoryNames.map((name) => (
                    <label key={name} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4! shrink-0"
                        checked={offer.accessories?.includes(name) ?? false}
                        onChange={(e) =>
                          set("accessories", [
                            ...(offer.accessories ?? []).filter(
                              (a) => a !== name,
                            ),
                            ...(e.target.checked ? [name] : []),
                          ])
                        }
                      />
                      {name}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Field label="Zone de livraison">
                <select
                  required
                  value={offer.zoneId}
                  onChange={(e) => set("zoneId", e.target.value)}
                >
                  <option value="">Sélectionner</option>
                  {data.zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.city.countryCode} · {z.city.name} — {z.name}
                    </option>
                  ))}
                </select>
              </Field>
              {(
                [
                  ["fixedNet", "Livraison fixe HT"],
                  ["perUnitNet", "Livraison par unité HT"],
                  ["deliveryTaxRate", "Taux de taxe livraison"],
                ] as const
              ).map(([key, label]) => (
                <Field key={key} label={label}>
                  <input
                    required
                    inputMode="decimal"
                    value={offer[key]}
                    onChange={(e) => set(key, e.target.value)}
                  />
                </Field>
              ))}
              {(
                [
                  ["minDays", "Délai minimum (jours)"],
                  ["maxDays", "Délai maximum (jours)"],
                ] as const
              ).map(([key, label]) => (
                <Field key={key} label={label}>
                  <input
                    required
                    type="number"
                    min="0"
                    max="365"
                    step="1"
                    value={offer[key]}
                    onChange={(e) => set(key, Number(e.target.value))}
                  />
                </Field>
              ))}
            </div>
            <h3 className="font-bold">Tarifs et paliers</h3>
            {offer.prices.map((p, i) => {
              const update = (patch: Partial<typeof p>) =>
                setOffer((o) => ({
                  ...o,
                  prices: o.prices.map((v, j) =>
                    i === j ? { ...v, ...patch } : v,
                  ),
                }));
              return (
                <div
                  key={i}
                  className="grid gap-3 rounded-lg bg-muted p-4 md:grid-cols-3"
                >
                  <Field label="Type d’acheteur">
                    <select
                      value={p.audience}
                      onChange={(e) =>
                        update({
                          audience: e.target.value as typeof p.audience,
                        })
                      }
                    >
                      <option value="PUBLIC">Public</option>
                      <option value="PROFESSIONAL">
                        Professionnel vérifié
                      </option>
                    </select>
                  </Field>
                  <Field label="Quantité minimale">
                    <input
                      required
                      type="number"
                      min="1"
                      value={p.minQuantity}
                      onChange={(e) =>
                        update({ minQuantity: Number(e.target.value) })
                      }
                    />
                  </Field>
                  <Field label="Quantité maximale (vide = illimitée)">
                    <input
                      type="number"
                      min="1"
                      value={p.maxQuantity ?? ""}
                      onChange={(e) =>
                        update({
                          maxQuantity: e.target.value
                            ? Number(e.target.value)
                            : null,
                        })
                      }
                    />
                  </Field>
                  <Field label="Prix unitaire HT XOF">
                    <input
                      required
                      inputMode="decimal"
                      value={p.unitNet}
                      onChange={(e) => update({ unitNet: e.target.value })}
                    />
                  </Field>
                  <Field label="Taux de taxe produit">
                    <input
                      required
                      inputMode="decimal"
                      value={p.taxRate}
                      onChange={(e) => update({ taxRate: e.target.value })}
                    />
                  </Field>
                  <Field label="Début de validité (UTC)">
                    <input
                      required
                      type="datetime-local"
                      value={p.validFrom.slice(0, 16)}
                      onChange={(e) =>
                        update({
                          validFrom: e.target.value
                            ? new Date(e.target.value + "Z").toISOString()
                            : "",
                        })
                      }
                    />
                  </Field>
                  <Field label="Fin exclusive (UTC, facultative)">
                    <input
                      type="datetime-local"
                      value={p.validUntil?.slice(0, 16) ?? ""}
                      onChange={(e) =>
                        update({
                          validUntil: e.target.value
                            ? new Date(e.target.value + "Z").toISOString()
                            : null,
                        })
                      }
                    />
                  </Field>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={offer.prices.length === 1}
                    onClick={() =>
                      set(
                        "prices",
                        offer.prices.filter((_, j) => i !== j),
                      )
                    }
                  >
                    Retirer ce tarif
                  </Button>
                </div>
              );
            })}
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={offer.prices.length >= 30}
                onClick={() =>
                  set("prices", [...offer.prices, empty().prices[0]])
                }
              >
                Ajouter un tarif / palier
              </Button>
              <label className="flex items-center gap-2">
                <input
                  className="w-auto"
                  type="checkbox"
                  checked={offer.active}
                  onChange={(e) => set("active", e.target.checked)}
                />
                Activer l’offre (fournisseur approuvé requis)
              </label>
            </div>
            <div className="flex gap-3">
              <Button disabled={!data.variants.length && !offer.id}>
                Enregistrer l’offre
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOffer(empty())}
              >
                Annuler l’édition
              </Button>
            </div>
          </form>
        </section>
        <section>
          <h2 className="text-xl font-bold">Offres enregistrées</h2>
          {!data.offers.length && (
            <p className="my-4">
              Aucune offre. Aucun tarif fournisseur n’est inventé à partir des
              XLS.
            </p>
          )}
          <ul className="divide-y divide-border">
            {data.offers.map((o) => (
              <li
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <span>
                  {data.suppliers.find((s) => s.id === o.organizationId)
                    ?.legalName ?? "Fournisseur"}{" "}
                  — {o.supplierSku} · {o.active ? "Active" : "Inactive"} · stock{" "}
                  {o.onHand}
                </span>
                <Button
                  variant="outline"
                  disabled={o.multiZone}
                  onClick={() => {
                    const { multiZone, ...value } = o;
                    if (multiZone) return;
                    setOffer(value);
                  }}
                >
                  Modifier tarifs et stock
                </Button>
              </li>
            ))}
          </ul>
          <nav className="mt-4 flex gap-4" aria-label="Pages des offres">
            <Button
              variant="outline"
              disabled={data.page <= 1}
              onClick={() => run(() => load(data.page - 1))}
            >
              Précédent
            </Button>
            <span>Page {data.page}</span>
            <Button
              variant="outline"
              disabled={!data.hasNext}
              onClick={() => run(() => load(data.page + 1))}
            >
              Suivant
            </Button>
          </nav>
        </section>
        {(data.limits.suppliers ||
          data.limits.zones ||
          data.limits.variants) && (
          <p role="status">
            Listes de sélection limitées à 100 fournisseurs, 100 zones et 50
            variantes. Utilisez la recherche pour les variantes ; le pilote doit
            rester dans ces limites pour fournisseurs et zones.
          </p>
        )}
      </fieldset>
    </div>
  );
}
