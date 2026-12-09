@AGENTS.md

# El Cambista TCG

**Tienda personal** de cartas de Pokémon TCG en Colombia (desde 2026-12-08;
antes era un marketplace comunitario de vender / cambiar / "busco"). Sólo la
cuenta de la tienda (`profiles.is_store`) publica, y sólo anuncios de **venta**;
los demás usuarios se registran para armar colecciones y decks. Se compra con
**carrito + Mercado Pago (Checkout Pro)**, como invitado (ver "Pagos con
Mercado Pago" en el Roadmap). Dominio: `elcambistatcg.com`.
(Antes se llamaba "TCG Barranquilla" y arrancó solo en esa ciudad; el rebrand
vive en `feat/rediseño-el-cambista`.)

## Stack

- Next.js 16 (App Router, TS) + Tailwind v4 + shadcn/ui (base `radix-nova`)
- Supabase: Postgres + Auth + Storage + RLS
- pnpm. Deploy previsto en Vercel + Supabase Cloud.

## Marca y diseño

- Nombre en `SITE_NAME` (`@/lib/site`) — no hardcodear "El Cambista TCG".
- Paleta "papel cálido" en `src/app/globals.css` (`:root` claro + `.dark` cálido,
  hex, no OKLCH): fondo `#fff8f0`, `--primary` rojo `#e63946`, token extra
  `--gold` `#f4a935` (`bg-gold` / `text-gold`). `--radius` 0.5rem.
- Fuente: `Plus_Jakarta_Sans` (`--font-sans`) vía `next/font/google` en el layout.
- Logo (isotipo globo + carta): `@/components/brand/logo` (`Logo`, `LogoMark`);
  ilustración del hero: `@/components/brand/trade-cart` (`TradeCart`, SVG con
  `var(--...)`, decorativa). `icon.tsx` / `apple-icon.tsx` / `opengraph-image.tsx`
  usan el isotipo (SVG plano, sin degradado, para Satori).

## Convenciones

- **Next.js 16**: el antiguo `middleware` es `proxy` (`src/proxy.ts`, runtime Node).
  `cookies()` / `headers()` / `params` / `searchParams` son asíncronos (`await`).
- Tres clientes de Supabase según contexto:
  - `@/lib/supabase/client` → componentes `"use client"`
  - `@/lib/supabase/server` → Server Components / Actions / Route Handlers
  - `@/lib/supabase/proxy` → sólo `src/proxy.ts` (refresco de sesión)
- Mutaciones vía **Server Actions** en `@/lib/**/actions.ts` (`"use server"`),
  validando con **Zod** (`@/lib/validation`). Formularios con `useActionState`.
- UI y textos en **español**. Componentes shadcn en `src/components/ui` (no editar
  a mano salvo necesidad; re-generar con `pnpm dlx shadcn@latest add`).
- Rutas protegidas: prefijos en `PROTECTED_PREFIXES` (`@/lib/site`), aplicados en
  `src/proxy.ts`.

## Base de datos

- Migraciones SQL versionadas en `supabase/migrations/`. Tras cambiar el esquema,
  regenerar `src/types/database.ts` con `supabase gen types`.
- `profiles` (1:1 con `auth.users`): trigger `handle_new_user` crea la fila;
  `onboarding_completed` marca si pasó por `/bienvenido`. RLS activo; columnas
  `is_verified` / `rating_*` no son editables por el usuario (grants por columna).

## Fase 1 (en curso)

- **Colecciones** (dos niveles): `collections` (carpeta con `name`,
  `visibility` = `private` | `unlisted` | `public`, `share_token`, `is_default`)
  → `collection_items` (`collection_id` FK, sin precio/foto). Cada perfil recibe
  una colección "Mi colección" por defecto (trigger `profiles_default_collection`
  + backfill). Borrar una colección reparenta sus cartas a la de por defecto
  (trigger `collections_reparent_items`); la de por defecto no se puede borrar
  (RLS). `/c/[token]` (RPC `get_collection_by_token`, sólo unlisted/public) y
  `get_public_collections(username)` para el perfil. Páginas: `/coleccion` (lista),
  `/coleccion/[id]` (una), `/coleccion/agregar?c=<id>`.
- **Anuncios** (`listings`): `kind` = `offer` | `want`. Un `offer` lleva
  `for_sale` y/o `for_trade` (≥1 true); `want` los tiene en false y sin precio.
  Se insertan SÓLO por la RPC `create_listing(payload jsonb)` (SECURITY DEFINER)
  — `revoke insert` directo; la RPC exige ≥1 foto para todo `offer` y precio si
  `for_sale`. `source_collection_item_id` liga con la colección. Detalle en
  `/anuncio/[id]`. Etiqueta de UI vía `listingModeLabel()` ("Venta o cambio", …).
  **`listings.languages text[]`** (migraciones `20260914000000..001`): varios
  idiomas o "cualquier idioma" (sentinela `["any"]`, `ANY_LANGUAGE` en
  `@/lib/listings`) — antes era un solo `language` y la gente duplicaba el
  anuncio. `LanguageMultiPicker` (checkboxes nativos `name="languages"` +
  `name="any_language"`) en publicar y editar; `languagesLabel()` en las
  tarjetas y el detalle. Filtro `?idioma=` de `/explorar`: un `want`/`offer` en
  ese idioma **o** `{any}` (`languages.cs.{X},languages.cs.{any}` en
  `listings/query.ts`). `collection_items.language` sigue siendo un solo idioma.
- **Fotos**: bucket `listing-photos` (público). Se comprimen a webp en el
  navegador (`browser-image-compression`) y se suben por el route handler
  **`/api/listings/photos`** (`POST` multipart → `{path}`, `DELETE` `{paths}`).
  El handler autentica al usuario con la cookie de sesión y hace la subida real
  con la **secret key** (`createAdminClient`, ignora RLS) forzando el prefijo
  `{uid}/` en el path — la subida directa navegador → Storage daba
  `403 new row violates row-level security policy`. El path (`{uid}/{grupo}/{i}.webp`)
  se pasa a `create_listing`. Helper `src/lib/listings/photo-upload.ts`
  (`uploadListingPhotos` / `removeStoragePhotos`).
- **Catálogo TCGdex** (`src/lib/tcgdex.ts`, `server-only`): usa el **SDK oficial
  `@tcgdex/sdk`** (`setEndpoint(...)`, un cliente memoizado por idioma).
  `getAllCards(lang)` baja la lista completa de cartas **por idioma** (cache 6 h
  en memoria por idioma). **`searchCards(q)` busca en TODOS los idiomas de
  `SEARCH_LANGS`** (`es`/`en`/`pt`/`fr`/`de`/`it` — comparten numeración de
  sets; el japonés no) contra un índice `id → {norm, miniatura}` por idioma
  (`getSearchIndex`, cache 6 h), junta por `card_id` y devuelve **el nombre
  canónico en español** + **la miniatura del idioma en que se acertó** (buscar
  "Wally" muestra la carta en inglés; `es` gana los empates de score). Descarta
  las cartas que no están en el catálogo ES. Así "Wally" y "Blasco" encuentran
  la misma carta sin que el usuario elija idioma. `resolveCard` la confirma por
  `card_id` y el anuncio guarda la versión ES. `/api/cards/search?q=`. Se
  **excluyen** las
  series de `EXCLUDED_SERIE_IDS` (`tcgp` = Pokémon TCG Pocket): `getExcludedSetIds`
  baja los sets de esas series (cache 6 h; reserva por regex `POCKET_ID_RE`) y
  `getAllCards` los filtra por prefijo de `card.id`. El emparejamiento usa
  `normalize()` (minúsculas, sin acentos, signos → espacio) en ambos lados, así
  "Mega Starmie ex" encuentra "Mega-Starmie ex".
  `src/lib/catalog.ts#resolveCard` cachea la carta + su set con la **secret key**
  (`src/lib/supabase/admin.ts`) al elegirla; si TCGdex falla, degrada a texto
  libre. En modo "a mano" el `CardPicker` (con `userId`) deja subir una imagen
  opcional que va a `image_url` vía `resolveCard` (`safeImageUrl` exige https).
  Tablas `sets`/`cards` = lectura pública, escritura sólo service key.
- **Endpoint de TCGdex**: default = nodo principal **`api.tcgdex.net/v2`**.
  El mirror `api.eu1.tcgdex.net` se usó un tiempo (el principal no era
  alcanzable), pero su cert TLS se rompió (servía el cert por defecto de
  Traefik) y `fetch` fallaba la verificación → el buscador dejó de traer
  resultados. Override con `TCGDEX_ENDPOINT` en `.env.local` / env de Vercel
  si toca cambiar de nodo otra vez. Las imágenes vienen siempre de
  `assets.tcgdex.net` (no hay mirror de assets).
- **Precio de referencia (TCGplayer)**: TCGdex reexpone precios en
  `variants_detailed[].pricing.tcgplayer` (sub-objeto por acabado). El SDK no
  los tipa pero `tcgdex.fetch("cards", id)` devuelve el JSON crudo.
  `getCardPriceUsd()` (`src/lib/tcgdex.ts`) junta los acabados y elige uno
  (`normal` → `holofoil` → `reverse-holofoil` → primero); `getUsdToCop()`
  (`src/lib/fx.ts`, open.er-api.com sin key, cache 12 h, respaldo
  `FX_COP_PER_USD`) convierte. Ruta `GET /api/cards/price?id=` → `{ available,
  cop:{market,min,max}, finish, updatedAt }`. `PriceHint` lo pinta bajo el
  campo de precio en `PublishForm` (sólo `offer` + `for_sale` + carta del
  catálogo; `CardPicker` avisa con `onSelect`). Es orientativo (mercado
  internacional), nunca precio sugerido; no se guarda en `listings`.
- **Escaneo de carta con la cámara** (todo gratis, sin servidor de OCR): botón
  "Escanear con la cámara" en `CardPicker` (modo catálogo, no `locked`).
  Vía normal — **`CardLiveCapture`** (`src/components/cards/`): cámara en vivo
  (`getUserMedia`, `facingMode: environment`, se pide `2560×1440` ideal) en un
  visor con `aspect-ratio` de carta (2.5:3.5) + `object-fit: cover` y una guía
  dibujada; el usuario encaja la carta y toca "Capturar". La captura usa
  `ImageCapture.takePhoto()` a resolución de sensor cuando existe
  (Chrome/Android) y encaja con el encuadre del preview; si no, el frame del
  `<video>`. `frameToCardCanvas()` recorta con el mismo `object-fit: cover`
  que la vista → lo que se veía en la guía es lo que se lee, sin ajustes a
  mano. Respaldo — **`CardAlignCrop`**: si `getUserMedia` falla o el usuario
  elige "subir foto", toma una foto (`<input capture>`, resolución nativa del
  teléfono) y arrastra/redimensiona un recuadro con la proporción de carta.
  Ambas vías producen un canvas de proporción de carta a la resolución nativa
  del recorte (hasta 2400 px de ancho — a baja resolución el OCR no leía el
  número) que alimenta `scanCard()`.
  `src/lib/ocr/scan-card.ts` corre **Tesseract.js** en el navegador (`import()`
  dinámico, ~4 MB desde su CDN, sólo al usar el escáner), **dos pasadas por
  zona** sobre ese recorte ya alineado (recortadas de nuevo y ampliadas):
  `NAME_REGION` (banda superior, `PSM.SINGLE_BLOCK`) para el nombre y
  `BOTTOM_REGION` (inferior izquierda, `PSM.SPARSE_TEXT`) para número `N/T`,
  total y sigla S&V; `parseCardText(nameText, bottomText)` los separa. Los
  campos son editables; `GET /api/cards/scan?name=&number=&total=&code=` llama
  a `matchScannedCard()` (`src/lib/tcgdex.ts`): **ponderación, sin filtro
  duro** — cada carta del catálogo cacheado suma por número
  exacto/dígitos/1-error (`digitsClose`), total oficial del set
  (`getSetsMap`, cache 6 h), sigla (`SV_SET_CODES`) y nombre
  (exacto/prefijo/substring/tokens/`trigramSim`). Así, si el OCR leyó mal un
  campo, los otros dos igual sacan la carta al tope. Siempre muestra
  candidatas para confirmar; nunca elige solo. La foto no se sube a ningún
  lado. `pnpm-workspace.yaml` marca `tesseract.js` como `allowBuilds: false`
  (su postinstall es sólo un aviso de donación).
- Tipos en `src/types/database.ts` a mano (regenerar con `supabase gen types`).

## Roadmap

- **Fase 6 · tienda personal (2026-12-08)**: se borró toda la data de
  producción (cuentas, anuncios, tratos, reseñas, fotos; backup local fuera del
  repo). Migraciones **`20261208000000`** (`profiles.is_store`, sin grant de
  update — se activa a mano: `update profiles set is_store = true where
  username = '…'`) y **`20261208000001`** (`create_listing` exige `is_store`,
  `kind='offer'`, `for_sale`, precio; `for_trade` siempre false). App:
  `isStoreOwner()` en `src/lib/store.ts` protege `/publicar`, `/panel`,
  `/panel/[id]/editar` (404 si no es la tienda) y `createListing`.
  `/explorar` = "Tienda" (sin filtros de modo/ciudad; la consulta fuerza
  `kind=offer` + `for_sale`). Se **eliminó** el código de tratos, reseñas,
  reportes, notificaciones y correo (`lib/{deals,reviews,reports,notifications,
  email}`, sus componentes, `/panel/tratos`, `/notificaciones`,
  `/api/card-image`); las tablas siguen en la base. Conteo de inventario por
  idioma: `LanguageSummary` (`components/collection/language-summary.tsx`) en
  `/coleccion` (total) y `/coleccion/[id]`. Lo de abajo describe fases previas.
- **Precio por idioma (2026-12-09)**: una carta suelta lleva
  `listings.language_variants jsonb` = `[{language, quantity, price_cop}]`
  (migración `20261209000000`). `languages` / `quantity` / `price_cop` se
  siguen guardando derivados (idiomas, suma, precio mínimo) vía
  `variantsTotals()` para filtros y orden; `create_listing` no cambió — la
  server action escribe las variantes después, como dueña (RLS). Helpers
  `parseLanguageVariants` / `listingVariants` (con respaldo para anuncios sin
  variantes) en `@/lib/listings`. UI: `LanguageVariantsEditor` (input oculto
  `variants` en JSON) en publicar/editar; `BuyPanel` en `/anuncio/[id]` (el
  comprador elige idioma, el WhatsApp lo menciona); tarjetas con "desde". Los
  decks siguen con un precio + `LanguageMultiPicker`.
- **Acabados (2026-12-09)**: cada variante es idioma **+ acabado**
  (`finish` dentro del mismo jsonb, sin migración; las variantes viejas se leen
  como `normal`). `FINISHES` en `@/lib/listings` = normal, holo, reverse,
  pokeball, masterball, cosmos, first_edition (Full Art / IR no: son otra carta
  del catálogo), cada uno con su clave de TCGplayer; `variantKey` =
  `idioma|acabado` (único por anuncio), `variantLabel` = "Inglés · Reverse
  Holo". `/api/cards/price` devuelve además `byFinish` (COP por acabado) y el
  "usar" de `PriceHint` pone a cada fila el de su acabado. Filtro `?acabado=`
  en `/explorar` (`language_variants @> [{"finish": X}]`). Referencia de
  formato: lacuevadenick.com (un producto por acabado/idioma/estado).
- **Sellos (Liga…) + inventario por acabado (2026-12-09)**: la variante suma
  `stamp` (`STAMPS`: none, league "Liga", prerelease, staff, other) →
  `variantKey` = `idioma|acabado|sello`. `collection_items` gana `finish` y
  `stamp` (migración `20261209000001`, default normal / none); el form de
  agregar los pide, publicar desde un ítem los precarga, y `LanguageSummary`
  cuenta además sellos y acabados especiales (`summarizeSpecials`). Filtro
  `?sello=` en `/explorar`; badge dorado "Liga" en la tarjeta. El "usar" del
  precio de referencia no pisa el precio de filas con sello (TCGplayer no los
  separa).
- **Sin fotos en anuncios (2026-12-09)**: la tienda no sube fotos; los
  anuncios se ven con la imagen del catálogo (o la portada del deck).
  Migración `20261209000002` = `create_listing` sin el chequeo de ≥1 foto. Se
  quitaron `PhotoUploader`, `ListingPhotoManager` y `saveListingPhotos`; la
  tabla `listing_photos`, la RPC `replace_listing_photos` y la ruta
  `/api/listings/photos` siguen (la ruta la usa el `CardPicker` para la imagen
  opcional de cartas a mano).

- **Pagos con Mercado Pago (2026-12-08)**: carrito en `localStorage`
  (`src/lib/cart.ts`, `useCart` con `useSyncExternalStore`; tipo compartido en
  `cart-shared.ts`) → `/carrito` (`CartView`: precio/stock frescos vía
  `getCartQuote`, form de invitado, envío fijo `SHIPPING_COST_COP` o recoger
  gratis en la ciudad del perfil de la tienda) → `startCheckout`
  (`src/lib/orders/actions.ts`) llama a la RPC **`create_order`** (secret key;
  precios desde la base; **reserva el stock** descontándolo de
  `language_variants` con `listing_take`, todo o nada; decks → `reserved`) y crea
  la preferencia (`src/lib/mercadopago.ts`, `fetch` sin SDK, excluye efectivo,
  vence con la reserva de `ORDER_RESERVATION_MINUTES`) → redirect a
  `init_point`. Webhook `POST /api/mercadopago/webhook` (evento Pagos) y el
  retorno `/pedido/[id]?t=<access_token>&payment_id=` llaman a `syncPayment`
  (`orders/sync.ts`), que **siempre re-consulta el pago a la API de MP** y
  aplica `apply_payment` (approved → `paid`; pago tardío re-reserva o queda
  `conflict`; monto menor → `conflict`; in_process amplía la reserva 3 h).
  `x-signature` se valida pero un fallo sólo se loguea (el manifest no estaba
  confirmado en la doc). `release_expired_orders` devuelve stock de pedidos
  vencidos: pg_cron cada 5 min + cada `create_order` + `/api/cron/release-orders`
  (Bearer `CRON_SECRET`). Tablas `orders` / `order_items` (RLS: sólo la tienda
  lee; escritura sólo por funciones, `revoke execute` a anon/authenticated).
  Migraciones **`20261210000000..006`** (una función por archivo). Tienda:
  `/panel/pedidos` (estado de despacho + guía, `setOrderFulfillment`). Se quitó
  la compra por WhatsApp. Env: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`,
  `CRON_SECRET`. MP no acepta `back_urls`/webhook en localhost: sólo se mandan
  si `NEXT_PUBLIC_SITE_URL` es https. Pruebas SQL de la lógica de stock con
  PGlite (fuera del repo).

- Fase 0 (hecha): scaffold, auth email + Google, `profiles` + RLS, onboarding, shell.
- Fase 1 slice 1 (hecha): catálogo + colección + publicar + detalle.
- Fase 1 slice 2 (hecha): `/explorar` (feed + filtros por URL: texto `ilike` sobre
  `card_name` con GIN trgm, modo venta/cambio/busco, ciudad (`?ciudad=`, `.eq`
  contra `CITIES` de `@/lib/site`), idioma, estado, rango de precio, orden,
  paginación) y perfil público `/u/[username]` (anuncios activos +
  colecciones públicas vía RPC `get_public_collections`). Lógica en
  `src/lib/listings/query.ts` (server-only) + `src/lib/listings/explore.ts`
  (parámetros compartidos). Sin cambios de esquema.
- Fase 1 slice 3 (hecha): `/panel` = "Mis anuncios" (activos/pausados/cerrados)
  con acciones sobre anuncios propios — `setListingStatus` (activo↔reservado↔
  cerrado), `bumpListing` (sube `bumped_at`, sólo activos, cooldown 6 h),
  `removeListing` (borrado suave → `status='removed'`) en
  `src/lib/listings/actions.ts`; edición en `/panel/[id]/editar` (`updateListing`,
  `useActionState`) de los campos mutables. Componentes: `listing-manage-row`,
  `edit-listing-form`.
- Fase 1 slice 4 (hecha — cierra Fase 1): `/perfil` (editar display_name, bio,
  ciudad, WhatsApp, show_whatsapp vía `src/lib/profile/actions.ts#updateProfile`
  con grants por columna; el `username` no se cambia). Menú móvil (`mobile-nav.tsx`
  en el header, `sm:hidden`). Home con "Últimos anuncios". Edición de fotos de un
  anuncio publicado: RPC `replace_listing_photos(uuid, text[])` (migración
  `20260901000000`, SECURITY DEFINER — `listing_photos` tiene `revoke insert`) +
  `saveListingPhotos` + `listing-photo-manager.tsx` en `/panel/[id]/editar`;
  helper de subida compartido en `src/lib/listings/photo-upload.ts`.
- Fase 1 pendiente (menor): reordenar fotos; avatar para usuarios de email;
  búsqueda tolerante a typos (ranking `similarity`).
- Fase 2 slice 1 (hecha): `deals` — la otra parte registra un trato desde el
  anuncio (`create_deal`), el vendedor lo confirma (`confirm_deal`); con ambas
  confirmaciones queda `confirmed` (habilita reseñas). `cancel_deal` mientras
  esté `pending`. Tabla `deals` (RLS: sólo las dos partes leen; escritura sólo
  por las 3 RPCs SECURITY DEFINER) — migración `20260902000000_deals.sql`, no
  toca `listings`. UI: `StartDeal` en `/anuncio/[id]`, `/panel/tratos` con
  `DealRow`. Lógica en `src/lib/deals/{actions,query}.ts`.
  Ajuste de flujo (migración `20260910000000`, luego `20260911000000..001`,
  hotfix `20260912000000`): un trato lleva **`deals.quantity`** (≥1, elegida en
  `create_deal(uuid, int)` y acotada a la cantidad del anuncio). Al pasar a
  `confirmed`, el trigger `deals_settle_listing` descuenta
  `listings.quantity -= deals.quantity` **con piso en 1** (poner 0 violaba
  `listings_quantity_check` y abortaba `confirm_deal`); si el remanente llega a
  0 marca `status='closed'` (nunca toca `removed`) — así un anuncio con varias
  unidades sigue en home / `/explorar` mientras quede stock. Sustituye a
  `deals_close_listing`. El picker de cantidad sale en `StartDeal`
  cuando `listingQuantity > 1` (venta, cambio o busco); `DealRow` muestra `×N`.
  `StartDeal` oculta el CTA "registrar el trato" si el anuncio está
  `closed`/`reserved`, y `confirmDeal` revalida `/`, `/explorar` y el detalle.
  El **WhatsApp del otro sólo se revela con un trato `confirmed` entre ambos**
  (no basta con tener sesión): en `/anuncio/[id]` mira `myDeal.status`, en
  `/u/[username]` usa `hasConfirmedDealWith(viewerId, ownerId)` en
  `src/lib/deals/query.ts` (cualquier rol). Sin trato confirmado el `<a>` de
  WhatsApp no se renderiza (no llega al HTML). Sin cambios de esquema.
- Fase 2 slice 2 (hecha): `reviews` — cada parte de un `deal` `confirmed` deja
  una reseña (1–5 + comentario) de la otra. INSERT/UPDATE/DELETE por RLS (el
  `with check` valida que el trato esté cerrado y que `reviewee_id` sea la
  contraparte); SELECT público. Trigger `reviews_rating_sync` recalcula
  `profiles.rating_avg`/`rating_count` (SECURITY DEFINER, columnas con grant).
  Migración `20260903000000_reviews.sql`. UI: `ReviewForm` en `DealRow`
  (`/panel/tratos`), sección "Reseñas" + estrellas en `/u/[username]`.
  Lógica en `src/lib/reviews/{actions,query}.ts`, componente `reviews/stars.tsx`.
- Fase 2 slice 3 (hecha — cierra Fase 2): `reports` — usuario con sesión reporta
  un anuncio o un perfil (motivo enum + detalle). RLS: crea el propio, ve sólo
  los propios; sin update/delete (moderación manual desde Supabase). Constraint
  de forma (`target_type` ↔ columna) + índice único parcial (un reporte abierto
  por reportante/objetivo). Migración `20260904000000_reports.sql`. UI:
  `ReportDialog` en `/anuncio/[id]` y `/u/[username]`. `src/lib/reports/actions.ts`
  + `src/lib/reports.ts` (motivos).
- Fase 3 slice 1 (hecha): notificaciones in-app + matching busco↔vendo. Tabla
  `notifications` (sólo lectura + `read_at` para el dueño; se crean server-side).
  Triggers: `deals_notify` (trato nuevo/confirmado/cancelado), `reviews_notify`
  (reseña nueva), `listings_match_notify` (AFTER INSERT on `listings`: un `offer`
  con `card_id` avisa a quienes tienen un `want` activo de esa carta; un `want`
  avisa al que publica si ya hay ofertas). NO se toca `create_listing`.
  Migraciones **`20260905000000`..`000003`** (4 archivos, uno por función — el
  editor SQL del dashboard de Supabase rompe scripts con varias funciones y con
  comentarios `--` dentro de cuerpos plpgsql; correrlos en orden). UI: campana en
  el header (`NotificationBell`) + `/notificaciones` (`NotificationList`).
  `src/lib/notifications/{actions,query}.ts`, `timeAgo()` en `src/lib/utils.ts`.
- Fase 3 slice 2 (hecha — cierra Fase 3): email con Resend. `profiles.
  email_notifications` (bool, default true, grant por columna; toggle en `/perfil`)
  — migración `20260906000000_email_pref.sql`. `src/lib/email/send.ts` (POST a
  api.resend.com; no-op si falta `RESEND_API_KEY`) + `src/lib/email/notify.ts`
  (`emailUser(userId, content)`: admin client lee email + pref, arma HTML,
  best-effort, nunca lanza). Se dispara con `after()` desde las server actions:
  `startDeal`→vendedor, `confirmDeal`/`cancelDeal`→contraparte, `submitReview`→
  reseñado, `createListing`(offer con card_id)→quienes buscan esa carta. Env
  nuevas: `RESEND_API_KEY`, `EMAIL_FROM` (vacías = sin correo, in-app sigue).
  El `Content` de `notify.ts` acepta `imageUrl`/`imageAlt` opcionales (sólo
  https) y `renderHtml` mete un `<img>` de la carta; los 4 call sites pasan
  `listings.image_url` (o `resolved.image_url` en `createListing`). El `<img>`
  del correo apunta a **`/api/card-image?u=<url>`** (route handler Node,
  `src/app/api/card-image/route.ts`): baja la imagen (allowlist =
  `assets.tcgdex.net` / `images.pokemontcg.io` / Storage público de Supabase),
  la aplana sobre blanco y la reescala a un JPEG con `sharp` (viene con Next),
  caché 1 año en CDN — el catálogo sirve `.webp` y el Outlook clásico de Windows
  no lo pinta. Si algo falla, redirige (302) al original.
- Fase 4 (hecha, salvo el deploy):
  - slice 1: `robots.ts`, `sitemap.ts` (admin client, revalidate 1h), `icon.tsx`
    / `apple-icon.tsx` / `opengraph-image.tsx` (+ `/anuncio/[id]/opengraph-image`
    dinámico) con `next/og`, `manifest.ts` (PWA instalable), `viewport.themeColor`
    + `appleWebApp` + twitter card en el layout, `canonical`/`openGraph` en el
    `generateMetadata` de anuncio y perfil.
  - slice 2: `/terminos` y `/privacidad` (Habeas Data, Ley 1581), footer
    (`site-footer.tsx`), consentimiento obligatorio en el onboarding +
    `profiles.tos_accepted_at` (migración `20260907000000`). Constantes
    `CONTACT_EMAIL` (placeholder, cambiar), `LEGAL_UPDATED`, `MIN_AGE` en site.ts.
  - slice 3: `@vercel/analytics` (`<Analytics/>` en el layout; sin cookies).
  - Falta (acción del usuario): deploy a Vercel + Supabase Cloud, poner env vars
    reales (`NEXT_PUBLIC_SITE_URL`, `RESEND_API_KEY`, `EMAIL_FROM`, `CONTACT_EMAIL`),
    dominio verificado en Resend, correr migraciones pendientes.
- Fase 5 (hecha): **decks**. Un deck es una `collections` con `kind='deck'` +
  portada (`cover_card_id` / `cover_card_name` / `cover_image_url`); guarda sus
  cartas en `collection_items` igual que una carpeta. Al borrarlo sus cartas se
  van con él (el trigger `reparent_collection_items` ignora los decks). Se
  publica como anuncio con `listings.format='deck'` + `source_collection_id`; la
  RPC `create_listing` (misma, extendida) exige ≥1 foto real y copia las cartas
  del deck a **`listing_deck_cards`** (snapshot congelado, RLS = visibilidad del
  anuncio, `revoke insert/update/delete`). Constraint `listing_deck_offer`
  (`format='single' or kind='offer'`). El anuncio del deck usa la portada como
  miniatura (`firstPhotoUrl`), badge "Deck", y `/anuncio/[id]` lista
  `listing_deck_cards`. Migraciones **`20260908000000`..`000002`** (DDL + tabla,
  trigger, `create_listing` — una función por archivo). `/explorar` gana el
  filtro `?formato=single|deck` (`EXPLORE_FORMATS` en `listings/explore.ts`).
  UI: `/coleccion` separa "Mis colecciones" / "Mis decks"; `/coleccion/nuevo-deck`
  (form con `CardPicker` de portada, no dialog); `/coleccion/[id]` detecta el
  deck (cabecera con portada, `DeckCover` para cambiarla, CTA "Vender o cambiar
  este deck" → `/publicar?deck=<id>`); `PublishForm` en modo deck oculta el
  `CardPicker`/cantidad. Acciones nuevas: `createDeck` / `setDeckCover` en
  `src/lib/collection/actions.ts`. `get_public_collections` ahora sólo devuelve
  carpetas (`kind='folder'`).
- Fase 5 · ciudades (hecha): la plataforma deja de ser sólo Barranquilla.
  `CITIES` en `@/lib/site` = lista curada de ~90 ciudades de Colombia (capitales
  + municipios/áreas metropolitanas grandes); el selector la usa tal cual en
  onboarding / `/perfil` / `/publicar` (ahora obliga a elegir, sin
  preseleccionado). Migraciones **`20260909000000`..`000002`**: se quita el
  `default 'Barranquilla'` de `profiles.city` (además pasa a NULLABLE — el
  trigger `handle_new_user` crea la fila sin ciudad) y de `listings.city` (sigue
  NOT NULL, la RPC `create_listing` exige ciudad). `complete_onboarding` y
  `create_listing` sin el fallback `'Barranquilla'`. Copy de marca: "en/de
  Colombia" en vez de Barranquilla / Caribe (`page.tsx`, `opengraph-image.tsx`,
  `site-footer.tsx`, `terminos`, `SITE_DESCRIPTION`).
