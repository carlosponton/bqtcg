/**
 * Configuración global del sitio.
 */

export const SITE_NAME = "El Cambista TCG";
export const SITE_DESCRIPTION =
  "Tienda de cartas de Pokémon TCG en Colombia: cartas sueltas y decks en venta. Arma tus colecciones y decks.";

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/**
 * Correo del responsable del tratamiento de datos (para ejercer derechos
 * Habeas Data y contacto legal). Debe poder RECIBIR correo (el dominio está
 * verificado en Resend solo para envío; hace falta hosting de correo o un
 * redireccionamiento para la bandeja de entrada).
 */
export const CONTACT_EMAIL = "contacto@elcambistatcg.com";

/** Fecha de la última actualización de los documentos legales. */
export const LEGAL_UPDATED = "8 de diciembre de 2026";

/** Edad mínima para usar la plataforma sin acompañamiento de un adulto. */
export const MIN_AGE = 14;

/** Enlaces de navegación principales del header. */
export const NAV_LINKS = [
  { href: "/explorar", label: "Tienda" },
  { href: "/coleccion", label: "Mis decks" },
] as const;

/**
 * Ciudades de Colombia soportadas (32 capitales departamentales + municipios y
 * áreas metropolitanas grandes). Lista curada: si falta alguna, se agrega aquí.
 * El valor guardado en `profiles.city` / `listings.city` es este texto tal cual.
 */
export const CITIES = [
  "Acacías",
  "Aguachica",
  "Apartadó",
  "Arauca",
  "Armenia",
  "Barrancabermeja",
  "Barranquilla",
  "Bello",
  "Bogotá",
  "Bucaramanga",
  "Buenaventura",
  "Buga",
  "Cajicá",
  "Cali",
  "Cartagena",
  "Cartago",
  "Caucasia",
  "Cereté",
  "Chía",
  "Chinchiná",
  "Chiquinquirá",
  "Ciénaga",
  "Cúcuta",
  "Dosquebradas",
  "Duitama",
  "Envigado",
  "Espinal",
  "Facatativá",
  "Florencia",
  "Floridablanca",
  "Funza",
  "Fusagasugá",
  "Galapa",
  "Girardot",
  "Girón",
  "Granada",
  "Ibagué",
  "Inírida",
  "Ipiales",
  "Itagüí",
  "Jamundí",
  "La Dorada",
  "La Estrella",
  "Leticia",
  "Lorica",
  "Madrid",
  "Magangué",
  "Maicao",
  "Malambo",
  "Manizales",
  "Medellín",
  "Melgar",
  "Mitú",
  "Mocoa",
  "Montería",
  "Montelíbano",
  "Mosquera",
  "Neiva",
  "Ocaña",
  "Palmira",
  "Pamplona",
  "Pasto",
  "Pereira",
  "Piedecuesta",
  "Pitalito",
  "Popayán",
  "Puerto Carreño",
  "Puerto Colombia",
  "Quibdó",
  "Riohacha",
  "Rionegro",
  "Sabanalarga",
  "Sabaneta",
  "Sahagún",
  "San Andrés",
  "San José del Guaviare",
  "Santa Marta",
  "Sincelejo",
  "Soacha",
  "Sogamoso",
  "Soledad",
  "Tuluá",
  "Tumaco",
  "Tunja",
  "Turbaco",
  "Turbo",
  "Valledupar",
  "Villa del Rosario",
  "Villavicencio",
  "Yopal",
  "Yumbo",
  "Zipaquirá",
] as const;

export type City = (typeof CITIES)[number];

/** Rutas que exigen sesión iniciada (protegidas en `src/proxy.ts`). */
export const PROTECTED_PREFIXES = [
  "/bienvenido",
  "/panel",
  "/perfil",
  "/publicar",
  "/coleccion",
] as const;

// --- Checkout (Mercado Pago) ------------------------------------------------

/** Costo fijo de envío nacional (COP). Recoger en persona = gratis. */
export const SHIPPING_COST_COP = 12000;

/** Minutos que se aparta el stock mientras el comprador paga. */
export const ORDER_RESERVATION_MINUTES = 30;
