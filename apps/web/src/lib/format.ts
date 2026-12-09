const lang = navigator.language || "en";

const eur = new Intl.NumberFormat(lang, { style: "currency", currency: "EUR" });
export const money = (cents: number) => eur.format(cents / 100);
export const km = (n: number) => `${new Intl.NumberFormat(lang).format(n)} km`;

const dt = new Intl.DateTimeFormat(lang, {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
export const when = (iso: string | Date) => dt.format(new Date(iso));
const hm = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" });
export const time = (iso: string | Date) => hm.format(new Date(iso));
const day = new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long" });
export const dayLong = (d: Date) => day.format(d);
const monthFmt = new Intl.DateTimeFormat(lang, { month: "long", year: "numeric" });
export const monthLabel = (ym: string) => monthFmt.format(new Date(`${ym}-01T12:00:00`));

export const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const ym = (d: Date) => ymd(d).slice(0, 7);
/** "YYYY-MM" shifted by n months. */
export function shiftMonth(m: string, n: number): string {
  const d = new Date(`${m}-01T12:00:00`);
  d.setMonth(d.getMonth() + n);
  return ym(d);
}
/** Value for <input type=datetime-local> from a Date (local time). */
export const toLocalInput = (d: Date) => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
export function ago(iso: string): string {
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  const abs = Math.abs(mins);
  if (abs < 60) return rtf.format(mins, "minute");
  if (abs < 60 * 24) return rtf.format(Math.round(mins / 60), "hour");
  return rtf.format(Math.round(mins / 1440), "day");
}

/** Parse "12,50" or "12.50" to cents; null if invalid. */
export function toCents(s: string): number | null {
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}
