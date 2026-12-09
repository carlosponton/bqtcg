import { z } from "zod";

import { emailSchema } from "@/lib/validation/auth";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Máximo ${max} caracteres.` })
    .optional()
    .transform((v) => (v ? v : undefined));

export const cartLinesSchema = z
  .array(
    z.object({
      listingId: z.uuid(),
      variantKey: z.string().max(80).nullable(),
      quantity: z.int().min(1).max(99),
    }),
  )
  .min(1, { error: "Tu carrito está vacío." })
  .max(50, { error: "Máximo 50 productos por pedido." });

export const checkoutSchema = z
  .object({
    buyer_name: z
      .string()
      .trim()
      .min(2, { error: "Escribe tu nombre completo." })
      .max(120),
    buyer_email: emailSchema,
    buyer_phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9 ]{7,20}$/, { error: "Celular no válido (sólo números)." }),
    delivery: z.enum(["shipping", "pickup"], { error: "Elige cómo recibir tu pedido." }),
    ship_department: optionalText(60),
    ship_city: optionalText(80),
    ship_address: optionalText(200),
    ship_notes: optionalText(300),
    accept: z.literal("on", { error: "Debes aceptar los términos para continuar." }),
  })
  .superRefine((v, ctx) => {
    if (v.delivery !== "shipping") return;
    if (!v.ship_department)
      ctx.addIssue({ code: "custom", path: ["ship_department"], message: "Falta el departamento." });
    if (!v.ship_city)
      ctx.addIssue({ code: "custom", path: ["ship_city"], message: "Falta la ciudad o municipio." });
    if (!v.ship_address || v.ship_address.length < 5)
      ctx.addIssue({ code: "custom", path: ["ship_address"], message: "Escribe la dirección completa." });
  });

export type CheckoutInput = z.infer<typeof checkoutSchema>;
