import Link from "next/link";
import { Header } from "@/components/layout/header";
export const metadata = {
  title: "Devenir fournisseur",
  description:
    "Présentez vos prix aux acheteurs du Mali : fichier Excel simple, compte vérifié, résultats anonymes.",
  alternates: { canonical: "/devenir-fournisseur" },
};
const steps = [
  [
    "Présentez votre commerce",
    "Envoyez une demande avec vos coordonnées. Atoutprix vérifie votre activité avant d’ouvrir votre espace.",
  ],
  [
    "Envoyez vos prix",
    "Remplissez le modèle Excel avec les produits que vous vendez le plus : prix, stock, accessoires inclus et livraison.",
  ],
  [
    "Gardez-les à jour",
    "Depuis votre espace, modifiez vos prix et votre stock, ou importez un nouveau fichier.",
  ],
];
const questions = [
  [
    "Mon nom est-il visible ?",
    "Non. Les résultats publics affichent « Offre A », « Offre B »… sans le nom du vendeur.",
  ],
  [
    "Qui voit mes prix ?",
    "Vos prix publics sont visibles de tous. Vos tarifs professionnels ne sont montrés qu’aux entreprises vérifiées.",
  ],
  [
    "Et si mon produit n’est pas au catalogue ?",
    "Signalez-le à Atoutprix : la référence doit être ajoutée au catalogue avant de recevoir une offre.",
  ],
  [
    "Peut-on déjà commander en ligne ?",
    "Pas encore. Pour l’instant, le site sert à comparer les offres.",
  ],
];
export default function Page() {
  return (
    <>
      <Header />
      <main id="contenu" className="site-container py-14">
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight">
          Présentez vos prix à ceux qui comparent
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">
          Atoutprix compare les offres au Mali sur leur total, taxes et
          livraison comprises. Un petit commerce y a la même place qu’un grand.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link className="cta" href="/demande?profil=Fournisseur">
            Envoyer ma demande
          </Link>
          <a
            className="cta secondary"
            href="/modeles/atoutprix-modele-fournisseur.xlsx"
            download
          >
            Télécharger le modèle Excel
          </a>
        </div>
        <h2 className="mt-14 text-2xl font-bold">Comment ça se passe</h2>
        <ol className="mt-5 grid gap-5 md:grid-cols-3">
          {steps.map(([title, text], i) => (
            <li key={title} className="tour-card">
              <span
                aria-hidden
                className="grid size-9 place-items-center rounded-full bg-primary font-bold text-white"
              >
                {i + 1}
              </span>
              <h3 className="mt-4 text-lg font-bold">{title}</h3>
              <p className="mt-2 leading-7 text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
        <h2 className="mt-14 text-2xl font-bold">Questions fréquentes</h2>
        <dl className="mt-5 max-w-3xl divide-y divide-border">
          {questions.map(([question, answer]) => (
            <div key={question} className="py-5">
              <dt className="font-semibold">{question}</dt>
              <dd className="mt-2 leading-7 text-muted-foreground">{answer}</dd>
            </div>
          ))}
        </dl>
      </main>
    </>
  );
}
