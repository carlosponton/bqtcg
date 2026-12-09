import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { isStoreOwner } from "@/lib/store";
import { formatCOP, whatsappLink } from "@/lib/listings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FulfillmentControl } from "@/components/orders/fulfillment-control";
import type { Order, OrderItem, OrderStatus } from "@/types/database";

export const metadata: Metadata = { title: "Pedidos" };

const dateFmt = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Bogota",
});

const STATUS: Record<OrderStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  paid: { label: "Pagado", variant: "default" },
  pending: { label: "Esperando pago", variant: "secondary" },
  conflict: { label: "Revisar", variant: "destructive" },
  refunded: { label: "Reembolsado", variant: "outline" },
  expired: { label: "Vencido", variant: "outline" },
};

const TABS = [
  { key: "pagados", label: "Pagados", statuses: ["paid", "conflict"] },
  { key: "pendientes", label: "Esperando pago", statuses: ["pending"] },
  { key: "otros", label: "Vencidos / reembolsados", statuses: ["expired", "refunded"] },
] as const;

export default async function PedidosPage({ searchParams }: PageProps<"/panel/pedidos">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/panel/pedidos");
  if (!(await isStoreOwner(user.id))) notFound();

  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.ver) ?? TABS[0];

  const { data: orders } = await supabase
    .from("orders")
    .select("*")
    .in("status", [...tab.statuses])
    .order("created_at", { ascending: false })
    .limit(100);

  const ids = (orders ?? []).map((o) => o.id);
  const { data: items } = ids.length
    ? await supabase.from("order_items").select("*").in("order_id", ids)
    : { data: [] as OrderItem[] };
  const itemsBy = new Map<string, OrderItem[]>();
  for (const i of items ?? []) {
    itemsBy.set(i.order_id, [...(itemsBy.get(i.order_id) ?? []), i]);
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Pedidos</h1>
        <Button asChild variant="outline" size="sm">
          <Link href="/panel">Mis anuncios</Link>
        </Button>
      </header>

      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/panel/pedidos?ver=${t.key}`}
            className={
              t.key === tab.key
                ? "rounded-full bg-foreground px-3 py-1 text-background"
                : "rounded-full border px-3 py-1 text-muted-foreground hover:text-foreground"
            }
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {(orders ?? []).length === 0 ? (
        <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          No hay pedidos aquí.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {(orders as Order[]).map((o) => (
            <li key={o.id} className="rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">
                    {o.buyer_name}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      · #{o.id.slice(0, 8).toUpperCase()} · {dateFmt.format(new Date(o.created_at))}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {o.buyer_email} ·{" "}
                    <a
                      href={whatsappLink(o.buyer_phone, `Hola ${o.buyer_name}, te escribo por tu pedido #${o.id.slice(0, 8).toUpperCase()}.`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline"
                    >
                      {o.buyer_phone}
                    </a>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={STATUS[o.status].variant}>{STATUS[o.status].label}</Badge>
                  <span className="font-semibold tabular-nums">{formatCOP(o.total_cop)}</span>
                </div>
              </div>

              <ul className="mt-3 flex flex-col gap-1 text-sm">
                {(itemsBy.get(o.id) ?? []).map((i) => (
                  <li key={i.id} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">
                      {i.quantity}× {i.card_name}
                      {i.variant_label ? (
                        <span className="text-muted-foreground"> · {i.variant_label}</span>
                      ) : null}
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {formatCOP(i.unit_price_cop * i.quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              <p className="mt-3 text-sm">
                {o.delivery === "shipping" ? (
                  <>
                    <span className="font-medium">Envío</span> ({formatCOP(o.shipping_cop)}):{" "}
                    {o.ship_address}, {o.ship_city}, {o.ship_department}
                  </>
                ) : (
                  <span className="font-medium">Recoge en persona</span>
                )}
                {o.ship_notes ? (
                  <span className="block text-xs text-muted-foreground">Nota: {o.ship_notes}</span>
                ) : null}
              </p>

              {o.status === "conflict" ? (
                <p className="mt-2 text-xs text-destructive">
                  {o.mp_status_detail === "pago_tardio_sin_stock"
                    ? "El pago llegó después de vencer la reserva y ya no había stock: reembolsa desde Mercado Pago o consigue la carta."
                    : "El monto pagado no cuadra con el pedido: revísalo en Mercado Pago."}{" "}
                  Pago MP {o.mp_payment_id}.
                </p>
              ) : null}

              {o.status === "paid" ? (
                <FulfillmentControl orderId={o.id} fulfillment={o.fulfillment} tracking={o.tracking} />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
