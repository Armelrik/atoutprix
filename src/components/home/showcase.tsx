"use client";
import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, Check, Play, Search } from "lucide-react";
import { select, useSelection } from "./selection";
import { identities, roles, views, type View } from "./views";

/** Vitrine : une seule bascule de profil pilote la navigation, le héros, le mur et l'appel final. */
export function Showcase({
  categories,
  children,
}: {
  categories: ReactNode;
  children: ReactNode;
}) {
  const { identity, role } = useSelection();
  const view = views[identity][role];
  const key = identity + role;
  // Deux phrases : la première occupe sa propre ligne.
  const [sentence, opening] = view.headline[0].split(". ").reverse();
  const account = `/demande?profil=${view.profile}`;
  const demo = `/demo?profil=${view.profile}`;
  return (
    <>
      <div className="home-stage">
        <div className="view-bar">
          <div className="site-container flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <Toggle
              legend="Je suis"
              options={identities}
              value={identity}
              onChange={(next) => select(next, role)}
            />
            <Toggle
              legend="en tant que"
              options={roles}
              value={role}
              onChange={(next) => select(identity, next)}
            />
          </div>
        </div>

        <section className="site-container grid items-center gap-12 pt-12 pb-20 lg:grid-cols-[1.5fr_1fr] lg:pt-16 lg:pb-28">
          <div key={key} className="view-enter min-w-0">
            <h1 className="home-title">
              {opening && <span className="block">{opening}. </span>}
              {sentence}{" "}
              <span className="inline-block text-teal-300">
                {view.headline[1]}
              </span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-teal-50/85">
              {view.lead}
            </p>
            {role === "Client" && (
              <Form action="/comparaison" className="stage-search mt-9">
                <label htmlFor="recherche-accueil" className="sr-only">
                  Produit à comparer
                </label>
                <input
                  id="recherche-accueil"
                  name="q"
                  type="search"
                  maxLength={120}
                  autoComplete="off"
                  placeholder="Votre produit"
                />
                <button className="stage-button bright">
                  <Search size={18} aria-hidden />
                  Comparer
                </button>
              </Form>
            )}
            {role === "Client" && categories}
            <div
              className={`flex flex-wrap gap-3 ${role === "Client" ? "mt-4" : "mt-9"}`}
            >
              <Link
                href={account}
                className={`stage-button ${role === "Client" ? "" : "bright"}`}
              >
                Créer un compte
              </Link>
              <Link href={demo} className="stage-button">
                <Play size={16} fill="currentColor" aria-hidden />
                Lancer la démo
              </Link>
            </div>
          </div>
          <PriceTag
            key={"tag" + key}
            view={view}
            label={`${identity} · ${role}`}
          />
        </section>

        <section
          id="fonctionnement"
          aria-labelledby="mur"
          className="site-container pb-20 lg:pb-28"
        >
          <h2 id="mur" className="home-heading text-white">
            {view.wallTitle}
          </h2>
          <div key={key} className="wall mt-8">
            <article className="wall-main">
              <Visual kind={view.visual} />
              <div>
                <h3 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {view.main.title}
                </h3>
                <p className="mt-3 max-w-md text-base leading-7">
                  {view.main.text}
                </p>
              </div>
            </article>
            <WallTile className="wall-a" {...view.tiles[0]} />
            <div aria-hidden className="weave weave-zigzag" />
            <div aria-hidden className="weave weave-diamond" />
            <WallTile className="wall-b" {...view.tiles[1]} />
            <div aria-hidden className="weave weave-cross" />
            <WallTile className="wall-c" {...view.tiles[2]} />
            <Link href={demo} className="wall-demo">
              <ArrowUpRight size={34} aria-hidden />
              <span>Essayer en 2 minutes</span>
            </Link>
          </div>
        </section>
      </div>

      {children}

      <section className="home-final">
        <div aria-hidden className="weave weave-zigzag" />
        <div className="site-container py-16 lg:py-24">
          <h2 className="home-title max-w-4xl">
            {role === "Client"
              ? "Ne payez plus un prix à l’aveugle."
              : "Vos prochains clients comparent déjà."}
          </h2>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href={account} className="stage-button dark">
              {role === "Client"
                ? "Créer mon compte"
                : "Créer mon compte fournisseur"}
            </Link>
            <Link href="/comparaison" className="font-bold underline">
              Voir le comparateur
            </Link>
          </div>
          <p className="mt-8 max-w-xl text-base leading-7">
            Votre compte est ouvert après examen de votre demande. La commande
            en ligne arrivera dans une prochaine étape.
          </p>
        </div>
      </section>
    </>
  );
}

function Toggle<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="view-toggle">
      <legend className="sr-only">{legend}</legend>
      <span aria-hidden className="view-legend">
        {legend}
      </span>
      <span className="view-options">
        {options.map((option) => (
          <label key={option}>
            <input
              type="radio"
              className="sr-only"
              name={legend}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {option}
          </label>
        ))}
      </span>
    </fieldset>
  );
}

/** L'étiquette de prix, signature de la page : elle montre ce qui compose le résultat, sans montant. */
function PriceTag({ view, label }: { view: View; label: string }) {
  return (
    <div className="tag-swing" aria-hidden>
      <svg className="tag-string" viewBox="0 0 120 120">
        <path d="M60 118C30 70 30 30 58 0M60 118C88 72 90 32 64 0" />
      </svg>
      <div className="tag-card">
        <span className="tag-hole" />
        <p className="text-sm font-semibold text-teal-800">{label}</p>
        <ul>
          {view.tag.slice(0, 3).map((line, i) => (
            <li key={line}>
              <span>{line}</span>
              <i style={{ width: `${[46, 22, 32][i]}%` }} />
            </li>
          ))}
        </ul>
        <p className="tag-total">{view.tag[3]}</p>
        <div className="weave weave-diamond tag-band" />
      </div>
    </div>
  );
}

function WallTile({
  title,
  text,
  className,
}: {
  title: string;
  text: string;
  className: string;
}) {
  return (
    <article className={`wall-tile ${className}`}>
      <h3 className="text-xl font-bold tracking-tight">{title}</h3>
      <p className="mt-2 text-base leading-6">{text}</p>
    </article>
  );
}

function Visual({ kind }: { kind: View["visual"] }) {
  if (kind === "compare")
    return (
      <div aria-hidden className="visual">
        {[
          ["Offre A", 50, 11, 11],
          ["Offre B", 54, 12, 20],
          ["Offre C", 46, 10, 38],
        ].map(([name, product, tax, delivery], i) => (
          <div key={name} className="visual-row">
            <span className="w-16 shrink-0">{name}</span>
            <span className="flex h-9 grow gap-1">
              <b className="bg-teal-900" style={{ width: `${product}%` }} />
              <b className="bg-teal-600" style={{ width: `${tax}%` }} />
              <b className="bg-teal-400" style={{ width: `${delivery}%` }} />
            </span>
            {i === 0 && <Check size={22} className="visual-check" />}
          </div>
        ))}
        <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {[
            ["Produit", "bg-teal-900"],
            ["Taxes", "bg-teal-600"],
            ["Livraison", "bg-teal-400"],
          ].map(([name, color]) => (
            <span key={name} className="flex items-center gap-2">
              <i className={`size-3 rounded-sm ${color}`} />
              {name}
            </span>
          ))}
        </p>
      </div>
    );
  const rows =
    kind === "team"
      ? [
          ["Liste de besoins", "Complète"],
          ["Devis reçus", "Comparés"],
          ["Responsable des achats", "À valider"],
        ]
      : [
          ["Bamako", "Desservie"],
          ["Sikasso", "Desservie"],
          ["Kayes", "À ouvrir"],
        ];
  return (
    <div aria-hidden className="visual">
      {rows.map(([name, status], i) => (
        <div key={name} className="visual-line">
          <span className={i < 2 ? "visual-dot done" : "visual-dot"}>
            {i < 2 && <Check size={15} strokeWidth={3} />}
          </span>
          <strong className="grow">{name}</strong>
          <span className="text-sm">{status}</span>
        </div>
      ))}
    </div>
  );
}
