import { OfferImportPanel } from "@/app/admin/offres/import/panel";
import { catalogReferences } from "@/server/services/supplier-portal";
import { SupplierFrame } from "../../frame";
import { guarded } from "../../guard";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Importer mes offres",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const data = await guarded(() => catalogReferences(organizationId));
  const closed = ["SUSPENDED", "REJECTED"].includes(data.status);
  return (
    <SupplierFrame
      organizationId={organizationId}
      supplier={data}
      tab="/import"
    >
      <p>
        L’aperçu n’enregistre rien. La publication met à jour les offres du
        fichier et laisse les autres inchangées.
      </p>
      {!closed && <OfferImportPanel supplierId={organizationId} />}
      <details className="tour-card">
        <summary className="cursor-pointer font-semibold">
          Références Atoutprix à recopier dans votre fichier (
          {data.variants.length})
        </summary>
        <ul className="mt-4 space-y-3 text-sm">
          {data.variants.map((v) => (
            <li key={v.sku} className="break-words">
              <code className="font-semibold">{v.sku}</code>
              <span className="block text-muted-foreground">
                {v.product.name} · {v.label}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </SupplierFrame>
  );
}
