import Link from "next/link";
import { Header } from "@/components/layout/header";
import { AccessError } from "@/lib/permissions";
import { requireOrganizationCreation } from "@/lib/permissions/organization";
import { BuyerVerificationPanel } from "./panel";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Vérification des acheteurs",
  robots: { index: false, follow: false },
};
export default async function BuyersPage() {
  let allowed = false;
  try {
    await requireOrganizationCreation("ML");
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
        <h1 className="my-4 text-3xl font-bold">Vérification des acheteurs</h1>
        <p className="mb-8 max-w-3xl text-muted-foreground">
          Seules les entreprises vérifiées voient les tarifs professionnels.
          Contrôlez l’immatriculation et l’identité de l’administrateur avant de
          valider ; chaque décision est motivée et tracée.
        </p>
        {allowed ? (
          <BuyerVerificationPanel />
        ) : (
          <p role="alert">
            Accès réservé aux opérateurs habilités à gérer les entreprises.
          </p>
        )}
      </main>
    </>
  );
}
