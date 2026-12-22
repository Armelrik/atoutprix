import { Visit } from "@/components/visit";
import { CountrySelector } from "@/components/layout/country-selector";
import { Brand } from "@/components/layout/brand";
import {
  ArrowRight,
  Building2,
  CircleHelp,
  ClipboardList,
  Laptop,
  PackageCheck,
  Printer,
  Search,
  Users,
} from "lucide-react";
import { Header } from "@/components/layout/header";
import { Discovery } from "@/components/comparison/discovery";

import { currentUserId } from "@/lib/permissions";
import { redirect } from "next/navigation";
import Link from "next/link";
export default async function Home() {
  if (await currentUserId()) redirect("/compte");
  return (
    <>
      <Visit event="home" />
      <Header />
      <main id="contenu">
        <Discovery />
        <section
          id="categories"
          className="mx-auto max-w-7xl site-container px-5 py-16 md:px-8"
        >
          <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="mb-2 text-xs font-bold tracking-widest text-primary">
                VOS ACHATS, SIMPLIFIÉS
              </p>
              <h2 className="text-3xl font-bold tracking-tight">
                L’essentiel pour vous équiper
              </h2>
            </div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Notre catalogue se construit autour des besoins des particuliers
              et des entreprises.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              {
                icon: ClipboardList,
                title: "Fournitures de bureau",
                text: "Papier, classement et accessoires pour bien travailler.",
              },
              {
                icon: Printer,
                title: "Impression & consommables",
                text: "Imprimantes, cartouches et équipements bureautiques.",
              },
              {
                icon: Laptop,
                title: "Informatique & équipements",
                text: "Ordinateurs et matériel pour vos usages professionnels.",
              },
            ].map((c) => (
              <a
                key={c.title}
                href="#comparer"
                className="group rounded-2xl border border-border bg-[#fcfaf5] p-7 transition-colors hover:border-teal-400 hover:bg-teal-50/50"
              >
                <div className="mb-7 flex size-16 items-center justify-center rounded-2xl border border-teal-900/10 bg-white text-primary">
                  <c.icon size={30} strokeWidth={1.3} />
                </div>
                <h3 className="font-bold">{c.title}</h3>
                <p className="mt-2 min-h-12 text-sm leading-6 text-muted-foreground">
                  {c.text}
                </p>
                <span className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-primary">
                  Rechercher un produit <ArrowRight size={14} />
                </span>
              </a>
            ))}
          </div>
        </section>
        <section
          id="fonctionnement"
          className="border-y border-border bg-muted py-16"
        >
          <div className="mx-auto max-w-7xl site-container">
            <p className="mb-2 text-xs font-bold tracking-widest text-primary">
              COMMENT ÇA MARCHE
            </p>
            <h2 className="text-3xl font-bold tracking-tight">
              Moins de recherches. Plus de clarté.
            </h2>
            <div className="mt-10 grid gap-8 md:grid-cols-3">
              {[
                {
                  n: "01",
                  icon: Search,
                  title: "Précisez votre besoin",
                  text: "Choisissez un produit, sa quantité, votre ville et votre zone de livraison.",
                },
                {
                  n: "02",
                  icon: ClipboardList,
                  title: "Comparez le coût total",
                  text: "Consultez les offres éligibles, avec leurs taxes et leurs frais de livraison.",
                },
                {
                  n: "03",
                  icon: PackageCheck,
                  title: "Préparez votre achat",
                  text: "Repérez l’offre adaptée à votre budget et à vos délais. Le parcours de commande sera disponible à l’ouverture.",
                },
              ].map((s) => (
                <div key={s.n}>
                  <div className="mb-5 flex items-center gap-3">
                    <span className="text-4xl font-bold text-teal-800/25">
                      {s.n}
                    </span>
                    <s.icon size={22} className="text-primary" />
                  </div>
                  <h3 className="font-bold">{s.title}</h3>
                  <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                    {s.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section
          id="entreprises"
          className="mx-auto grid max-w-7xl site-container gap-6 px-5 py-16 md:grid-cols-3 md:px-8"
        >
          {[
            {
              icon: Users,
              title: "Pour les particuliers",
              text: "Un prix lisible, une quantité adaptée et des offres qui desservent votre zone. Comparez sans créer de compte.",
            },
            {
              icon: Building2,
              title: "Pour les entreprises",
              text: "Des tarifs professionnels et des prix dégressifs selon les offres. Leur accès est réservé aux comptes entreprises vérifiés.",
            },
            {
              icon: PackageCheck,
              title: "Pour les fournisseurs",
              text: "Simulez une mise à jour de tarif et répondez à une demande de devis.",
            },
          ].map((c) => (
            <div key={c.title} className="rounded-2xl border border-border p-8">
              <c.icon size={25} className="mb-5 text-primary" />
              <h2 className="text-2xl font-bold">{c.title}</h2>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                {c.text}
              </p>
              <Link
                className="mt-4 inline-block font-bold text-primary"
                href="/demo"
              >
                Essayer la démo →
              </Link>
            </div>
          ))}
        </section>
        <section className="mx-auto max-w-7xl site-container px-5 pb-16 md:px-8">
          <div className="rounded-3xl bg-teal-950 p-8 text-white sm:p-12">
            <p className="text-xs font-semibold tracking-widest text-teal-200">
              VOUS ÊTES FOURNISSEUR ?
            </p>
            <h2 className="mt-3 text-3xl font-bold">
              Votre offre mérite d’être trouvée.
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-teal-50">
              Atoutprix prépare un espace pour proposer vos produits, gérer vos
              tarifs par ville et toucher de nouveaux acheteurs. Chaque
              fournisseur sera soumis à validation avant publication de ses
              offres.
            </p>
            <p className="mt-5 text-xs text-teal-200">
              Les inscriptions fournisseurs ouvriront avec l’espace
              professionnel.
            </p>
          </div>
        </section>
        <section className="mx-auto max-w-7xl site-container px-5 pb-16 md:px-8">
          <div className="grid gap-8 border-y border-border py-10 md:grid-cols-[1fr_1.5fr]">
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-widest text-primary">
                Depuis le premier jour
              </p>
              <h2 className="text-3xl font-bold tracking-tight">
                Acheter avec confiance.
              </h2>
            </div>
            <div>
              <p className="text-base leading-8 text-muted-foreground">
                Atoutprix est né d’une idée simple : rendre les achats plus
                transparents, pour les particuliers comme pour les
                professionnels. Comparer sur des critères communs, protéger les
                informations des fournisseurs et donner à chacun les moyens de
                choisir.
              </p>
              <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold text-primary">
                {["Transparence", "Confidentialité", "Équité"].map((value) => (
                  <span
                    key={value}
                    className="rounded-full bg-teal-50 px-4 py-2"
                  >
                    {value}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
        <section id="faq" className="mx-auto max-w-3xl px-5 pb-20">
          <div className="mb-7 flex items-center gap-3">
            <CircleHelp className="text-primary" />
            <h2 className="text-2xl font-bold">Vos questions, nos réponses</h2>
          </div>
          {[
            {
              q: "Pourquoi préciser ma zone de livraison ?",
              a: "Une offre dépend de sa disponibilité et de la zone desservie. La comparaison inclut les frais de livraison configurés pour votre destination.",
            },
            {
              q: "Les fournisseurs sont-ils visibles ?",
              a: "Les résultats publics présentent des offres anonymes. Atoutprix conserve les informations nécessaires à la validation des fournisseurs et aux obligations commerciales.",
            },
            {
              q: "Les tarifs professionnels sont-ils accessibles à tous ?",
              a: "Les prix publics sont consultables librement. Les tarifs professionnels nécessitent un compte membre autorisé d’une entreprise vérifiée.",
            },
            {
              q: "Puis-je déjà commander ?",
              a: "La plateforme est en préparation. Le catalogue sera publié après validation des données et des offres actuelles ; les commandes ouvriront à une étape suivante.",
            },
          ].map((f) => (
            <details key={f.q} className="border-b border-border py-5">
              <summary className="cursor-pointer font-semibold">{f.q}</summary>
              <p className="mt-3 text-sm leading-7 text-muted-foreground">
                {f.a}
              </p>
            </details>
          ))}
        </section>
      </main>
      <footer className="border-t border-border bg-muted py-8">
        <div className="mx-auto flex max-w-7xl site-container flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
          <Brand compact />
          <span>Comparez mieux. Achetez au meilleur prix.</span>
          <CountrySelector placement="pied de page" />
        </div>
      </footer>
    </>
  );
}
