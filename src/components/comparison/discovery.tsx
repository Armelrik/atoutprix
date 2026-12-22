"use client";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import {
  Play,
  ArrowDown,
  ArrowRight,
  Check,
  MapPin,
  Search,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { useCountry } from "@/features/countries/selection";
import { Comparator } from "./comparator";
export function Discovery() {
  const country = useCountry();
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  function search(value: string) {
    setDraft(value);
    setQuery(value.trim());
    requestAnimationFrame(() =>
      document.getElementById("comparer")?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      }),
    );
  }
  return (
    <>
      <section className="discovery-hero">
        <div className="mx-auto grid max-w-7xl site-container gap-10 px-5 pb-12 pt-12 md:px-8 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14 lg:py-18">
          <div className="relative z-10">
            <p className="mb-7 flex items-center gap-2 text-xs font-semibold tracking-[0.12em] text-teal-800">
              <span className="size-1.5 rounded-full bg-amber-200" /> VOS ACHATS
              EN TOUTE CLARTÉ
            </p>
            <h1 className="text-4xl font-normal leading-[1.03] tracking-[-0.04em] text-teal-950 sm:text-5xl xl:text-[64px]">
              Comparez mieux.
              <br />
              Achetez au
              <br />
              <span className="font-serif font-normal italic text-teal-700">
                meilleur prix.
              </span>
            </h1>
            <p className="mt-6 max-w-md text-base leading-7 text-teal-900/75">
              Au Mali, comparez les prix des fournisseurs, livraison comprise.
              Trouvez l’offre adaptée à votre ville, à votre quantité et à votre
              budget.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/demo" className="cta">
                <Play size={16} fill="currentColor" />
                Lancer la démo
              </Link>
              <Link href="/demande" className="cta secondary">
                Demander un compte
              </Link>
            </div>
            <p className="mt-3 text-sm text-teal-800">
              Visite guidée de 2 minutes · Sans inscription
            </p>
            <a
              href="#comparer"
              className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-teal-900 underline decoration-teal-900/30 underline-offset-5"
            >
              Trouver mon meilleur prix <ArrowDown size={15} />
            </a>
          </div>
          <figure className="relative mx-auto w-full max-w-xl lg:pt-3">
            <div className="absolute -right-3 -top-3 h-24 w-24 rounded-full border border-white/15 sm:-right-5" />
            <div className="relative overflow-hidden rounded-[24px] rounded-tr-[70px] bg-[#e1c7a3] shadow-2xl">
              <Image
                src="/images/office-still-life.png"
                alt="Composition d’ambiance : ordinateur, imprimante, papier et fournitures de bureau"
                width={1536}
                height={1024}
                sizes="(max-width: 1023px) 90vw, 550px"
                preload
                className="aspect-[1.15] w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#173b37]/85 to-transparent px-6 pb-6 pt-16 text-white">
                <p className="text-xs font-medium uppercase tracking-[0.18em] text-white/75">
                  L’essentiel pour vous équiper
                </p>
                <p className="mt-2 text-2xl font-semibold">
                  De bonnes décisions.
                  <br />
                  De meilleurs achats.
                </p>
              </div>
            </div>
            <div className="absolute -left-3 top-10 flex items-center gap-3 rounded-xl border border-white/50 bg-white p-4 text-teal-950 shadow-xl sm:-left-6">
              <span className="flex size-10 items-center justify-center rounded-full bg-teal-50">
                <MapPin size={20} />
              </span>
              <div>
                <p className="text-sm font-bold">Le bon prix, au bon endroit</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Comparez le coût total livré
                </p>
              </div>
            </div>
            <figcaption className="mt-3 text-right text-[10px] text-teal-800/70">
              Visuel d’ambiance · Les offres disponibles figurent dans le
              comparateur.
            </figcaption>
          </figure>
        </div>
      </section>
      <div className="border-b border-border bg-[#fcfaf5]">
        <div className="mx-auto grid max-w-7xl site-container grid-cols-2 gap-5 px-5 py-6 text-xs font-medium text-teal-950 md:grid-cols-4 md:px-8">
          {[
            [MapPin, "Des offres selon votre ville"],
            [Truck, "Le total, livraison incluse"],
            [ShieldCheck, "Des fournisseurs anonymisés"],
            [Check, "Particuliers & entreprises"],
          ].map(([Icon, label]) => {
            const I = Icon as typeof Check;
            return (
              <div key={String(label)} className="flex items-center gap-3">
                <I size={19} className="shrink-0 text-primary" />
                {String(label)}
              </div>
            );
          })}
        </div>
      </div>
      <section
        className="bg-[#f7f8f5] py-14 lg:py-18"
        aria-label="Recherche et comparaison"
      >
        <div className="mx-auto max-w-7xl site-container">
          <div className="mb-8 max-w-2xl">
            {" "}
            <form
              className="hero-search mt-8 flex gap-2 rounded-xl bg-white p-2 shadow-xl"
              onSubmit={(e) => {
                e.preventDefault();
                search(draft);
              }}
            >
              <label className="sr-only" htmlFor="hero-search">
                Que recherchez-vous ?
              </label>
              <Search
                aria-hidden
                className="ml-2 mt-3 shrink-0 text-teal-800"
                size={20}
              />
              <input
                id="hero-search"
                className="min-w-0 flex-1"
                value={draft}
                maxLength={120}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Papier A4, imprimante, ordinateur…"
              />
              <button
                type="submit"
                className="flex shrink-0 items-center gap-2 rounded-lg bg-teal-800 px-4 text-sm font-bold text-white hover:bg-teal-900"
                aria-label="Rechercher dans le catalogue"
              >
                <span className="hidden sm:inline">Rechercher</span>
                <ArrowRight size={19} />
              </button>
            </form>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-teal-800">
              <span className="mr-1">À rechercher</span>
              {["Papier A4", "Imprimante", "Ordinateur"].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => search(item)}
                  className="rounded-full border border-teal-900/20 px-3 py-1.5 transition-colors hover:bg-white/10"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>{" "}
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
                Votre recherche, votre destination
              </p>
              <h2 className="text-3xl font-bold tracking-tight">
                Un même besoin. Le bon choix.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-6 text-muted-foreground">
              Comparez les offres sur une base commune : le produit, sa quantité
              et le coût livré.
            </p>
          </div>
          <div className="grid items-start gap-7 lg:grid-cols-[220px_minmax(0,1fr)]">
            <aside className="hidden rounded-2xl border border-border bg-white p-6 lg:block">
              <p className="mb-6 text-xs font-bold uppercase tracking-widest text-primary">
                Vos critères
              </p>
              {[
                [
                  "01",
                  "Votre produit",
                  "Une référence et un conditionnement précis.",
                ],
                [
                  "02",
                  "Votre destination",
                  "La ville et la zone où vous souhaitez être livré.",
                ],
                [
                  "03",
                  "Votre quantité",
                  "Les tarifs applicables à votre besoin.",
                ],
              ].map(([n, title, text]) => (
                <div key={n} className="mb-6 last:mb-0">
                  <span className="text-xs font-semibold text-primary/70">
                    {n}
                  </span>
                  <h3 className="mt-1 text-sm font-bold">{title}</h3>
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    {text}
                  </p>
                </div>
              ))}
              <div className="mt-7 border-t border-border pt-5 text-xs leading-5 text-muted-foreground">
                Tous les montants sont exprimés en{" "}
                <strong className="text-teal-950">FCFA (XOF)</strong>.
              </div>
            </aside>
            <Comparator
              key={`${country}-${query}`}
              initialSearch={query}
              country={country}
            />
          </div>
        </div>
      </section>
    </>
  );
}
