export type Ad = {
  id: string;
  /** Nom de l'annonceur. Absent : annonce maison d'Atoutprix. */
  sponsor?: string;
  title: string;
  text: string;
  action: string;
  href: string;
  image?: string;
  tone: "mint" | "deep" | "bright";
};

// Pour vendre un emplacement : ajouter une entrée avec `sponsor` ; l'image va
// dans public/images (la politique de sécurité refuse les images externes).
export const ads: Ad[] = [
  {
    id: "catalogue",
    title: "Équipez votre bureau.",
    text: "Ordinateurs et tablettes : parcourez les références du catalogue.",
    action: "Ouvrir le catalogue",
    href: "/catalogue",
    image: "/images/office-still-life.png",
    tone: "mint",
  },
  {
    id: "annonceur",
    title: "Votre marque, ici.",
    text: "Montrez vos produits au moment où vos clients comparent. Cet espace est ouvert aux fournisseurs.",
    action: "Devenir annonceur",
    href: "/demande?profil=Fournisseur",
    tone: "bright",
  },
  {
    id: "demo",
    title: "Un chantier, une cantine, une rentrée.",
    text: "Rejouez un achat du début à la fin avec des données fictives.",
    action: "Choisir un scénario",
    href: "/demo",
    tone: "deep",
  },
];
