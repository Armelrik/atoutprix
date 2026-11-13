import Link from "next/link";
import { CountrySelector } from "./country-selector";
import { Brand } from "./brand";
import { AccountLink } from "./account-link";
export function Header() {
  return (
    <>
      <div className="border-b bg-teal-950 px-5 py-2 text-center text-xs text-teal-50">
        Vos achats. Le prix, en toute clarté.{" "}
        <span className="hidden sm:inline">Particuliers & entreprises.</span>
      </div>
      <header className="public-header border-b border-border bg-white">
        <div className="mx-auto flex max-w-7xl site-container items-center justify-between gap-5 px-5 py-3 md:px-8">
          <Brand />
          <nav
            aria-label="Navigation principale"
            className="hidden items-center gap-7 text-sm font-medium xl:flex"
          >
            <Link href="/comparaison" className="hover:text-primary">
              Comparer les prix
            </Link>
            <Link href="/catalogue" className="hover:text-primary">
              Catalogue
            </Link>
            <Link href="/#entreprises" className="hover:text-primary">
              Entreprises
            </Link>
            <Link href="/#fonctionnement" className="hover:text-primary">
              Comment ça marche
            </Link>
          </nav>
          <div className="flex items-center gap-2 sm:gap-4">
            <CountrySelector placement="en-tête" />
            <AccountLink />
          </div>
        </div>
        <nav
          aria-label="Navigation mobile"
          className="site-container flex gap-6 overflow-x-auto border-t border-border px-5 py-3 text-xs font-semibold whitespace-nowrap xl:hidden"
        >
          <Link href="/comparaison">Comparer les prix</Link>
          <Link href="/catalogue">Catalogue</Link>
          <Link href="/#entreprises">Entreprises</Link>
          <Link href="/#fonctionnement">Comment ça marche</Link>
        </nav>
      </header>
    </>
  );
}
