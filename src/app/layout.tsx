import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXTAUTH_URL || "http://localhost:3000"),
  title: {
    default: "Atoutprix — Comparez mieux. Achetez au meilleur prix.",
    template: "%s | Atoutprix",
  },
  description:
    "Comparez les offres pour vos achats selon votre ville, votre quantité et votre zone de livraison. Particuliers et entreprises, en FCFA.",
  robots: { index: true, follow: true },
  icons: {
    icon: "/brand/atoutprix-symbol.png",
    apple: "/brand/atoutprix-symbol.png",
  },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>
        <a
          href="#contenu"
          className="sr-only z-50 rounded bg-white p-3 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        >
          Aller au contenu principal
        </a>
        {children}
      </body>
    </html>
  );
}
