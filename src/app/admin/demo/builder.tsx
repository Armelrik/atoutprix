"use client";
import { useState } from "react";
import {
  categories,
  products,
  zones,
  compare,
  money,
  examples,
} from "../../demo/data";
export function Builder() {
  const [id, select] = useState(0),
    [qty, quantity] = useState(100),
    [zone, locate] = useState(0),
    [copied, set] = useState("");
  const valid = Number.isInteger(qty) && qty > 0 && qty <= 10000;
  const offers = compare(id, qty, zone, true);
  const href = "/demo?produit=" + id + "&quantite=" + qty + "&zone=" + zone;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <div className="tour-card grid gap-4" onChange={() => set("")}>
        <label>
          Exemple
          <select
            value=""
            onChange={(e) => {
              const x = examples[Number(e.target.value)];
              select(x.id);
              quantity(x.qty);
              locate(x.zone);
            }}
          >
            <option value="" disabled>
              Charger un scénario…
            </option>
            {examples.map((x, i) => (
              <option key={i} value={i}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Secteur
          <select
            value={products[id].category}
            onChange={(e) =>
              select(products.findIndex((p) => p.category === e.target.value))
            }
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Produit
          <select value={id} onChange={(e) => select(+e.target.value)}>
            {products.map((p, i) =>
              p.group === products[id].group ? (
                <option key={i} value={i}>
                  {p.name}
                </option>
              ) : null,
            )}
          </select>
        </label>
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
          Destination
          <select value={zone} onChange={(e) => locate(+e.target.value)}>
            {zones.map((z, i) => (
              <option key={z} value={i}>
                {z}
              </option>
            ))}
          </select>
        </label>
      </div>
      {valid ? (
        <section className="tour-card space-y-4">
          <h2 className="text-lg font-bold">Comparaison TTC livrée</h2>
          {offers.map((o) => (
            <div
              key={o.name}
              className="flex flex-wrap justify-between gap-2 border-b border-border pb-2"
            >
              <span>{o.name}</span>
              <b>{money(o.total)}</b>
            </div>
          ))}
          <p className="text-lg font-bold text-primary">
            Écart de {money(offers[offers.length - 1].total - offers[0].total)}
          </p>
          <div className="flex flex-wrap gap-2">
            <a className="cta" href={href} target="_blank" rel="noopener">
              Tester le parcours
            </a>
            <button
              className="cta secondary"
              onClick={async () => {
                const url = new URL(href, location.origin).href;
                try {
                  await navigator.clipboard.writeText(url);
                  set("Lien copié");
                } catch {
                  set(url);
                }
              }}
            >
              Copier le lien
            </button>
          </div>
          <p role="status" className="break-all">
            {copied}
          </p>
        </section>
      ) : (
        <p role="alert">Choisissez une quantité entière de 1 à 10 000.</p>
      )}
    </div>
  );
}
