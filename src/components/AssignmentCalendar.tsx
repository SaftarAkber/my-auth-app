"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Great_Vibes } from "next/font/google";
import { api, errMsg, useFetch } from "@/lib/api";
import { cx, fmtDateTime, percent } from "@/lib/format";
import { ErrorBox, Icon, Modal, SkeletonList, Spinner, useToast } from "@/components/ui";

/* Tələbənin tapşırıq keçmişi – təqvim.
   İl görünüşü (12 kiçik ay) → aya klik → böyük ay təqvimi (fəslə uyğun yüngül bəzəkli fon).
   Yalnız tapşırığın SON GÜNÜ rənglənir: tünd yaşıl = edilib, sarı = davam edir, qırmızımtıl = edilməyib
   (son gündə ad, N/N və ortalama %). Tələbənin tapşırıq üçün test işlədiyi ara günlər açıq yaşıl olur
   (həmin gün işlənən paket və o günün ortalama faizi). Kliklənəndə ətraflı pəncərə. */

// Ay adı əl yazısı ilə (İ hərfi də var – latin-ext)
const script = Great_Vibes({ weight: "400", subsets: ["latin", "latin-ext"], display: "swap" });

type Status = "done" | "pending" | "overdue";
interface Item {
  id: string;
  package: { id: string; name: string; isBank: boolean };
  teacher: string;
  minAttempts: number;
  createdAt: string;
  deadline: string;
  note: string | null;
  coinReward: number | null;
  count: number;
  avg: number | null;
  status: Status;
  override: boolean | null;
  manual: boolean;
  href?: string;
  attempts: { id: string; score: number | null; totalScore: number | null; finishedAt: string }[];
}
interface Data { year: number; minYear: number; maxYear: number; canEdit: boolean; viewer: "student" | "teacher"; items: Item[] }

const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "İyun", "İyul", "Avqust", "Sentyabr", "Oktyabr", "Noyabr", "Dekabr"];
const WD_SHORT = ["B.e", "Ç.a", "Ç", "C.a", "C", "Ş", "B"];
const WD_MINI = ["B", "Ç", "Ç", "C", "C", "Ş", "B"];
const WD_LONG = ["Bazar ertəsi", "Çərşənbə axşamı", "Çərşənbə", "Cümə axşamı", "Cümə", "Şənbə", "Bazar"];

const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const firstOffset = (y: number, m: number) => (new Date(y, m, 1).getDay() + 6) % 7; // bazar ertəsi = 0

const TONE: Record<Status, string> = {
  pending: "bg-[#fdf1c7] text-[#7a5a00]",
  done: "bg-[#9ad6b2] text-[#0f4d2e]",
  overdue: "bg-[#f9dcdc] text-[#9b2c2c]",
};
/** Tapşırıq üçün test işlənən ara gün */
const WORKED = "bg-[#e2f4e9] text-[#1f6b45]";

interface Worked { item: Item; avg: number; n: number }
const LABEL: Record<Status, string> = { done: "Edilib", pending: "Davam edir", overdue: "Edilməyib" };

/** Gün → son günü həmin gün olan tapşırıqlar (status rəngi) və həmin gün tapşırıq üçün işlənən testlər */
function useDayMap(items: Item[]) {
  return useMemo(() => {
    const status = new Map<string, Status>();
    const ends = new Map<string, Item[]>();
    const worked = new Map<string, Worked[]>();
    const rank: Record<Status, number> = { done: 1, overdue: 2, pending: 3 };
    for (const it of items) {
      const e = new Date(it.deadline);
      const ek = key(new Date(e.getFullYear(), e.getMonth(), e.getDate()));
      const cur = status.get(ek);
      if (!cur || rank[it.status] > rank[cur]) status.set(ek, it.status);
      ends.set(ek, [...(ends.get(ek) ?? []), it]);
      // Ara günlər: həmin gün bitirilən cəhdlər (son gün özü artıq status rəngindədir)
      const byDay = new Map<string, number[]>();
      for (const t of it.attempts) {
        const k = key(new Date(t.finishedAt));
        if (k === ek) continue;
        byDay.set(k, [...(byDay.get(k) ?? []), percent(t.score, t.totalScore)]);
      }
      for (const [k, ps] of byDay) {
        worked.set(k, [...(worked.get(k) ?? []), { item: it, n: ps.length, avg: Math.round(ps.reduce((s, p) => s + p, 0) / ps.length) }]);
      }
    }
    return { status, ends, worked };
  }, [items]);
}

export default function AssignmentCalendar({ studentId }: { studentId: string }) {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState<number | null>(null);
  const [open, setOpen] = useState<Item | null>(null);
  const { data, loading, error, reload } = useFetch<Data>(`/api/users/${studentId}/assignments?year=${year}`);
  const items = useMemo(() => data?.items ?? [], [data]);
  const { status, ends, worked } = useDayMap(items);
  const minYear = data?.minYear ?? year;
  const maxYear = data?.maxYear ?? year;
  const today = key(new Date());

  const goMonth = (d: number) => {
    if (month === null) return;
    let m = month + d;
    let y = year;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    if (y < minYear || y > maxYear) return;
    setYear(y);
    setMonth(m);
  };

  const yearPicker = (
    <div className="flex items-center gap-1">
      <button type="button" className="btn-icon" aria-label="Əvvəlki il" disabled={year <= minYear} onClick={() => setYear((y) => Math.max(minYear, y - 1))}>
        <Icon name="left" size={18} />
      </button>
      <select className="input h-9 w-[92px] px-2 text-sm font-semibold" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="İl">
        {Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i).map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
      <button type="button" className="btn-icon" aria-label="Növbəti il" disabled={year >= maxYear} onClick={() => setYear((y) => Math.min(maxYear, y + 1))}>
        <Icon name="right" size={18} />
      </button>
    </div>
  );

  const legend = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#e2f4e9]" /> Test işlənib</span>
      <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#9ad6b2]" /> Son gün · edilib</span>
      <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#fdf1c7]" /> Son gün · davam edir</span>
      <span className="flex items-center gap-1.5"><i className="h-3 w-3 rounded bg-[#f9dcdc]" /> Son gün · edilməyib</span>
    </div>
  );

  return (
    <div>
      {month === null ? (
        /* ───── İl görünüşü ───── */
        <section className="card p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.2em] text-muted">Tapşırıq təqvimi</p>
              <p className="text-4xl font-semibold tracking-tight sm:text-5xl">{year}</p>
            </div>
            {yearPicker}
          </div>
          {legend}
          {error ? (
            <div className="mt-4"><ErrorBox message={error} onRetry={reload} /></div>
          ) : loading && !data ? (
            <div className="mt-4"><SkeletonList rows={3} className="h-40" /></div>
          ) : (
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
              {MONTHS.map((name, m) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setMonth(m)}
                  className="rounded-xl p-2 text-left transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  aria-label={`${name} ${year} – ayı aç`}
                >
                  <p className="mb-1.5 text-sm font-bold uppercase tracking-wide">{name}</p>
                  <div className="grid grid-cols-7 gap-y-0.5 text-center text-[10px] font-semibold text-muted">
                    {WD_MINI.map((w, i) => <span key={i}>{w}</span>)}
                  </div>
                  <div className="mt-0.5 grid grid-cols-7 gap-y-0.5 text-center text-[11px] tabular-nums">
                    {Array.from({ length: firstOffset(year, m) }, (_, i) => <span key={`e${i}`} />)}
                    {Array.from({ length: daysIn(year, m) }, (_, i) => {
                      const k = `${year}-${m}-${i + 1}`;
                      const st = status.get(k);
                      const w = !st && worked.has(k);
                      return (
                        <span
                          key={k}
                          className={cx(
                            "mx-auto grid h-[20px] w-[20px] place-items-center rounded-full",
                            st ? TONE[st] : w && WORKED,
                            k === today && !st && !w && "font-bold text-brand",
                            k === today && (st || w) && "ring-[1.5px] ring-brand",
                          )}
                        >
                          {i + 1}
                        </span>
                      );
                    })}
                  </div>
                </button>
              ))}
            </div>
          )}
          {data && items.length === 0 && <p className="mt-4 text-center text-sm text-muted">{year}-ci ildə tapşırıq yoxdur.</p>}
        </section>
      ) : (
        /* ───── Ay görünüşü ───── */
        <section className={cx("cal-month card relative overflow-hidden", `cal-${seasonOf(month)}`)}>
          <div className="cal-wall" aria-hidden="true" />
          <header className="relative px-4 pb-4 pt-5 text-center sm:px-6 sm:pt-7">
            <div className="mb-2 text-left sm:absolute sm:left-5 sm:top-5 sm:mb-0">
              <button type="button" className="btn-secondary btn-sm bg-white/90" onClick={() => setMonth(null)}>
                <Icon name="left" size={14} /> İl
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 sm:gap-4">
              <button type="button" className="btn-icon bg-white/80" aria-label="Əvvəlki ay" disabled={year <= minYear && month === 0} onClick={() => goMonth(-1)}>
                <Icon name="left" size={20} />
              </button>
              <div className="min-w-[170px]">
                <p className={cx("cal-title", script.className)}>{MONTHS[month]}</p>
                <p className="text-lg font-medium tabular-nums text-ink/80">{year}</p>
              </div>
              <button type="button" className="btn-icon bg-white/80" aria-label="Növbəti ay" disabled={year >= maxYear && month === 11} onClick={() => goMonth(1)}>
                <Icon name="right" size={20} />
              </button>
            </div>
            <div className="mt-3 flex justify-center">{legend}</div>
          </header>

          <div className="relative px-2 pb-3 sm:px-5 sm:pb-6">
            <div className="grid grid-cols-7 text-center text-[11px] font-medium uppercase tracking-wide text-ink/75 sm:text-sm">
              {WD_LONG.map((w, i) => (
                <span key={w} className="truncate px-0.5 pb-2">
                  <span className="xl:hidden">{WD_SHORT[i]}</span>
                  <span className="hidden xl:inline">{w}</span>
                </span>
              ))}
            </div>
            <div className="cal-grid grid grid-cols-7">
              {Array.from({ length: 42 }, (_, i) => {
                const day = i - firstOffset(year, month) + 1;
                const inMonth = day >= 1 && day <= daysIn(year, month);
                if (!inMonth && i >= 35 && firstOffset(year, month) + daysIn(year, month) <= 35) return null;
                const k = `${year}-${month}-${day}`;
                const st = inMonth ? status.get(k) : undefined;
                const list = inMonth ? ends.get(k) ?? [] : [];
                const work = inMonth ? worked.get(k) ?? [] : [];
                return (
                  <div key={i} className={cx("cal-cell", !inMonth && "cal-out", st ? TONE[st] : work.length > 0 && WORKED)}>
                    {inMonth && (
                      <>
                        <span className={cx("text-xs font-semibold sm:text-sm", k === today && "grid h-6 w-6 place-items-center rounded-full bg-brand text-white")}>{day}</span>
                        {(list.length > 0 || work.length > 0) && (
                          <div className="scroll-hide mt-0.5 flex max-h-[92px] w-full min-w-0 flex-col gap-0.5 overflow-y-auto">
                            {list.map((it) => (
                              <button
                                key={it.id}
                                type="button"
                                onClick={() => setOpen(it)}
                                title={`${it.package.name} · ${Math.min(it.count, it.minAttempts)}/${it.minAttempts}${it.avg !== null ? ` · ${it.avg}%` : ""}`}
                                className="w-full rounded-md bg-white/90 px-1 py-0.5 text-left text-[10px] font-semibold leading-tight text-ink shadow-sm ring-1 ring-black/5 transition hover:bg-white sm:px-1.5 sm:text-xs"
                              >
                                <span className="flex items-start gap-1">
                                  <Icon name={it.status === "done" ? "check" : it.status === "overdue" ? "x" : "clock"} size={11} className={cx("mt-px shrink-0", it.status === "done" ? "text-ok" : it.status === "overdue" ? "text-bad" : "text-warn")} />
                                  <span className="line-clamp-2 min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{it.package.name}</span>
                                </span>
                                <span className="mt-0.5 hidden gap-1.5 pl-3.5 tabular-nums sm:flex">
                                  <span className="text-muted">{Math.min(it.count, it.minAttempts)}/{it.minAttempts}</span>
                                  {it.avg !== null && <span className="text-brand">{it.avg}%</span>}
                                </span>
                              </button>
                            ))}
                            {work.map((w) => (
                              <button
                                key={`w-${w.item.id}`}
                                type="button"
                                onClick={() => setOpen(w.item)}
                                title={`${w.item.package.name} · bu gün ${w.n} test · ${w.avg}%`}
                                className="w-full rounded-md bg-white/70 px-1 py-0.5 text-left text-[10px] font-medium leading-tight text-ink ring-1 ring-black/5 transition hover:bg-white sm:px-1.5 sm:text-xs"
                              >
                                <span className="line-clamp-2 break-words [overflow-wrap:anywhere]">{w.item.package.name}</span>
                                <span className="mt-0.5 hidden gap-1.5 tabular-nums sm:flex">
                                  <span className="text-muted">{w.n} test</span>
                                  <span className="text-ok">{w.avg}%</span>
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            {loading && !data && <div className="mt-3 flex justify-center"><Spinner /></div>}
          </div>
        </section>
      )}

      {open && data && (
        <TaskModal item={open} studentId={studentId} viewer={data.viewer} canEdit={data.canEdit} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); reload(); }} />
      )}
    </div>
  );
}

function seasonOf(m: number) {
  if (m === 0) return "newyear";
  if (m === 11 || m === 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "autumn";
}

/** Tapşırığın ətraflısı: nə verilib, tələbə nə edib, keçidlər; müəllim "etmiş / etməmiş say" qeyd edə bilir */
function TaskModal({ item, studentId, viewer, canEdit, onClose, onChanged }: {
  item: Item; studentId: string; viewer: "student" | "teacher"; canEdit: boolean; onClose: () => void; onChanged: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function mark(done: boolean | null) {
    setBusy(true);
    try {
      await api(`/api/assignments/${item.id}/student/${studentId}`, { method: "PATCH", body: { done } });
      toast.success(done === null ? "Qeyd silindi – status cəhdlərə görədir" : done ? "Etmiş kimi qeyd edildi" : "Etməmiş kimi qeyd edildi");
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  const booklet = (id: string) => (viewer === "teacher" ? `/teacher/attempts/${id}` : `/student/attempts/${id}`);
  const rows: [string, React.ReactNode][] = [
    ["Verilib", fmtDateTime(item.createdAt)],
    ["Son tarix", fmtDateTime(item.deadline)],
    ["Şərt", item.package.isBank ? `Ən azı ${item.minAttempts} dəfə işləsin` : "Paketi bitirsin"],
    ["Edilib", `${Math.min(item.count, item.minAttempts)}/${item.minAttempts}`],
    ["Ortalama", item.avg !== null ? `${item.avg}%` : "—"],
    ["Müəllim", item.teacher],
  ];
  if (item.coinReward) rows.push(["Coin", `bitirənə +${item.coinReward}`]);

  return (
    <Modal open onClose={onClose} title={item.package.name} size="md">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold", TONE[item.status])}>
            <Icon name={item.status === "done" ? "check" : item.status === "overdue" ? "x" : "clock"} size={13} /> {LABEL[item.status]}
          </span>
          {item.manual && <span className="badge-muted">Müəllim əl ilə qeyd edib</span>}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {item.note && <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm">{item.note}</p>}

        <div>
          <p className="mb-1.5 text-sm font-semibold">Tapşırığa sayılan cəhdlər</p>
          {item.attempts.length === 0 ? (
            <p className="text-sm text-muted">Cəhd yoxdur.</p>
          ) : (
            <ul className="scroll-hide max-h-[260px] divide-y divide-line overflow-y-auto rounded-lg border border-line">
              {item.attempts.map((t, i) => {
                const p = percent(t.score, t.totalScore);
                return (
                  <li key={t.id}>
                    <Link href={booklet(t.id)} className="flex items-center gap-3 px-3 py-2 text-sm transition hover:bg-surface-2">
                      <span className="w-5 text-center font-bold text-muted">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold">{t.score}/{t.totalScore} düz</span>
                        <span className="block text-xs text-muted">{fmtDateTime(t.finishedAt)}</span>
                      </span>
                      <span className={cx("badge shrink-0", p >= 70 ? "badge-ok" : p >= 40 ? "badge-warn" : "badge-bad")}>{p}%</span>
                      <span className="text-xs font-semibold text-brand">Testə bax</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {viewer === "teacher" && item.attempts.length > 0 && (
            <Link href={`/teacher/assignments/${item.id}/student/${studentId}`} className="btn-primary btn-sm"><Icon name="x" size={14} /> Yalnız səhvlərə bax</Link>
          )}
          {viewer === "student" && item.status === "pending" && (
            <Link href={item.href ?? "/student/my-tests"} className="btn-primary btn-sm"><Icon name="play" size={14} /> Testə başla</Link>
          )}
          {viewer === "student" && <Link href="/student/my-tests" className="btn-secondary btn-sm"><Icon name="file" size={14} /> Testlərim</Link>}
        </div>

        {canEdit && (
          <div className="rounded-xl border border-line p-3">
            <p className="mb-2 text-sm font-semibold">Müəllim qeydi</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={item.override === true} className={cx("btn-sm", item.override === true ? "btn-primary !bg-ok !border-ok" : "btn-secondary")} disabled={busy} onClick={() => item.override !== true && mark(true)}>
                <Icon name="check" size={14} className={item.override === true ? "" : "text-ok"} /> {item.override === true ? "Etmiş sayılıb" : "Etmiş say"}
              </button>
              <button type="button" aria-pressed={item.override === false} className={cx("btn-sm", item.override === false ? "btn-primary !bg-bad !border-bad" : "btn-secondary")} disabled={busy} onClick={() => item.override !== false && mark(false)}>
                <Icon name="x" size={14} className={item.override === false ? "" : "text-bad"} /> {item.override === false ? "Etməmiş sayılıb" : "Etməmiş say"}
              </button>
              {item.manual && (
                <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => mark(null)}>Cəhdlərə görə hesabla</button>
              )}
              {busy && <Spinner />}
            </div>
            <p className="mt-2 text-xs text-muted">Qeyd yalnız statusu dəyişir; sayı (məs. 1/2 → 2/2) Tapşırıqlar bölməsindən dəyişə bilərsiniz. Coin avtomatik verilmir. Qeydi silmək üçün “Cəhdlərə görə hesabla”.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
