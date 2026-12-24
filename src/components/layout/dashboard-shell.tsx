import Link from "next/link";
import {
  ArrowLeft,
  ChartNoAxesCombined,
  LayoutDashboard,
  PackageSearch,
  ShoppingBag,
  Store,
  UserRound,
} from "lucide-react";
import { ordersEnabled } from "@/features/orders/config";
import { Brand } from "./brand";
import { CountrySelector } from "./country-selector";
import { AccountLink } from "./account-link";

export function DashboardShell({
  children,
  active,
  admin = false,
}: {
  children: React.ReactNode;
  active: "comparison" | "orders" | "supplier" | "account" | "admin";
  admin?: boolean;
}) {
  const links = [
    {
      href: "/comparaison",
      label: "Comparaison",
      key: "comparison",
      Icon: ChartNoAxesCombined,
    },
    {
      href: "/catalogue",
      label: "Catalogue",
      key: "catalog",
      Icon: PackageSearch,
    },
    ...(ordersEnabled()
      ? [
          {
            href: "/commandes",
            label: "Commandes",
            key: "orders",
            Icon: ShoppingBag,
          },
        ]
      : []),
    { href: "/compte", label: "Mon compte", key: "account", Icon: UserRound },
    {
      href: "/entreprise",
      label: "Entreprise",
      key: "enterprise",
      Icon: LayoutDashboard,
    },
    ...(active === "supplier"
      ? [
          {
            href: "/fournisseur",
            label: "Fournisseur",
            key: "supplier",
            Icon: Store,
          },
        ]
      : []),
    { href: "/demo", label: "Visite guidée", key: "demo", Icon: PackageSearch },
    ...(admin
      ? [
          {
            href: "/admin",
            label: "Administration",
            key: "admin",
            Icon: LayoutDashboard,
          },
        ]
      : []),
  ];
  return (
    <div className="workspace-backdrop">
      <div className="workspace-frame">
        <aside className="workspace-sidebar">
          <Brand compact />
          <p className="mt-8 mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.2em] text-muted-foreground">
            Votre espace
          </p>
          <nav aria-label="Navigation de l’espace" className="workspace-nav">
            {links.map(({ href, label, key, Icon }) => (
              <Link
                key={key}
                href={href}
                aria-current={active === key ? "page" : undefined}
                className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm"
              >
                <Icon size={17} />
                {label}
              </Link>
            ))}
          </nav>
          <Link
            href="/"
            className="mt-auto flex items-center gap-2 px-3 pt-8 text-xs text-muted-foreground"
          >
            <ArrowLeft size={15} />
            Retour à l’accueil
          </Link>
        </aside>
        <div className="min-w-0">
          <div className="workspace-toolbar">
            <span className="text-xs text-muted-foreground">
              Atoutprix / Votre espace
            </span>
            <div className="flex items-center gap-4">
              <CountrySelector placement="en-tête" />
              <AccountLink />
            </div>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
