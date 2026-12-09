"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { setOrderFulfillment } from "@/lib/orders/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { OrderFulfillment } from "@/types/database";

const OPTIONS: { value: OrderFulfillment; label: string }[] = [
  { value: "new", label: "Por preparar" },
  { value: "ready", label: "Listo para entregar" },
  { value: "shipped", label: "Enviado" },
  { value: "delivered", label: "Entregado" },
  { value: "cancelled", label: "Cancelado" },
];

export function FulfillmentControl({
  orderId,
  fulfillment,
  tracking,
}: {
  orderId: string;
  fulfillment: OrderFulfillment;
  tracking: string | null;
}) {
  const [value, setValue] = useState(fulfillment);
  const [guide, setGuide] = useState(tracking ?? "");
  const [pending, start] = useTransition();
  const dirty = value !== fulfillment || guide !== (tracking ?? "");

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
      <select
        aria-label="Estado del despacho"
        value={value}
        onChange={(e) => setValue(e.target.value as OrderFulfillment)}
        className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
      >
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Input
        aria-label="Guía de envío"
        placeholder="Guía (opcional)"
        value={guide}
        onChange={(e) => setGuide(e.target.value)}
        className="h-8 w-44"
        maxLength={120}
      />
      <Button
        size="sm"
        disabled={!dirty || pending}
        onClick={() =>
          start(async () => {
            const r = await setOrderFulfillment(orderId, value, guide);
            if (r.ok) toast.success("Pedido actualizado");
            else toast.error(r.error ?? "No se pudo guardar");
          })
        }
      >
        Guardar
      </Button>
    </div>
  );
}
