"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Trash2Icon } from "lucide-react";

import { removeLine, setLineQuantity, useCart } from "@/lib/cart";
import { formatCOP } from "@/lib/listings";
import { getCartQuote, startCheckout, type CheckoutState } from "@/lib/orders/actions";
import type { QuoteLine } from "@/lib/orders/quote";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CardThumb } from "@/components/cards/card-thumb";
import { QuantityStepper } from "@/components/cart/quantity-stepper";
import { cn } from "@/lib/utils";

export function CartView({
  paymentsEnabled,
  shippingCost,
  pickupCity,
  buyer,
}: {
  paymentsEnabled: boolean;
  shippingCost: number;
  pickupCity: string | null;
  buyer: { name: string; email: string } | null;
}) {
  const cart = useCart();
  const [quote, setQuote] = useState<QuoteLine[] | null>(null);
  const [loading, startLoading] = useTransition();
  const [delivery, setDelivery] = useState<"shipping" | "pickup">("shipping");
  const [state, action, submitting] = useActionState<CheckoutState, FormData>(
    startCheckout,
    {},
  );

  const cartJson = JSON.stringify(cart);
  useEffect(() => {
    const lines = JSON.parse(cartJson);
    startLoading(async () => {
      setQuote(lines.length ? await getCartQuote(lines) : []);
    });
    // Tras un error de stock, refresca precios y disponibilidad.
  }, [cartJson, state]);

  if (cart.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-10 text-center">
        <p className="text-sm text-muted-foreground">Tu carrito está vacío.</p>
        <Button asChild className="mt-4">
          <Link href="/explorar">Ver la tienda</Link>
        </Button>
      </div>
    );
  }

  const lines = quote ?? [];
  const problems = lines.filter((l) => l.unitPrice == null || l.available < l.quantity);
  const subtotal = lines.reduce(
    (n, l) => n + (l.unitPrice ?? 0) * Math.min(l.quantity, l.available),
    0,
  );
  const shipping = delivery === "shipping" ? shippingCost : 0;
  const canPay = paymentsEnabled && quote !== null && problems.length === 0 && !loading;
  const fe = state.fieldErrors ?? {};
  const v = state.values ?? {};

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_minmax(0,360px)]">
      {/* Productos */}
      <ul className="flex flex-col divide-y self-start rounded-xl border">
        {quote === null
          ? cart.map((l) => (
              <li key={`${l.listingId}${l.variantKey}`} className="h-24 animate-pulse bg-muted/40" />
            ))
          : lines.map((l) => {
              const unavailable = l.unitPrice == null || l.available === 0;
              const short = !unavailable && l.available < l.quantity;
              return (
                <li key={l.id} className="flex gap-3 p-3">
                  <Link href={`/anuncio/${l.listingId}`} className="shrink-0">
                    <CardThumb src={l.imageUrl} alt={l.cardName} className="w-14" />
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Link
                      href={`/anuncio/${l.listingId}`}
                      className="truncate text-sm font-medium hover:underline"
                    >
                      {l.cardName}
                    </Link>
                    {l.variantLabel ? (
                      <p className="text-xs text-muted-foreground">{l.variantLabel}</p>
                    ) : null}
                    {unavailable ? (
                      <p className="text-xs font-medium text-destructive">
                        Ya no está disponible. Quítalo para continuar.
                      </p>
                    ) : short ? (
                      <p className="text-xs font-medium text-destructive">
                        Sólo quedan {l.available}.{" "}
                        <button
                          type="button"
                          className="underline"
                          onClick={() => setLineQuantity(l.id, l.available)}
                        >
                          Ajustar
                        </button>
                      </p>
                    ) : null}
                    <div className="mt-auto flex items-center justify-between gap-2">
                      {unavailable || l.variantKey === null ? (
                        <span className="text-xs text-muted-foreground">
                          {l.variantKey === null && !unavailable ? "1 unidad" : ""}
                        </span>
                      ) : (
                        <QuantityStepper
                          value={l.quantity}
                          max={Math.max(l.quantity, l.available)}
                          onChange={(n) => setLineQuantity(l.id, n)}
                        />
                      )}
                      <span className="text-sm font-semibold tabular-nums">
                        {l.unitPrice != null ? formatCOP(l.unitPrice * l.quantity) : "—"}
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Quitar ${l.cardName}`}
                    onClick={() => removeLine(l.id)}
                  >
                    <Trash2Icon />
                  </Button>
                </li>
              );
            })}
      </ul>

      {/* Datos y pago */}
      <form action={action} className="flex flex-col gap-4 self-start rounded-xl border p-4">
        <input type="hidden" name="cart" value={cartJson} />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">¿Cómo lo recibes?</legend>
          <DeliveryOption
            checked={delivery === "shipping"}
            onSelect={() => setDelivery("shipping")}
            value="shipping"
            title="Envío a domicilio"
            detail={`A toda Colombia · ${formatCOP(shippingCost)}`}
          />
          <DeliveryOption
            checked={delivery === "pickup"}
            onSelect={() => setDelivery("pickup")}
            value="pickup"
            title="Recoger en persona"
            detail={`Gratis${pickupCity ? ` · ${pickupCity}` : ""} · coordinamos por tu celular`}
          />
        </fieldset>

        <Field id="buyer_name" label="Nombre completo" error={fe.buyer_name}>
          <Input id="buyer_name" name="buyer_name" autoComplete="name" defaultValue={v.buyer_name ?? buyer?.name} required />
        </Field>
        <Field id="buyer_email" label="Correo" error={fe.buyer_email}>
          <Input id="buyer_email" name="buyer_email" type="email" autoComplete="email" defaultValue={v.buyer_email ?? buyer?.email} required />
        </Field>
        <Field id="buyer_phone" label="Celular (WhatsApp)" error={fe.buyer_phone}>
          <Input id="buyer_phone" name="buyer_phone" defaultValue={v.buyer_phone} type="tel" inputMode="tel" autoComplete="tel" placeholder="300 123 4567" required />
        </Field>

        {delivery === "shipping" ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field id="ship_department" label="Departamento" error={fe.ship_department}>
                <Input id="ship_department" name="ship_department" defaultValue={v.ship_department} autoComplete="address-level1" required />
              </Field>
              <Field id="ship_city" label="Ciudad / municipio" error={fe.ship_city}>
                <Input id="ship_city" name="ship_city" defaultValue={v.ship_city} autoComplete="address-level2" required />
              </Field>
            </div>
            <Field id="ship_address" label="Dirección" error={fe.ship_address}>
              <Input id="ship_address" name="ship_address" defaultValue={v.ship_address} autoComplete="street-address" placeholder="Calle 00 # 00-00, barrio, apto" required />
            </Field>
          </>
        ) : null}
        <Field id="ship_notes" label="Notas (opcional)" error={fe.ship_notes}>
          <Textarea id="ship_notes" name="ship_notes" defaultValue={v.ship_notes} rows={2} maxLength={300} />
        </Field>

        <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t pt-3 text-sm">
          <dt className="text-muted-foreground">Productos</dt>
          <dd className="tabular-nums">{formatCOP(subtotal)}</dd>
          <dt className="text-muted-foreground">Envío</dt>
          <dd className="tabular-nums">{shipping ? formatCOP(shipping) : "Gratis"}</dd>
          <dt className="font-semibold">Total</dt>
          <dd className="font-semibold tabular-nums">{formatCOP(subtotal + shipping)}</dd>
        </dl>

        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input type="checkbox" name="accept" required className="mt-0.5" />
          <span>
            Acepto los{" "}
            <Link href="/terminos" className="underline" target="_blank">términos</Link> y la{" "}
            <Link href="/privacidad" className="underline" target="_blank">política de privacidad</Link>.
          </span>
        </label>
        {fe.accept ? <p className="text-xs text-destructive">{fe.accept}</p> : null}

        {state.error ? (
          <p role="alert" className="text-sm text-destructive">{state.error}</p>
        ) : null}

        <Button type="submit" size="lg" disabled={!canPay || submitting}>
          {submitting ? "Redirigiendo a Mercado Pago…" : "Pagar con Mercado Pago"}
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          {paymentsEnabled
            ? "Pagas con tarjeta, PSE o saldo de Mercado Pago. Apartamos tus cartas por 30 minutos mientras pagas."
            : "Los pagos en línea todavía no están disponibles."}
        </p>
      </form>
    </div>
  );
}

function DeliveryOption({
  checked,
  onSelect,
  value,
  title,
  detail,
}: {
  checked: boolean;
  onSelect: () => void;
  value: string;
  title: string;
  detail: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 transition-colors",
        checked ? "border-primary bg-primary/5 ring-2 ring-primary/30" : "hover:border-foreground/30",
      )}
    >
      <input
        type="radio"
        name="delivery"
        value={value}
        checked={checked}
        onChange={onSelect}
        className="mt-1"
      />
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
    </label>
  );
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
