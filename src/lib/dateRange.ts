/**
 * Tarix aralığı filtri (YYYY-MM-DD): istifadəçinin saat qurşağında günün əvvəli və sonu.
 * tz = brauzerin getTimezoneOffset() dəyəri (dəqiqə; Bakı üçün -240).
 */
export function dayRange(from: string | null, to: string | null, tz: string | null) {
  const off = Number.isFinite(Number(tz)) ? Number(tz) * 60_000 : 0;
  const ok = (d: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(`${d}T00:00:00Z`));
  const out: { gte?: Date; lte?: Date } = {};
  if (ok(from)) out.gte = new Date(Date.parse(`${from}T00:00:00Z`) + off);
  if (ok(to)) out.lte = new Date(Date.parse(`${to}T23:59:59.999Z`) + off);
  return out;
}
