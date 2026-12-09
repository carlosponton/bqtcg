import type { Metadata } from "next";
import Link from "next/link";

import {
  CONTACT_EMAIL,
  LEGAL_UPDATED,
  MIN_AGE,
  SITE_NAME,
} from "@/lib/site";

export const metadata: Metadata = {
  title: "Términos y Condiciones",
  description: `Condiciones de uso de ${SITE_NAME}.`,
};

export default function TerminosPage() {
  return (
    <article className="mx-auto max-w-2xl px-4 py-10 text-sm leading-relaxed [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:tracking-tight [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1">
      <h1 className="text-2xl font-semibold tracking-tight">
        Términos y Condiciones
      </h1>
      <p className="mt-1 text-xs text-muted-foreground">
        Última actualización: {LEGAL_UPDATED}
      </p>

      <h2>1. Qué es {SITE_NAME}</h2>
      <p>
        {SITE_NAME} es una tienda en línea de cartas de Pokémon TCG en
        Colombia. Los productos los vende directamente la tienda. Cualquier
        persona puede comprar (no hace falta cuenta); con cuenta, además, puedes
        armar colecciones y decks.
      </p>

      <h2>2. Compras, pagos y entregas</h2>
      <ul>
        <li>
          Los precios están en pesos colombianos (COP). El pago se hace con
          Mercado Pago (tarjeta, PSE o saldo de Mercado Pago); no recibimos ni
          guardamos los datos de tu tarjeta o cuenta bancaria.
        </li>
        <li>
          Al iniciar el pago apartamos las cartas por un tiempo limitado. Si el
          pago no se completa a tiempo, vuelven a la venta. El pedido queda
          confirmado cuando Mercado Pago aprueba el pago.
        </li>
        <li>
          Puedes recibir tu pedido por envío a domicilio en Colombia (con el
          costo indicado al pagar) o recogerlo en persona sin costo; te
          contactamos al celular que indiques para coordinar.
        </li>
        <li>
          Si un pago se aprueba y no podemos entregar el producto, te
          devolvemos el dinero. Para dudas o reclamos escribe a{" "}
          {CONTACT_EMAIL}.
        </li>
      </ul>

      <h2>3. Quién puede usarla</h2>
      <p>
        Debes tener al menos {MIN_AGE} años. Entre {MIN_AGE} y 18 años necesitas
        la autorización de tu padre, madre o representante legal, quien acepta
        estos términos en tu nombre. Al registrarte declaras que la información
        que entregas es veraz y que la cuenta es personal.
      </p>

      <h2>4. Publicaciones y conducta</h2>
      <ul>
        <li>
          Publica solo cartas que posees y que puedes entregar. Los anuncios de
          venta o cambio requieren al menos una foto real de la carta.
        </li>
        <li>
          No se permite contenido engañoso, ofensivo, ilegal, spam, ni el uso de
          la plataforma para estafar.
        </li>
        <li>
          Eres responsable del contenido que publicas (textos y fotos) y nos
          autorizas a mostrarlo dentro de la plataforma.
        </li>
      </ul>

      <h2>5. Reputación y reportes</h2>
      <p>
        Tras un trato confirmado por ambas partes, cada una puede dejar una
        reseña de la otra. Puedes reportar anuncios o usuarios. Podemos ocultar
        contenido o suspender cuentas que incumplan estos términos, sin previo
        aviso cuando sea necesario para proteger a la comunidad.
      </p>

      <h2>6. Disponibilidad</h2>
      <p>
        El servicio se ofrece «tal cual», sin garantía de disponibilidad
        continua. Podemos cambiar, suspender o descontinuar funciones en
        cualquier momento.
      </p>

      <h2>7. Limitación de responsabilidad</h2>
      <p>
        En la máxima medida permitida por la ley, {SITE_NAME} y sus operadores no
        responden por daños derivados de las transacciones entre usuarios, de la
        imposibilidad de usar el servicio, ni del contenido publicado por
        terceros.
      </p>

      <h2>8. Datos personales</h2>
      <p>
        El tratamiento de tus datos se rige por nuestra{" "}
        <Link href="/privacidad" className="underline underline-offset-2">
          Política de Tratamiento de Datos Personales
        </Link>
        .
      </p>

      <h2>9. Cambios y contacto</h2>
      <p>
        Podemos actualizar estos términos; los cambios relevantes se avisarán en
        la plataforma. Para dudas: {CONTACT_EMAIL}.
      </p>
    </article>
  );
}
