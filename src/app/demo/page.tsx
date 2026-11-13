import Link from "next/link";
import { Header } from "@/components/layout/header";
import { Comparator } from "@/components/comparison/comparator";
export const metadata = {
  title: "Démonstration — Atoutprix",
  robots: { index: false, follow: false },
};
export default function DemoPage() {
  return (
    <>
      <Header />
      <main id="contenu" className="site-container py-12">
        <div className="mb-8 rounded-2xl border-2 border-amber-400 bg-amber-50 p-6">
          <p className="text-sm font-bold uppercase tracking-widest">
            DÉMO — données fictives — aucune offre commerciale
          </p>
          <h1 className="my-4 text-3xl font-bold">
            Comparer les références du bulletin 2021
          </h1>
          <p className="leading-7">
            Les désignations proviennent des XLS fournis. Les montants de
            référence sont des statistiques historiques de 2021, pas des prix
            actuels. Les fournisseurs, taxes, stocks, paliers et conditions de
            livraison sont simulés pour présenter le fonctionnement du
            comparateur.
          </p>
          <p className="mt-3">
            Choisissez une référence, « Bamako — DÉMO », une zone, puis comparez
            1 et 10 unités. Aucun achat ni réservation n’est possible ici.
          </p>
          <p className="mt-3">
            Le mode professionnel nécessite le compte de présentation connecté.
            Tous les résultats de cette page sont fictifs.
          </p>
          <Link
            href="/catalogue"
            className="mt-4 inline-block text-primary underline"
          >
            Revenir au catalogue réel
          </Link>
        </div>
        <Comparator demo country="ML" />
      </main>
    </>
  );
}
