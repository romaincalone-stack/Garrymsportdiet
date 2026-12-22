// Mise en forme française (fuseau de Manon).
const TZ = "Europe/Paris";
export const frDate = (d: Date | string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) =>
  new Date(d).toLocaleDateString("fr-FR", { timeZone: TZ, ...opts });
export const frDateTime = (d: Date | string) =>
  new Date(d).toLocaleString("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
/** Date « AAAA-MM-JJ » qui existe vraiment (le 31 février est refusé). */
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toJSON()?.slice(0, 10) === s;
export const eur = (cents: number) => (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 ? 2 : 0 });
/** Date du jour à Paris, « AAAA-MM-JJ ». */
export const today = (now = new Date()) => now.toLocaleDateString("sv-SE", { timeZone: TZ });
/** Jours de calendrier jusqu'à une date (0 : aujourd'hui, négatif : passée). */
export const daysUntil = (d: Date | string, now = new Date()) => Math.round((Date.parse(today(new Date(d))) - Date.parse(today(now))) / 86_400_000);
/** Ajoute des mois sans déborder : le 30 novembre + 3 mois donne le 28 (ou 29) février. */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number), last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

export const MEALS: Record<string, string> = { petit_dejeuner: "Petit-déjeuner", dejeuner: "Déjeuner", diner: "Dîner", collation: "Collation", dessert: "Dessert" };
export const DIFFICULTY: Record<string, string> = { facile: "Facile", moyen: "Moyen", avance: "Avancé" };
export const LOCATIONS: Record<string, string> = { visio: "Visio", la_garde: "Cabinet de La Garde", domicile: "À domicile" };
export const STATUS: Record<string, string> = { active: "Active", suspendue: "Suspendue", archivee: "Archivée" };

export const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

/** Quantité d'ingrédient pour un nombre de portions (arrondie lisiblement). */
export function scaleQty(qty: number | null, base: number, portions: number): string {
  if (qty == null) return "";
  const v = (Number(qty) * portions) / base;
  const r = v >= 10 ? Math.round(v) : Math.round(v * 4) / 4;
  return r.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}
