import type { Metadata } from "next";
import "./globals.css";
import { siteUrl } from "@/lib/site";
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: "Atoutprix — Comparez mieux. Achetez au meilleur prix.",
    template: "%s | Atoutprix",
  },
  description:
    "Comparez les offres pour vos achats selon votre ville, votre quantité et votre zone de livraison. Particuliers et entreprises, en FCFA.",
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Atoutprix",
    images: [
      {
        url: "/brand/atoutprix-original.png",
        width: 1024,
        height: 410,
        alt: "Atoutprix",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
  icons: {
    icon: "/brand/atoutprix-symbol.png",
    apple: "/brand/atoutprix-symbol.png",
  },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" data-scroll-behavior="smooth">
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
