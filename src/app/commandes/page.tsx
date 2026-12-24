import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ordersEnabled } from "@/features/orders/config";
import { orderNumber } from "@/features/orders/schema";
import { orderDate, StatusBadge } from "@/features/orders/status-badge";
import { currentUserId } from "@/lib/permissions";
import { formatXof } from "@/lib/utils";
import { listMyOrders } from "@/server/services/orders";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Mes commandes",
  robots: { index: false, follow: false },
};
export default async function Page() {
  if (!ordersEnabled()) notFound();
  if (!(await currentUserId())) redirect("/connexion?suite=/commandes");
  const orders = await listMyOrders();
  return (
    <DashboardShell active="orders">
      <main id="contenu" className="workspace-content space-y-5">
        <h1>Mes commandes</h1>
        {!orders.length && (
          <section className="tour-card">
            <p className="mb-4">Vous n’avez pas encore de commande.</p>
            <Link className="cta" href="/comparaison">
              Comparer les offres
            </Link>
          </section>
        )}
        <ul className="space-y-3">
          {orders.map((order) => {
            const line = order.supplierOrders[0]?.lines[0];
            return (
              <li key={order.id}>
                <Link
                  href={`/commandes/${order.id}`}
                  className="tour-card flex flex-wrap items-center justify-between gap-4 hover:border-teal-600"
                >
                  <span className="min-w-0">
                    <b className="block break-words">
                      {line?.productName} × {line?.quantity}
                    </b>
                    <span className="mt-1 block text-sm text-muted-foreground">
                      N° {orderNumber(order.id)} · {orderDate(order.createdAt)}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-3">
                    <StatusBadge status={order.status} />
                    <b>{formatXof(order.total.toString())}</b>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </DashboardShell>
  );
}
