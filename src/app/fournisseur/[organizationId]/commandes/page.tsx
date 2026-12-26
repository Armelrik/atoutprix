import { orderNumber } from "@/features/orders/schema";
import { orderDate, StatusBadge } from "@/features/orders/status-badge";
import { formatXof } from "@/lib/utils";
import { listSupplierOrders } from "@/server/services/supplier-portal";
import { ActionForm } from "../../action-form";
import { readyOrder } from "../../actions";
import { SupplierFrame } from "../../frame";
import { guarded } from "../../guard";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Commandes à préparer",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  const data = await guarded(() => listSupplierOrders(organizationId));
  return (
    <SupplierFrame
      organizationId={organizationId}
      supplier={data}
      tab="/commandes"
    >
      {!data.orders.length && (
        <p className="tour-card">
          Aucune commande pour le moment. Les commandes apparaissent ici une
          fois confirmées par Atoutprix.
        </p>
      )}
      {data.orders.map((o) => (
        <article key={o.id} className="tour-card space-y-3 break-words">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              {orderNumber(o.orderId)} · {formatXof(o.total.toString())} TTC
              livré
            </h2>
            <StatusBadge
              status={o.status === "CONFIRMED" && o.ready ? "READY" : o.status}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Commande du {orderDate(o.createdAt)}
          </p>
          {o.lines.map((l) => (
            <p key={l.id}>
              <b>
                {l.quantity} × {l.productName}
              </b>
              <br />
              {l.variantLabel} · Réf. {l.offer.supplierSku}
              {l.accessories.length > 0 && (
                <>
                  <br />À joindre : {l.accessories.join(", ")}
                </>
              )}
            </p>
          ))}
          {o.contact ? (
            <address className="text-sm not-italic leading-6">
              Livrer à {o.contact.name} ·{" "}
              <a
                className="text-primary underline"
                href={`tel:${o.contact.phone.replace(/[^+\d]/g, "")}`}
              >
                {o.contact.phone}
              </a>
              <br />
              {o.contact.address}, {o.destination}
              {o.contact.note && (
                <>
                  <br />
                  {o.contact.note}
                </>
              )}
            </address>
          ) : (
            <p className="text-sm">Livrée à {o.destination}</p>
          )}
          {o.status === "CONFIRMED" && !o.ready && (
            <ActionForm
              action={readyOrder}
              hidden={{ organizationId, id: o.id }}
              submit="Commande prête à livrer"
            />
          )}
        </article>
      ))}
    </SupplierFrame>
  );
}
