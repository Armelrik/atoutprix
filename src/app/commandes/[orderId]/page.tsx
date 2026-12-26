import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ordersEnabled } from "@/features/orders/config";
import { orderNumber, statusLabel } from "@/features/orders/schema";
import { orderDate, StatusBadge } from "@/features/orders/status-badge";
import { currentUserId } from "@/lib/permissions";
import { formatXof } from "@/lib/utils";
import {
  cancelMyOrder,
  getMyOrder,
  OrderError,
} from "@/server/services/orders";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Ma commande",
  robots: { index: false, follow: false },
};
async function cancel(form: FormData) {
  "use server";
  const id = String(form.get("id"));
  let result = "annulee";
  try {
    await cancelMyOrder(id);
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    result = "change";
  }
  redirect(`/commandes/${encodeURIComponent(id)}?envoi=${result}`);
}
const notices = new Map([
  ["ok", "Commande enregistrée. Le stock vous est réservé."],
  ["annulee", "Commande annulée. Le stock a été rendu."],
  ["change", "Cette commande a changé entre-temps. Voici son état actuel."],
]);
const nextStep: Record<string, string> = {
  RESERVED: "Atoutprix vous appelle pour confirmer votre commande.",
  CONFIRMED: "La livraison est en préparation.",
  DELIVERED: "Votre commande vous a été remise.",
  CANCELLED: "Cette commande est annulée. Rien ne vous est demandé.",
  EXPIRED:
    "La commande n’a pas été confirmée à temps. Vous pouvez relancer une comparaison.",
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!ordersEnabled()) notFound();
  if (!(await currentUserId())) redirect("/connexion?suite=/commandes");
  const order = await getMyOrder((await params).orderId);
  if (!order) notFound();
  const notice = notices.get(String((await searchParams).envoi));
  return (
    <DashboardShell active="orders">
      <main id="contenu" className="workspace-content space-y-5">
        <Link
          href="/commandes"
          className="text-sm font-semibold text-primary underline"
        >
          Mes commandes
        </Link>
        <div className="flex flex-wrap items-center gap-4">
          <h1>Commande {orderNumber(order.id)}</h1>
          <StatusBadge status={order.status} />
        </div>
        {notice && (
          <p role="status" className="rounded-xl bg-teal-50 p-4">
            {notice}
          </p>
        )}
        <p>
          {nextStep[order.status]}
          {order.status === "RESERVED" &&
            ` Réservation valable jusqu’au ${orderDate(order.expiresAt)}.`}
        </p>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <section className="tour-card space-y-4">
            {order.supplierOrders
              .flatMap((s) => s.lines)
              .map((line) => (
                <div key={line.id}>
                  <h2 className="text-xl font-semibold">{line.productName}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {line.variantLabel} · {line.unit} × {line.packSize}
                  </p>
                  {line.accessories.length > 0 && (
                    <p className="mt-1 text-sm">
                      Inclus : {line.accessories.join(", ")}
                    </p>
                  )}
                  <p className="mt-3">Quantité : {line.quantity}</p>
                  <p className="text-sm text-muted-foreground">
                    Produits HT {formatXof(line.merchandiseNet.toString())} ·
                    Livraison HT {formatXof(line.deliveryNet.toString())} ·
                    Taxes{" "}
                    {formatXof(
                      line.merchandiseTax.add(line.deliveryTax).toString(),
                    )}
                  </p>
                </div>
              ))}
            <p className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-4">
              <span>Total TTC livré</span>
              <strong className="text-2xl text-primary">
                {formatXof(order.total.toString())}
              </strong>
            </p>
            {order.contact && (
              <address className="break-words text-sm not-italic leading-6">
                {order.contact.name} · {order.contact.phone}
                <br />
                {order.contact.address}, {order.zone.name}, {order.city.name}
                {order.contact.note && (
                  <>
                    <br />
                    {order.contact.note}
                  </>
                )}
              </address>
            )}
          </section>
          <section className="tour-card">
            <h2 className="text-xl font-semibold">Suivi</h2>
            <ol className="mt-4 space-y-4">
              {order.events.map((event) => (
                <li
                  key={event.id}
                  className="border-l-2 border-teal-600 pl-4 text-sm"
                >
                  <b>{statusLabel(event.status)}</b>
                  <span className="block text-muted-foreground">
                    {orderDate(event.createdAt)}
                  </span>
                  {event.note && (
                    <span className="mt-1 block break-words">{event.note}</span>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>
        {order.status === "RESERVED" && (
          <details>
            <summary className="cta secondary">Annuler la commande</summary>
            <form action={cancel} className="mt-3">
              <input type="hidden" name="id" value={order.id} />
              <p className="mb-2 text-sm">
                Le stock sera rendu et l’annulation est définitive.
              </p>
              <button className="font-bold text-red-800 underline">
                Confirmer l’annulation
              </button>
            </form>
          </details>
        )}
      </main>
    </DashboardShell>
  );
}
