import Link from "next/link";
import { Header } from "@/components/layout/header";
import { AccessError, requirePlatformPermission } from "@/lib/permissions";
import { CommercePanel } from "./panel";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Fournisseurs et offres",
  robots: { index: false, follow: false },
};
export default async function OffersPage() {
  let allowed = false;
  try {
    await requirePlatformPermission("offers:manage");
    allowed = true;
  } catch (e) {
    if (!(e instanceof AccessError)) throw e;
  }
  return (
    <>
      <Header />
      <main id="contenu" className="site-container py-12">
        <Link href="/admin" className="text-primary underline">
          Administration
        </Link>
        <h1 className="my-4 text-3xl font-bold">Fournisseurs et offres</h1>
        <p className="mb-8 text-muted-foreground">
          Gérez les fournisseurs, leurs tarifs et les zones réellement
          desservies. Les identités fournisseurs restent privées.{" "}
          <Link href="/admin/offres/import" className="text-primary underline">
            Importer un fichier d’offres
          </Link>
        </p>
        {allowed ? (
          <CommercePanel />
        ) : (
          <p role="alert">
            Accès réservé aux comptes autorisés à gérer les offres.
          </p>
        )}
      </main>
    </>
  );
}
