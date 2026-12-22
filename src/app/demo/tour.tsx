"use client";
import { countVisit } from "../demande/actions";
import Link from "next/link";
import { useState, useRef } from "react";
import { Building2, ShoppingBasket, Store, ArrowRight } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import {
  compare,
  money,
  products,
  profiles,
  zones,
  type Profile,
} from "./data";
const missions = [
  "Achetez 100 sacs de ciment pour votre chantier à Bamako et comparez les coûts livrés.",
  "Trouvez le meilleur prix pour un sac de riz livré à domicile.",
  "Ajustez le prix du ciment et préparez un devis pour un chantier.",
];
export function Tour() {
  const [profile, choose] = useState<Profile>();
  const [version, restart] = useState(0);
  return (
    <main id="contenu" className="min-h-screen bg-[#f3f7f3] pb-14">
      <div className="bg-amber-100 px-4 py-2 text-center text-sm font-semibold text-amber-950">
        Mode démo · Données fictives · Aucun achat ni envoi réel
      </div>
      <div className="mx-auto max-w-6xl px-5">
        <header className="flex flex-wrap items-center justify-between gap-3 py-5">
          <Brand compact />
          <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
            {profile && (
              <>
                <button onClick={() => restart(version + 1)}>
                  Relancer la visite
                </button>
                <button onClick={() => choose(undefined)}>
                  Changer de profil
                </button>
              </>
            )}
            <Link href="/">Quitter la démo</Link>
            <Link
              className="cta"
              href={profile ? "/demande?profil=" + profile : "/demande"}
            >
              Demander un compte
            </Link>
          </div>
        </header>
        {profile ? (
          <Workspace key={version} profile={profile} />
        ) : (
          <>
            <div className="my-12 max-w-2xl">
              <p className="mb-4 text-xs font-bold tracking-widest text-primary">
                BAMAKO · VISITE GUIDÉE
              </p>
              <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">
                Quel rôle voulez-vous essayer ?
              </h1>
              <p className="mt-5 text-lg">
                En deux minutes, testez un achat ou préparez une offre. Vous
                pouvez aussi explorer librement.
              </p>
            </div>
            <div className="grid gap-5 md:grid-cols-3">
              {profiles.map((p, i) => {
                const Icon = [Building2, ShoppingBasket, Store][i];
                return (
                  <button
                    key={p}
                    onClick={() => choose(p)}
                    className={
                      "tour-card flex flex-col items-start gap-5 text-left hover:ring-2 hover:ring-teal-700 " +
                      (!i ? "!bg-teal-950 text-white" : "")
                    }
                  >
                    <Icon size={34} />
                    <span className="text-2xl font-bold">{p}</span>
                    <span className="grow leading-7">{missions[i]}</span>
                    <span className="flex items-center gap-2 font-semibold">
                      Essayer <ArrowRight size={18} />
                    </span>
                  </button>
                );
              })}
            </div>
            <Link
              href="/demo/instat"
              className="mt-10 inline-block text-sm underline"
            >
              Consulter la démo historique INSTAT · Bulletin 2021
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
function Workspace({ profile }: { profile: Profile }) {
  const seller = profile === "Fournisseur",
    pro = profile === "Entreprise";
  const [step, setStep] = useState(0),
    [guided, guide] = useState(true);
  const [id, select] = useState(pro || seller ? 0 : 10),
    [query, search] = useState("");
  const [qty, quantity] = useState(pro || seller ? 100 : 1),
    [zone, locate] = useState(0);
  const [prices, update] = useState<Record<number, number>>({});
  const [saved, save] = useState<string[]>([]);
  const focus = useRef<HTMLHeadingElement>(null);
  function go(i: number) {
    setStep(i);
    requestAnimationFrame(() => focus.current?.focus());
  }
  const product = products[id],
    price = prices[id] ?? product.base;
  const offers = compare(id, qty, zone, pro),
    best = offers[0],
    saving = offers[2].total - best.total;
  const valid =
    Number.isInteger(qty) &&
    qty > 0 &&
    qty <= 10000 &&
    Number.isInteger(price) &&
    price > 0 &&
    price <= 100000000;
  const headings = seller
    ? [
        "Mon activité",
        "Mes produits",
        "Mon tarif",
        "Demande de devis",
        "Mon offre",
        "Mes devis",
      ]
    : [
        "Tableau de bord",
        "Catalogue",
        "Livraison",
        "Comparaison",
        "Économies",
        "Mes comparaisons",
      ];
  const tips = seller
    ? [
        missions[2],
        "Choisissez le produit à proposer.",
        "Modifiez votre prix unitaire TTC. Il reste dans cette simulation.",
        "Vérifiez la quantité et le lieu demandés par le client.",
        "Contrôlez le montant avant de simuler la réponse.",
        "Votre réponse reste ici. Demandez votre compte pour poursuivre.",
      ]
    : [
        missions[pro ? 0 : 1],
        "Cherchez un article, puis choisissez sa référence.",
        "Réglez la quantité et le quartier de livraison à Bamako.",
        "Les offres sont triées par total TTC livré. Regardez les frais de transport.",
        "Comparez la meilleure offre à la plus chère, à quantité égale.",
        "Retrouvez votre simulation ici ou demandez un compte.",
      ];
  const list = products
    .map((p, i) => ({ ...p, i }))
    .filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const total = price * qty + 15000;
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[230px_1fr]">
      <nav
        aria-label="Espace de démonstration"
        className="min-w-0 rounded-2xl bg-teal-950 p-4 text-white"
      >
        <p className="mb-3 px-2 text-sm text-teal-200">
          {pro
            ? "Entreprise · Kanu BTP"
            : seller
              ? "Fournisseur · Bati Express"
              : profile}
        </p>
        <div className="flex gap-1 overflow-auto lg:grid">
          {headings.map((h, i) => (
            <button
              key={h}
              disabled={!valid && i >= 3 && i < 5}
              aria-current={step === i ? "step" : undefined}
              className="shrink-0 rounded-lg p-3 text-left text-sm hover:bg-teal-800 aria-current:bg-white aria-current:text-teal-950"
              onClick={() => {
                guide(false);
                go(i);
              }}
            >
              {h}
            </button>
          ))}
        </div>
      </nav>
      <section className="min-w-0 space-y-4">
        {guided ? (
          <div className="rounded-2xl border border-teal-200 bg-teal-50 p-5">
            <div className="flex justify-between text-sm font-semibold text-primary">
              <span>Étape {step + 1} sur 6</span>
              <button onClick={() => guide(false)}>Passer la visite</button>
            </div>
            <progress
              aria-label="Progression"
              value={step + 1}
              max={6}
              className="my-2 h-2 w-full accent-teal-700"
            />
            <p aria-live="polite">{tips[step]}</p>
          </div>
        ) : (
          <button
            className="font-bold text-primary"
            onClick={() => guide(true)}
          >
            Reprendre le guide
          </button>
        )}
        <div className="tour-card space-y-5">
          <h1
            tabIndex={-1}
            ref={focus}
            className="text-3xl font-semibold tracking-tight outline-none"
          >
            {headings[step]}
          </h1>
          {step === 0 && (
            <>
              <p>{guided ? "Votre espace de travail à Bamako" : tips[0]}</p>
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  ["Références", products.length],
                  [seller ? "Devis" : "Comparaisons", saved.length + 2],
                  [
                    seller ? "Demandes reçues" : "Fournisseurs",
                    seller ? 1 : 15,
                  ],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-muted p-5">
                    <b className="block text-3xl">{v}</b>
                    {k}
                  </div>
                ))}
              </div>
              <button
                className="text-primary underline"
                onClick={() => {
                  guide(false);
                  go(5);
                }}
              >
                Voir l’historique
              </button>
            </>
          )}
          {step === 1 && (
            <>
              <label>
                Rechercher un produit
                <input
                  placeholder="Ciment, riz, papier…"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    const first = products.findIndex((p) =>
                      p.name
                        .toLowerCase()
                        .includes(e.target.value.trim().toLowerCase()),
                    );
                    if (first >= 0) select(first);
                  }}
                />
              </label>
              {list.length ? (
                <label>
                  Référence ({list.length})
                  <select value={id} onChange={(e) => select(+e.target.value)}>
                    {list.map((p) => (
                      <option key={p.i} value={p.i}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p role="status">Aucune référence. Essayez « ciment ».</p>
              )}
            </>
          )}
          {step >= 2 && step <= 4 && (
            <p className="font-semibold">{product.name}</p>
          )}
          {step === 2 &&
            (seller ? (
              <label>
                Tarif TTC en FCFA
                <input
                  type="number"
                  min={1}
                  max={100000000}
                  value={price || ""}
                  onChange={(e) => update({ ...prices, [id]: +e.target.value })}
                />
              </label>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  Quantité
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={qty || ""}
                    onChange={(e) => quantity(+e.target.value)}
                  />
                </label>
                <label>
                  Bamako · Quartier
                  <select
                    value={zone}
                    onChange={(e) => locate(+e.target.value)}
                  >
                    {zones.map((z, i) => (
                      <option value={i} key={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ))}
          {step === 2 && (
            <>
              <p className="text-sm">
                Historique indicatif TTC par unité · Avril{" "}
                {money(Math.round(product.base * 1.08))} · Mai{" "}
                {money(Math.round(product.base * 1.03))} · Juin{" "}
                {money(product.base)}
              </p>
              {pro && (
                <p>Remise de 2 % dès 10 unités et de 5 % dès 100 unités.</p>
              )}
              {!valid && (
                <p role="alert">
                  Entrez un entier de 1 à {seller ? "100 000 000" : "10 000"}.
                </p>
              )}
            </>
          )}
          {(step === 3 || step === 4) && (
            <p>
              {seller ? "Kanu BTP · " : ""}
              {qty} unité(s) · Bamako, {zones[zone]}
            </p>
          )}
          {seller && step === 3 && (
            <p>
              Le client souhaite une réponse avec livraison incluse. Transport
              prévu de 15 000 F CFA.
            </p>
          )}
          {seller && step === 4 && (
            <p>
              {money(price)} × {qty} + 15 000 F CFA de transport ={" "}
              <strong>{money(total)}</strong>
            </p>
          )}
          {!seller &&
            step === 3 &&
            offers.map((o, i) => (
              <div
                key={o.name}
                className={
                  "rounded-xl border p-4 " +
                  (!i ? "border-teal-600 bg-teal-50" : "border-border")
                }
              >
                <div className="flex flex-wrap justify-between gap-2 font-bold">
                  <span>{o.name}</span>
                  <span>{money(o.total)}</span>
                </div>
                <p className="mt-2 text-sm">
                  {money(o.unit)} TTC × {qty}{" "}
                  {o.discount ? "(remise de " + o.discount + " % incluse)" : ""}{" "}
                  + {money(o.delivery)} de livraison
                </p>
              </div>
            ))}
          {!seller && step === 4 && (
            <div className="rounded-xl bg-teal-950 p-6 text-white">
              <p>Économie potentielle avec {best.name}</p>
              <p className="my-3 text-4xl font-bold">{money(saving)}</p>
              {money(offers[2].total)} − {money(best.total)}
            </div>
          )}
          {step === 5 && (
            <>
              {[
                ...saved,
                "Papier A4 · 10 unités · 32 000 F CFA",
                "Stylos · 5 lots · 4 500 F CFA",
              ].map((item, i) => (
                <p key={i} className="border-b border-border pb-3">
                  {item}
                </p>
              ))}
              <p className="text-sm">
                Les modifications disparaissent à la fermeture ou au redémarrage
                de la démo.
              </p>
              <Link className="cta" href={"/demande?profil=" + profile}>
                Demander mon compte
              </Link>
            </>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            {step > 0 ? (
              <button
                className="cta secondary"
                onClick={() => go(!valid && step === 5 ? 2 : step - 1)}
              >
                Précédent
              </button>
            ) : (
              guided && (
                <button className="underline" onClick={() => guide(false)}>
                  Explorer librement
                </button>
              )
            )}
            <button
              className="cta"
              disabled={step === 1 ? !list.length : step === 2 && !valid}
              onClick={() => {
                if (step === 4) void countVisit("finish").catch(() => {});
                if (step === 4)
                  save([
                    product.name +
                      " × " +
                      qty +
                      " · " +
                      zones[zone] +
                      " · " +
                      (seller ? "Devis simulé" : best.name) +
                      " · " +
                      money(seller ? total : best.total),
                    ...saved,
                  ]);
                if (step === 5) guide(false);
                go(step === 5 ? 0 : step + 1);
              }}
            >
              {
                [
                  guided
                    ? "Commencer la visite"
                    : seller
                      ? "Gérer mes tarifs"
                      : "Nouvelle comparaison",
                  "Suivant",
                  seller ? "Voir la demande" : "Comparer les offres",
                  seller ? "Préparer le devis" : "Voir les économies",
                  seller ? "Simuler la réponse" : "Enregistrer la comparaison",
                  "Continuer à explorer",
                ][step]
              }{" "}
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
