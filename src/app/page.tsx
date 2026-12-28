import Link from "next/link";
import { redirect } from "next/navigation";
import { AdCarousel } from "@/components/home/ad-carousel";
import { Showcase } from "@/components/home/showcase";
import { Brand } from "@/components/layout/brand";
import { CountrySelector } from "@/components/layout/country-selector";
import { CategoryLinks } from "@/components/home/category-links";
import { Header } from "@/components/layout/header";
import { Visit } from "@/components/visit";
import { currentUserId } from "@/lib/permissions";
import { listCategories } from "@/server/services/public-catalog";

export default async function Home() {
  if (await currentUserId()) redirect("/compte");
  // Une panne du catalogue ne doit pas emporter la page d’accueil.
  const categories = await listCategories().catch(() => []);
  return (
    <>
      <Visit event="home" />
      <Header />
      <main id="contenu">
        <Showcase categories={<CategoryLinks categories={categories} />}>
          <AdCarousel />
        </Showcase>
      </main>
      <footer className="py-8">
        <div className="site-container flex flex-wrap items-center justify-between gap-5 text-sm">
          <Brand compact />
          <nav
            aria-label="Pied de page"
            className="flex flex-wrap gap-x-6 gap-y-2 text-muted-foreground"
          >
            <Link href="/comparaison">Comparer les prix</Link>
            <Link href="/catalogue">Catalogue</Link>
            <Link href="/devenir-fournisseur">Devenir fournisseur</Link>
            <Link href="/demande">Créer un compte</Link>
            <Link href="/connexion">Connexion</Link>
          </nav>
          <CountrySelector placement="pied de page" />
        </div>
      </footer>
    </>
  );
}
