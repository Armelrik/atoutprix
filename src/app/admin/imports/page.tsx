import Link from "next/link";
import { Header } from "@/components/layout/header";
import { AccessError, requirePlatformPermission } from "@/lib/permissions";
import { ImportPanel } from "./import-panel";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Imports administrateur",
  robots: { index: false, follow: false },
};
export default async function ImportsPage() {
  let allowed = false;
  try {
    await requirePlatformPermission("imports:review");
    allowed = true;
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
  }
  let canPublish = false;
  if (allowed) {
    try {
      await requirePlatformPermission("catalog:publish");
      canPublish = true;
    } catch (error) {
      if (!(error instanceof AccessError)) throw error;
    }
  }
  return (
    <>
      <Header />
      <main id="contenu" className="site-container py-12">
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-primary">
          Administration
        </p>
        <h1 className="mb-3 text-3xl font-bold">
          Préparer un import CSV ou Excel
        </h1>
        <p className="mb-8 max-w-3xl text-sm leading-7 text-muted-foreground">
          Analysez les colonnes, consultez les doublons et validez le staging.
          La publication dans le catalogue reste une étape distincte.
        </p>
        {allowed ? (
          <ImportPanel canPublish={canPublish} />
        ) : (
          <div className="rounded-xl border border-border p-6">
            <h2 className="font-bold">Accès administrateur requis</h2>
            <p className="mt-2 text-sm">
              Seuls les utilisateurs disposant de la permission de revue des
              imports peuvent consulter ces données.
            </p>
            <Link
              href="/connexion"
              className="mt-4 inline-block text-primary underline"
            >
              Se connecter
            </Link>
          </div>
        )}
      </main>
    </>
  );
}
