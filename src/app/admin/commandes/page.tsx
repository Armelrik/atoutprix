import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ordersEnabled } from "@/features/orders/config";
import {
  adminTransitions,
  orderNumber,
  orderStatuses,
} from "@/features/orders/schema";
import { orderDate, StatusBadge } from "@/features/orders/status-badge";
import { AccessError } from "@/lib/permissions";
import { formatXof } from "@/lib/utils";
import { listOrders, moveOrder, OrderError } from "@/server/services/orders";
export const dynamic = "force-dynamic";
export const metadata = { title: "Commandes", robots: { index: false } };
const path = "/admin/commandes";
async function decide(form: FormData) {
  "use server";
  const to = z
    .enum(
      Object.keys(adminTransitions) as [
        keyof typeof adminTransitions,
        ...(keyof typeof adminTransitions)[],
      ],
    )
    .parse(form.get("decision"));
  let result: string = to;
  try {
    await moveOrder(
      z.uuid().parse(form.get("id")),
      to,
      String(form.get("note") ?? ""),
    );
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    result = "change";
  }
  redirect(
    `${path}?${new URLSearchParams({ etat: String(form.get("etat") ?? ""), envoi: result })}`,
  );
}
const notices = new Map([
  ["CONFIRMED", "Commande confirmée. Le client la voit dans son suivi."],
  ["DELIVERED", "Commande livrée. Le stock du fournisseur est à jour."],
  ["CANCELLED", "Commande annulée. Le stock a été rendu."],
  [
    "change",
    "Action impossible : la commande a changé entre-temps ou la raison de l’annulation manque.",
  ],
]);
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!ordersEnabled()) notFound();
  const params = await searchParams;
  const tabs = [...Object.entries(orderStatuses), ["all", "Toutes"]];
  const [key, label] = tabs.find(([k]) => k === params.etat) ?? tabs[0];
  let orders: Awaited<ReturnType<typeof listOrders>>;
  try {
    orders = await listOrders(key);
  } catch (error) {
    if (error instanceof AccessError) redirect("/compte");
    throw error;
  }
  const notice = notices.get(String(params.envoi));
  return (
    <DashboardShell active="admin" admin>
      <main id="contenu" className="workspace-content space-y-5">
        <Link
          href="/admin"
          className="text-sm font-semibold text-primary underline"
        >
          Administration
        </Link>
        <h1>Commandes</h1>
        {notice && (
          <p
            role="status"
            className="rounded-xl bg-amber-50 p-4 text-amber-950"
          >
            {notice}
          </p>
        )}
        <nav aria-label="État des commandes" className="flex flex-wrap gap-2">
          {tabs.map(([id, text]) => (
            <Link
              key={id}
              href={`${path}?etat=${id}`}
              aria-current={key === id ? "page" : undefined}
              className="rounded-full border border-border bg-white px-4 py-2 text-sm aria-[current=page]:bg-teal-900! aria-[current=page]:text-white"
            >
              {text}
            </Link>
          ))}
        </nav>
        <h2 className="font-semibold">
          {label} · {orders.length === 100 ? "100 premières" : orders.length}
        </h2>
        {!orders.length && (
          <p className="tour-card">Aucune commande dans cette rubrique.</p>
        )}
        {orders.map((order) => (
          <article key={order.id} className="tour-card space-y-4 break-words">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xl font-semibold">
                {orderNumber(order.id)} · {formatXof(order.total.toString())}
              </h3>
              <StatusBadge
                status={
                  order.status === "CONFIRMED" &&
                  order.events.some((e) => e.status === "READY")
                    ? "READY"
                    : order.status
                }
              />
            </div>
            <p className="text-sm text-muted-foreground">
              Reçue le {orderDate(order.createdAt)}
              {order.status === "RESERVED" &&
                ` · à confirmer avant le ${orderDate(order.expiresAt)}`}
            </p>
            <div className="grid gap-4 text-sm leading-6 md:grid-cols-2">
              <div>
                <h4 className="font-semibold">Client</h4>
                {order.contact && (
                  <p>
                    {order.contact.name} ·{" "}
                    <a
                      className="text-primary underline"
                      href={`tel:${order.contact.phone.replace(/[^+\d]/g, "")}`}
                    >
                      {order.contact.phone}
                    </a>
                    <br />
                    {order.contact.address}, {order.zone.name},{" "}
                    {order.city.name}
                    {order.contact.note && (
                      <>
                        <br />
                        {order.contact.note}
                      </>
                    )}
                  </p>
                )}
                <p>{order.user.email}</p>
              </div>
              {order.supplierOrders.map((supplier) => (
                <div key={supplier.organization.legalName}>
                  <h4 className="font-semibold">
                    Fournisseur : {supplier.organization.legalName}
                  </h4>
                  {supplier.lines.map((line) => (
                    <p key={line.id}>
                      {line.productName} · {line.variantLabel} × {line.quantity}
                      {line.accessories.length > 0 &&
                        ` · avec ${line.accessories.join(", ")}`}
                      <br />
                      Réf. {line.offer.supplierSku}
                    </p>
                  ))}
                </div>
              ))}
            </div>
            {(order.status === "RESERVED" || order.status === "CONFIRMED") && (
              <div className="flex flex-wrap items-start gap-3">
                <form action={decide}>
                  <input type="hidden" name="id" value={order.id} />
                  <input type="hidden" name="etat" value={key} />
                  <button
                    className="cta"
                    name="decision"
                    value={
                      order.status === "RESERVED" ? "CONFIRMED" : "DELIVERED"
                    }
                  >
                    {order.status === "RESERVED"
                      ? "Confirmer la commande"
                      : "Marquer comme livrée"}
                  </button>
                </form>
                <details>
                  <summary className="cta secondary">Annuler</summary>
                  <form action={decide} className="mt-3 space-y-3">
                    <input type="hidden" name="id" value={order.id} />
                    <input type="hidden" name="etat" value={key} />
                    <label>
                      Raison, visible par le client
                      <input
                        name="note"
                        required
                        minLength={3}
                        maxLength={500}
                      />
                    </label>
                    <button
                      className="font-bold text-red-800 underline"
                      name="decision"
                      value="CANCELLED"
                    >
                      Confirmer l’annulation
                    </button>
                  </form>
                </details>
              </div>
            )}
          </article>
        ))}
      </main>
    </DashboardShell>
  );
}
