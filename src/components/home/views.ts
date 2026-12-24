import type { Profile } from "@/app/demo/data";

export const identities = ["Particulier", "Entreprise"] as const;
export const roles = ["Client", "Fournisseur"] as const;
export type Identity = (typeof identities)[number];
export type Role = (typeof roles)[number];

type Tile = { title: string; text: string };
export type View = {
  /** Profil transmis à la démo et à la demande de compte. */
  profile: Profile;
  headline: [plain: string, accent: string];
  lead: string;
  /** Lignes de l'étiquette ; la dernière est le résultat. */
  tag: [string, string, string, string];
  wallTitle: string;
  visual: "compare" | "team" | "cities";
  main: Tile;
  tiles: [Tile, Tile, Tile];
};

// Uniquement des fonctions existantes, et aucun prix : l'accueil ne montre
// jamais de montant fictif.
export const views: Record<Identity, Record<Role, View>> = {
  Particulier: {
    Client: {
      profile: "Particulier",
      headline: ["Comparez mieux. Achetez au", "meilleur prix."],
      lead: "Le prix affiché n’est pas toujours le prix payé. Atoutprix compare les offres au Mali, taxes et livraison comprises.",
      tag: ["Produit", "Taxes", "Livraison", "Le vrai prix"],
      wallTitle: "Vous achetez pour vous",
      visual: "compare",
      main: {
        title: "Le moins cher, une fois livré",
        text: "Chaque offre est classée sur son total : produit, taxes et livraison.",
      },
      tiles: [
        {
          title: "Dans votre ville",
          text: "Choisissez votre ville et votre zone, les frais de livraison suivent.",
        },
        {
          title: "Sans compte",
          text: "Le catalogue et le comparateur sont ouverts à tous.",
        },
        {
          title: "À égalité",
          text: "Les offres publiques sont anonymes : c’est le prix qui parle, pas la réputation du vendeur.",
        },
      ],
    },
    Fournisseur: {
      profile: "Fournisseur",
      headline: ["Votre étal, ouvert à", "d’autres villes."],
      lead: "Commerçant ou artisan à votre compte ? Proposez vos produits à des clients qui comparent déjà.",
      tag: ["Vos produits", "Vos tarifs", "Vos villes", "Votre offre en ligne"],
      wallTitle: "Vous vendez à votre compte",
      visual: "cities",
      main: {
        title: "Vous choisissez où vous vendez",
        text: "Un tarif, un délai et des frais de livraison pour chaque ville que vous desservez.",
      },
      tiles: [
        {
          title: "Jugé sur l’offre",
          text: "Les résultats publics sont anonymes. Un petit commerce y a la même place qu’un grand.",
        },
        {
          title: "Un nom d’activité",
          text: "Indiquez le nom de votre commerce dans la demande de compte.",
        },
        {
          title: "Vérifié, puis publié",
          text: "Chaque fournisseur est vérifié avant que ses offres apparaissent dans le comparateur.",
        },
      ],
    },
  },
  Entreprise: {
    Client: {
      profile: "Entreprise",
      headline: ["Achetez en équipe. Décidez", "en toute clarté."],
      lead: "De la liste de besoins à la décision, vos achats suivent un seul chemin, visible par toute l’équipe.",
      tag: ["Besoins", "Devis", "Comparaison", "La bonne décision"],
      wallTitle: "Vous achetez pour votre entreprise",
      visual: "team",
      main: {
        title: "Du besoin à la décision",
        text: "Listez vos besoins, réunissez vos devis et gardez la trace de ce qui a été choisi.",
      },
      tiles: [
        {
          title: "Chacun son rôle",
          text: "Invitez votre équipe et fixez qui valide les dépenses.",
        },
        {
          title: "Tarifs pros",
          text: "Accessibles aux membres autorisés d’une entreprise vérifiée.",
        },
        {
          title: "Un classement expliqué",
          text: "Vos devis sont comparés ligne par ligne, et vous savez pourquoi l’un passe devant l’autre.",
        },
      ],
    },
    Fournisseur: {
      profile: "Fournisseur",
      headline: ["Vendez plus loin. Gardez", "vos tarifs en main."],
      lead: "Présentez vos offres aux particuliers et aux entreprises du Mali, avec vos prix, vos stocks et vos délais.",
      tag: ["Catalogue", "Tarifs", "Livraison", "Votre offre en ligne"],
      wallTitle: "Vous vendez avec votre entreprise",
      visual: "cities",
      main: {
        title: "Une offre par ville",
        text: "Un tarif, un délai et des frais de livraison pour chaque ville que vous desservez.",
      },
      tiles: [
        {
          title: "Public ou pro",
          text: "Un prix pour tous, un autre réservé aux entreprises vérifiées.",
        },
        {
          title: "Depuis un tableau",
          text: "Vos tarifs peuvent être intégrés à partir d’un fichier Excel.",
        },
        {
          title: "Vérifié, puis publié",
          text: "Votre entreprise est contrôlée avant que ses offres apparaissent dans le comparateur.",
        },
      ],
    },
  },
};
