import Link from "next/link";
import { Header } from "@/components/layout/header";
import { AccessError, requirePlatformPermission } from "@/lib/permissions";
import { OfferImportPanel } from "./panel";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Import des offres fournisseur",
  robots: { index: false, follow: false },
};
export default async function OfferImportPage() {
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
        <Link href="/admin/offres" className="text-primary underline">
          Fournisseurs et offres
        </Link>
        <h1 className="my-4 text-3xl font-bold">Import des offres</h1>
        <p className="mb-8 max-w-3xl text-muted-foreground">
          Chargez le fichier de prix, stocks et livraisons d’un fournisseur.
          L’aperçu n’écrit rien ; la publication est tout ou rien et n’efface
          aucune offre absente du fichier.
        </p>
        {allowed ? (
          <OfferImportPanel />
        ) : (
          <p role="alert">
            Accès réservé aux comptes autorisés à gérer les offres.
          </p>
        )}
      </main>
    </>
  );
}
