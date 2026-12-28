"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSelection } from "@/components/home/selection";
import { views } from "@/components/home/views";
import { AccountLink } from "./account-link";
import { Brand } from "./brand";
import { CountrySelector } from "./country-selector";

/** Navigation publique : liens et action principale suivent le profil choisi sur l'accueil. */
export function Header() {
  const { identity, role } = useSelection();
  const path = usePathname();
  const { profile } = views[identity][role];
  const demo = [`/demo?profil=${profile}`, "Démo"];
  const links =
    role === "Fournisseur"
      ? [
          ["/devenir-fournisseur", "Vendre sur Atoutprix"],
          ["/catalogue", "Catalogue"],
          demo,
        ]
      : [
          ["/comparaison", "Comparer les prix"],
          ["/catalogue", "Catalogue"],
          identity === "Entreprise"
            ? ["/entreprise", "Espace entreprise"]
            : ["/#fonctionnement", "Comment ça marche"],
          demo,
        ];
  const account = `/demande?profil=${profile}`;
  const action =
    role === "Fournisseur" ? "Devenir fournisseur" : "Créer un compte";
  const items = links.map(([href, label]) => (
    <Link
      key={label}
      href={href}
      aria-current={path === href ? "page" : undefined}
    >
      {label}
    </Link>
  ));
  return (
    <header className="public-header">
      <div className="site-container flex items-center justify-between gap-5 py-3">
        <Brand compact />
        <nav
          aria-label="Navigation principale"
          className="public-links hidden gap-7 text-sm whitespace-nowrap xl:flex"
        >
          {items}
        </nav>
        <div className="flex items-center gap-3">
          <div className="hidden sm:block">
            <CountrySelector placement="en-tête" />
          </div>
          <AccountLink />
          <Link href={account} className="public-action hidden sm:block">
            {action}
          </Link>
        </div>
      </div>
      <nav
        aria-label="Navigation mobile"
        className="public-links site-container flex gap-6 overflow-x-auto pb-3 text-sm whitespace-nowrap xl:hidden"
      >
        {items}
        <Link href={account} className="sm:hidden">
          {action}
        </Link>
      </nav>
    </header>
  );
}
