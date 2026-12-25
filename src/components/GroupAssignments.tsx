"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errMsg, useFetch } from "@/lib/api";
import { cx, fmtDateTime, percent, toInputDateTime } from "@/lib/format";
import { Avatar, Empty, ErrorBox, Field, Icon, Modal, SkeletonList, Spinner, useConfirm, useToast } from "@/components/ui";
import Countdown from "@/components/Countdown";
import RetakeButton from "@/components/RetakeButton";

type Status = "done" | "pending" | "overdue";
interface Assignment {
  id: string;
  packageId: string;
  minAttempts: number;
  deadline: string;
  createdAt: string;
  coinReward: number | null;
  note: string | null;
  package: { id: string; name: string; isBank: boolean };
  groups: { groupId: string; group: { id: string; name: string } }[];
  exempts: { studentId: string }[];
  individual?: boolean;
  rows: { student: { id: string; name: string; photo: string | null }; real: number; count: number; status: Status; manual: boolean }[];
  exempted: { id: string; name: string }[];
  done: number;
  active: boolean;
}

/** Status nişanı: yaşıl ✓ N/N, boz 1/3, qırmızı 1/3 (vaxt bitib) */
export function ProgressChip({ count, min, status }: { count: number; min: number; status: Status }) {
  return (
    <span
      className={cx(
        "inline-flex min-w-[56px] items-center justify-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums",
        status === "done" ? "bg-ok/15 text-ok" : status === "overdue" ? "bg-bad/15 text-bad" : "bg-surface-2 text-muted",
      )}
    >
      {status === "done" && <Icon name="check" size={13} />}
      {Math.min(count, min)}/{min}
    </span>
  );
}

/** Müəllim: qrupun "Tapşırıqlar" bölməsi (groupId olmasa – bütün tapşırıqlar) */
export default function GroupAssignments({ groupId, newHref }: { groupId?: string; newHref?: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useFetch<{ assignments: Assignment[] }>(groupId ? `/api/assignments?groupId=${groupId}` : "/api/assignments");
  const [editing, setEditing] = useState<Assignment | "new" | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [who, setWho] = useState<{ a: Assignment; student: Assignment["rows"][number]["student"] } | null>(null);

  const [counting, setCounting] = useState<string | null>(null); // sayı düzəldilən sətir: "tapşırıq:tələbə"

  async function remove(a: Assignment) {
    if (!(await confirm({ title: "Tapşırıq silinsin?", message: `“${a.package.name}” tapşırığı bütün qruplardan silinəcək. Tələbələrin cəhdləri silinmir.`, confirmText: "Sil", danger: true }))) return;
    try {
      await api(`/api/assignments/${a.id}`, { method: "DELETE" });
      toast.success("Tapşırıq silindi");
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  if (loading && !data) return <SkeletonList rows={3} />;
  if (error || !data) return <ErrorBox message={error ?? "Tapılmadı"} onRetry={reload} />;
  const list = data.assignments;

  const closeCount = () => setCounting(null);

  // Bir tapşırıq kartı (müəllimin baxdığı kimi: paket, şərt, son tarix, tələbələrin irəliləyişi)
  const renderCard = (a: Assignment) => (
    <article key={a.id} className={cx("card p-4 sm:p-5", !a.active && "opacity-90")}>
      <header className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="break-words font-bold [overflow-wrap:anywhere]">{a.package.name}</p>
          <p className="mt-0.5 text-sm text-muted">
            {a.package.isBank ? `Ən azı ${a.minAttempts} dəfə işləsin` : a.minAttempts > 1 ? `${a.minAttempts} dəfə bitirsin` : "Paketi bitirsin"}
            {" · "}son tarix {fmtDateTime(a.deadline)}
            {a.coinReward ? ` · bitirənə +${a.coinReward} coin` : ""}
          </p>
          {a.note && <p className="mt-1 whitespace-pre-wrap text-sm">{a.note}</p>}
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            {a.active ? <Countdown to={a.deadline} /> : <span className="font-semibold text-muted">Bitib</span>}
            <span className="text-muted">{a.done}/{a.rows.length} tələbə bitirib</span>
            {a.individual && <span className="badge-info">Seçilmiş tələbələr</span>}
            {(a.groups.length > 1 || !groupId) && <span className="badge-muted">{a.groups.map((g) => g.group.name).join(", ")}</span>}
          </p>
        </div>
        <div className="flex gap-1">
          <button className="btn-icon" onClick={() => setEditing(a)} aria-label="Redaktə et"><Icon name="edit" size={16} /></button>
          <button className="btn-icon text-bad" onClick={() => remove(a)} aria-label="Sil"><Icon name="trash" size={16} /></button>
        </div>
      </header>
      <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
        {a.rows.map((r) => (
          <li key={r.student.id}>
            <div className="flex items-center pr-2 transition hover:bg-tint">
              <button type="button" onClick={() => setWho({ a, student: r.student })} className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-3 text-left">
                <Avatar src={r.student.photo} name={r.student.name} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.student.name}</span>
              </button>
              <button
                type="button"
                onClick={() => setCounting((c) => (c === `${a.id}:${r.student.id}` ? null : `${a.id}:${r.student.id}`))}
                aria-expanded={counting === `${a.id}:${r.student.id}`}
                aria-label={`${r.student.name}: ${Math.min(r.count, a.minAttempts)}/${a.minAttempts} – sayı dəyiş`}
                title={r.manual ? `Müəllim düzəldib (cəhdlərə görə ${Math.min(r.real, a.minAttempts)}/${a.minAttempts})` : "Sayı dəyiş"}
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg px-1.5 text-muted hover:text-ink"
              >
                <ProgressChip count={r.count} min={a.minAttempts} status={r.status} />
                <Icon name="edit" size={14} className={r.manual ? "text-brand" : ""} />
              </button>
            </div>
            {counting === `${a.id}:${r.student.id}` && <CountEditor a={a} row={r} onClose={closeCount} onSaved={() => { closeCount(); reload(); }} />}
          </li>
        ))}
        {a.rows.length === 0 && <li className="px-3 py-2 text-sm text-muted">{groupId ? "Bu qrupda tələbə yoxdur." : "Tələbə yoxdur."}</li>}
      </ul>
      {a.exempted.length > 0 && <p className="mt-2 text-xs text-muted">Azad edilib: {a.exempted.map((s) => s.name).join(", ")}</p>}
    </article>
  );

  // Bütün tapşırıqlar səhifəsi: yuxarıda "Aktiv", aşağıda "Bitmiş" bölməsi. Hər bölmədə eyni qrupa 2+ tapşırıq varsa
  // qrup "qovluq" kimi göstərilir (sayı ilə); qrupda tək tapşırıq və ya tək-tək seçilmiş tələbələrə verilən tapşırıq birbaşa görünür.
  // Tək-tək seçilmiş tələbələrə verilən tapşırıq qrup qovluğuna düşmür (azad edilənli qrup tapşırığı isə qrupdadır)
  const individual = (a: Assignment) => !!a.individual;
  type Slot = { kind: "one"; a: Assignment } | { kind: "folder"; group: { id: string; name: string }; items: Assignment[] };
  const buildLayout = (items: Assignment[]) => {
    const byGroup = new Map<string, { group: { id: string; name: string }; items: Assignment[] }>();
    for (const a of items) {
      if (individual(a)) continue;
      for (const g of a.groups) {
        const e = byGroup.get(g.groupId) ?? { group: g.group, items: [] };
        e.items.push(a);
        byGroup.set(g.groupId, e);
      }
    }
    const layout: Slot[] = [];
    const shown = new Set<string>();
    for (const a of items) {
      if (individual(a) || a.groups.every((g) => (byGroup.get(g.groupId)?.items.length ?? 0) < 2)) {
        if (!shown.has(a.id)) { shown.add(a.id); layout.push({ kind: "one", a }); }
        continue;
      }
      for (const g of a.groups) {
        const e = byGroup.get(g.groupId);
        if (!e || e.items.length < 2 || shown.has(`g${g.groupId}`)) continue;
        shown.add(`g${g.groupId}`);
        layout.push({ kind: "folder", group: e.group, items: e.items });
      }
      // Qrupların hamısında tək olan hissəsi (məs. ikinci qrupda yeganə tapşırıqdırsa) yenə də görünsün
      if (a.groups.some((g) => (byGroup.get(g.groupId)?.items.length ?? 0) < 2) && !shown.has(a.id)) {
        shown.add(a.id);
        layout.push({ kind: "one", a });
      }
    }
    return { layout, byGroup };
  };
  const sections = [
    { id: "active", title: "Aktiv", items: list.filter((a) => a.active) },
    { id: "done", title: "Bitmiş", items: list.filter((a) => !a.active) },
  ].map((x) => ({ ...x, ...buildLayout(x.items) }));
  const [fSec, fGroup] = (folder ?? ":").split(":");
  const openFolder = folder ? sections.find((x) => x.id === fSec)?.byGroup.get(fGroup) : null;

  return (
    <div>
      <div className="mb-4 flex justify-end">
        {newHref ? (
          <Link href={newHref} className="btn-primary"><Icon name="plus" size={16} /> Tapşırıq ver</Link>
        ) : (
          <button className="btn-primary" onClick={() => setEditing("new")}><Icon name="plus" size={16} /> Tapşırıq ver</button>
        )}
      </div>
      {list.length === 0 ? (
        <Empty icon="file" title="Hələ tapşırıq yoxdur" text="Test paketi seçin və son tarix qoyun – tələbələr ana səhifədə görəcək." />
      ) : groupId ? (
        <div className="space-y-4">{list.map(renderCard)}</div>
      ) : (
        <div className="space-y-8">
          {sections.map((sec) => (
            <section key={sec.id}>
              <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
                {sec.id === "active" ? <span className="h-2.5 w-2.5 rounded-full bg-ok" /> : <span className="h-2.5 w-2.5 rounded-full bg-line-strong" />}
                {sec.title}
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-muted tabular-nums">{sec.items.length}</span>
              </h2>
              {sec.items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">
                  {sec.id === "active" ? "Hazırda aktiv tapşırıq yoxdur." : "Hələ bitmiş tapşırıq yoxdur."}
                </p>
              ) : (
                <div className="space-y-4">
                  {sec.layout.map((x) =>
                    x.kind === "one" ? (
                      renderCard(x.a)
                    ) : (
                      <button
                        key={x.group.id}
                        type="button"
                        onClick={() => setFolder(`${sec.id}:${x.group.id}`)}
                        className="card flex w-full items-center gap-3 p-4 text-left transition hover:border-line-strong sm:p-5"
                      >
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-tint text-brand"><Icon name="users" size={20} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold">{x.group.name}</span>
                          <span className="mt-0.5 block text-sm text-muted">{x.items.length} {sec.id === "active" ? "aktiv" : "bitmiş"} tapşırıq</span>
                        </span>
                        <span className="rounded-full bg-brand px-2.5 py-0.5 text-sm font-bold text-white tabular-nums">{x.items.length}</span>
                        <Icon name="right" size={18} className="shrink-0 text-muted" />
                      </button>
                    ),
                  )}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {openFolder && (
        <Modal open onClose={() => setFolder(null)} title={`${openFolder.group.name} · ${openFolder.items.length} ${fSec === "active" ? "aktiv" : "bitmiş"} tapşırıq`} size="lg">
          <div className="space-y-4">{openFolder.items.map(renderCard)}</div>
        </Modal>
      )}
      {editing && <AssignmentEditor groupId={groupId} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {who && <StudentAttempts a={who.a} student={who.student} onClose={() => setWho(null)} />}
    </div>
  );
}

/** Müəllim tələbənin sayını əl ilə artırır / azaldır (məs. gec yazılan testi bağışlayıb 1/2 → 2/2) */
function CountEditor({ a, row, onClose, onSaved }: { a: Assignment; row: Assignment["rows"][number]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const shown = Math.min(row.count, a.minAttempts);
  const real = Math.min(row.real, a.minAttempts);
  const [n, setN] = useState(shown);
  const [busy, setBusy] = useState(false);

  async function save(body: { count: number } | { done: null }, msg: string) {
    setBusy(true);
    try {
      await api(`/api/assignments/${a.id}/student/${row.student.id}`, { method: "PATCH", body });
      toast.success(msg);
      onSaved();
    } catch (e) {
      toast.error(errMsg(e));
      setBusy(false);
    }
  }

  return (
    <div className="border-t border-line bg-surface-2/60 px-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1" role="group" aria-label="Say">
          <button type="button" className="btn-secondary h-10 w-10 !px-0 text-lg" aria-label="Azalt" disabled={busy || n <= 0} onClick={() => setN(n - 1)}>−</button>
          <span className="min-w-[56px] text-center font-bold tabular-nums" aria-live="polite">{n}/{a.minAttempts}</span>
          <button type="button" className="btn-secondary h-10 w-10 !px-0" aria-label="Artır" disabled={busy || n >= a.minAttempts} onClick={() => setN(n + 1)}><Icon name="plus" size={16} /></button>
        </div>
        <button type="button" className="btn-primary btn-sm ml-auto min-h-[40px]" disabled={busy || n === shown} onClick={() => save({ count: n }, `${row.student.name}: ${n}/${a.minAttempts}`)}>
          {busy ? <Spinner /> : <Icon name="check" size={14} />} Yadda saxla
        </button>
        <button type="button" className="btn-ghost btn-sm min-h-[40px]" disabled={busy} onClick={onClose}>Ləğv et</button>
      </div>
      <p className="mt-2 text-xs text-muted">
        Vaxtında yazdığı cəhdlərə görə: {real}/{a.minAttempts}. Əl ilə dəyişəndə coin avtomatik verilmir.
        {row.manual && (
          <button type="button" className="ml-1 font-semibold text-brand hover:underline" disabled={busy} onClick={() => save({ done: null }, "Say yenə cəhdlərə görədir")}>
            Düzəlişi sil
          </button>
        )}
      </p>
    </div>
  );
}

/** Tələbənin tapşırığa sayılan cəhdləri (aşağıdan açılan pəncərə) */
function StudentAttempts({ a, student, onClose }: { a: Assignment; student: { id: string; name: string }; onClose: () => void }) {
  const { data, loading, error, reload } = useFetch<{ attempts: { id: string; score: number | null; totalScore: number | null; finishedAt: string }[]; coins: number }>(
    `/api/assignments/${a.id}/student/${student.id}`,
  );
  return (
    <Modal open onClose={onClose} title={student.name}>
      <p className="mb-3 text-sm text-muted">
        {a.package.name} · tapşırığa sayılan cəhdlər ({fmtDateTime(a.createdAt)} – {fmtDateTime(a.deadline)})
      </p>
      {loading && !data ? (
        <div className="flex justify-center py-6"><Spinner /></div>
      ) : error || !data ? (
        <ErrorBox message={error ?? "Tapılmadı"} onRetry={reload} />
      ) : data.attempts.length === 0 ? (
        <p className="text-sm text-muted">Bu müddətdə sayılan cəhd yoxdur.</p>
      ) : (
        <ul className="divide-y divide-line">
          {data.attempts.map((t, i) => {
            const p = percent(t.score, t.totalScore);
            return (
              <li key={t.id}>
                <Link href={`/teacher/attempts/${t.id}`} className="flex items-center gap-3 py-2.5 hover:underline">
                  <span className="w-6 text-center text-sm font-bold text-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{t.score}/{t.totalScore} düz</span>
                    <span className="block text-xs text-muted">{fmtDateTime(t.finishedAt)}</span>
                  </span>
                  <span className={cx("badge shrink-0", p >= 70 ? "badge-ok" : p >= 40 ? "badge-warn" : "badge-bad")}>{p}%</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {data && data.coins > 0 && <p className="mt-3 text-sm font-semibold text-ok"><Icon name="coin" size={14} /> +{data.coins} coin verilib</p>}
      {data && data.attempts.length > 0 && (
        <Link href={`/teacher/assignments/${a.id}/student/${student.id}`} className="btn-primary mt-4 w-full">
          <Icon name="x" size={16} /> Səhvlərə bax
        </Link>
      )}
      <RetakeButton bank={a.package.isBank} packageId={a.package.id} studentId={student.id} packageName={a.package.name} studentName={student.name} className="mt-2 w-full" />
    </Modal>
  );
}

type Member = { id: string; name: string; photo: string | null };

/** Yaratma / redaktə forması: pəncərədə və ya ayrıca səhifədə (asPage) */
export function AssignmentEditor({ groupId, initial, onClose, onSaved, asPage }: { groupId?: string | null; initial: Assignment | null; onClose: () => void; onSaved: () => void; asPage?: boolean }) {
  const toast = useToast();
  const pkgs = useFetch<{ packages: { id: string; name: string; isBank: boolean; isPublished: boolean; deletedAt: string | null }[] }>("/api/packages");
  const groups = useFetch<{ groups: { id: string; name: string }[] }>("/api/groups");
  const [packageId, setPackageId] = useState(initial?.packageId ?? "");
  const [minAttempts, setMinAttempts] = useState(String(initial?.minAttempts ?? 3));
  const [deadline, setDeadline] = useState(initial ? toInputDateTime(initial.deadline) : "");
  const [coin, setCoin] = useState(initial?.coinReward ? String(initial.coinReward) : "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [picked, setPicked] = useState<string[]>(initial ? initial.groups.map((g) => g.groupId) : groupId ? [groupId] : []);
  // Qrup üzrə rejim: bütün qrup (istəyə görə azad edilənlərlə) və ya yalnız seçilmiş tələbələr
  const [mode, setMode] = useState<Record<string, "all" | "pick">>(() =>
    initial?.individual ? Object.fromEntries(initial.groups.map((g) => [g.groupId, "pick" as const])) : {},
  );
  const [openKind, setOpenKind] = useState<"exempt" | "pick">("exempt");
  const [exempt, setExempt] = useState<Set<string>>(new Set(initial?.exempts.map((e) => e.studentId) ?? []));
  const [members, setMembers] = useState<Record<string, Member[]>>({});
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pkgList = (pkgs.data?.packages ?? []).filter((p) => !p.deletedAt);
  const pkg = pkgList.find((p) => p.id === packageId);

  useEffect(() => {
    if (!openGroup || members[openGroup]) return;
    const gid = openGroup;
    api<{ members: Member[] }>(`/api/groups/${gid}/members`)
      .then((r) => {
        setMembers((m) => ({ ...m, [gid]: r.members }));
        // "Tək-tək seç" ilk dəfə açılanda heç kim seçilməmiş başlayır (əvvəl azad edilən yoxdursa)
        if (openKind === "pick") {
          setExempt((s) => {
            if (r.members.some((x) => s.has(x.id))) return s;
            const n = new Set(s);
            r.members.forEach((x) => n.add(x.id));
            return n;
          });
        }
      })
      .catch((e) => toast.error(errMsg(e)));
  }, [openGroup, members, toast, openKind]);

  function openPanel(gid: string, kind: "exempt" | "pick") {
    if (openGroup === gid && openKind === kind) return setOpenGroup(null);
    setOpenKind(kind);
    setMode((m) => ({ ...m, [gid]: kind === "pick" ? "pick" : "all" }));
    const list = members[gid];
    if (kind === "pick" && list && !list.some((x) => exempt.has(x.id))) {
      setExempt((s) => { const n = new Set(s); list.forEach((x) => n.add(x.id)); return n; });
    }
    setOpenGroup(gid);
  }
  const setMany = (ids: string[], on: boolean) =>
    setExempt((s) => { const n = new Set(s); ids.forEach((id) => (on ? n.delete(id) : n.add(id))); return n; });

  async function save() {
    if (!packageId) return toast.error("Test paketi seçin");
    if (!deadline) return toast.error("Son tarixi seçin");
    if (!picked.length) return toast.error("Ən azı bir qrup seçin");
    for (const g of picked) {
      const list = members[g];
      if (mode[g] === "pick" && list && list.length && list.every((m) => exempt.has(m.id))) return toast.error("Seçilmiş qrupda ən azı bir tələbə işarələyin");
    }
    setBusy(true);
    try {
      const body = {
        packageId,
        minAttempts: pkg?.isBank ? Number(minAttempts) : 1,
        deadline: new Date(deadline).toISOString(),
        coinReward: coin.trim() ? Number(coin) : null,
        note,
        // Hər hansı qrupda "Tək-tək seç" seçilibsə – tapşırıq qrupa yox, seçilən tələbələrə aiddir
        individual: picked.some((g) => mode[g] === "pick"),
        groups: picked.map((g) => ({ groupId: g, exempt: (members[g] ?? []).filter((m) => exempt.has(m.id)).map((m) => m.id).concat(
          // açılmamış qrupun əvvəlki azad edilənləri saxlanılsın
          !members[g] && initial ? initial.exempts.map((e) => e.studentId) : [],
        ) })),
      };
      if (initial) await api(`/api/assignments/${initial.id}`, { method: "PATCH", body });
      else await api("/api/assignments", { body });
      toast.success(initial ? "Tapşırıq yeniləndi" : "Tapşırıq verildi");
      onSaved();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const footer = (
    <>
      <button className="btn-secondary" onClick={onClose} disabled={busy}>Ləğv et</button>
      <button className="btn-primary" onClick={save} disabled={busy}>{busy ? <Spinner /> : initial ? "Yadda saxla" : "Tapşırıq ver"}</button>
    </>
  );
  const form = (
      <div className="grid gap-4">
        <Field label="Test paketi">
          <select className="input" value={packageId} onChange={(e) => setPackageId(e.target.value)}>
            <option value="">{pkgs.loading ? "Yüklənir…" : "Paket seçin"}</option>
            {pkgList.map((p) => (
              <option key={p.id} value={p.id}>{p.name}{p.isBank ? " (sual bankı)" : ""}{p.isPublished ? "" : " – qaralama"}</option>
            ))}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {pkg?.isBank ? (
            <Field label="Ən azı neçə dəfə işləsin" hint="Hər dəfə bankdan yeni test düşür">
              <input className="input tabular-nums" type="number" min={1} max={50} value={minAttempts} onChange={(e) => setMinAttempts(e.target.value)} />
            </Field>
          ) : (
            <Field label="Şərt"><p className="input bg-surface-2 text-muted">Paketi bitirsin (1 dəfə)</p></Field>
          )}
          <Field label="Son tarix və saat">
            <input className="input" type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Bitirənə coin (istəyə görə)" hint="Vaxtında bitirənə balansınızdan avtomatik verilir">
            <input className="input tabular-nums" type="number" min={0} value={coin} onChange={(e) => setCoin(e.target.value)} placeholder="Məs. 10" />
          </Field>
          <Field label="Qeyd (istəyə görə)">
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Məs. 2-ci mövzunu təkrarlayın" />
          </Field>
        </div>

        <div>
          <span className="label">Kimə verilsin</span>
          <p className="mb-2 text-xs text-muted">Qrupu işarələyin. Bütün qrupa verə, bəzilərini azad edə və ya yalnız seçdiyiniz tələbələrə verə bilərsiniz.</p>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {(groups.data?.groups ?? []).map((g) => {
              const on = picked.includes(g.id);
              const list = members[g.id];
              return (
                <li key={g.id} className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm font-semibold">
                      <input type="checkbox" checked={on} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, g.id] : p.filter((x) => x !== g.id)))} />
                      <span className="truncate">{g.name}</span>
                    </label>
                    {on && (
                      <span className="flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1">
                        {list && <span className="text-xs text-muted">{list.filter((m) => !exempt.has(m.id)).length}/{list.length} tələbə</span>}
                        <button type="button" className={cx("text-xs font-semibold hover:underline", mode[g.id] !== "pick" ? "text-brand" : "text-muted")} onClick={() => openPanel(g.id, "exempt")}>
                          {openGroup === g.id && openKind === "exempt" ? "Bağla" : "Azad et…"}
                        </button>
                        <button type="button" className={cx("text-xs font-semibold hover:underline", mode[g.id] === "pick" ? "text-brand" : "text-muted")} onClick={() => openPanel(g.id, "pick")}>
                          {openGroup === g.id && openKind === "pick" ? "Bağla" : "Tək-tək seç…"}
                        </button>
                      </span>
                    )}
                  </div>
                  {on && openGroup === g.id && openKind === "pick" && (
                    <div className="mt-2 rounded-md bg-surface-2 p-2">
                      {!list ? (
                        <Spinner />
                      ) : list.length === 0 ? (
                        <p className="text-xs text-muted">Qrupda tələbə yoxdur.</p>
                      ) : (
                        <>
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs text-muted">Tapşırıq yalnız işarələnən tələbələrə veriləcək:</p>
                            <span className="flex gap-3 text-xs font-semibold">
                              <button type="button" className="text-brand hover:underline" onClick={() => setMany(list.map((m) => m.id), true)}>Hamısını seç</button>
                              <button type="button" className="text-muted hover:underline" onClick={() => setMany(list.map((m) => m.id), false)}>Heç biri</button>
                            </span>
                          </div>
                          <div className="grid gap-1 sm:grid-cols-2">
                            {list.map((m) => (
                              <label key={m.id} className="flex cursor-pointer items-center gap-2 py-0.5 text-sm">
                                <input type="checkbox" checked={!exempt.has(m.id)} onChange={(e) => setMany([m.id], e.target.checked)} />
                                <Avatar src={m.photo} name={m.name} size={22} />
                                <span className="truncate">{m.name}</span>
                              </label>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  {on && openGroup === g.id && openKind === "exempt" && (
                    <div className="mt-2 rounded-md bg-surface-2 p-2">
                      {!list ? (
                        <Spinner />
                      ) : list.length === 0 ? (
                        <p className="text-xs text-muted">Qrupda tələbə yoxdur.</p>
                      ) : (
                        <>
                          <p className="mb-1 text-xs text-muted">İşarələnən tələbələr tapşırıqdan azad olunur:</p>
                          <div className="grid gap-1 sm:grid-cols-2">
                            {list.map((m) => (
                              <label key={m.id} className="flex cursor-pointer items-center gap-2 text-sm">
                                <input
                                  type="checkbox"
                                  checked={exempt.has(m.id)}
                                  onChange={(e) => setExempt((s) => { const n = new Set(s); if (e.target.checked) n.add(m.id); else n.delete(m.id); return n; })}
                                />
                                <span className="truncate">{m.name}</span>
                              </label>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
  );

  if (asPage) {
    return (
      <div className="card p-4 sm:p-6">
        {form}
        <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">{footer}</div>
      </div>
    );
  }
  return (
    <Modal open onClose={onClose} title={initial ? "Tapşırığı redaktə et" : "Yeni tapşırıq"} size="lg" footer={footer}>
      {form}
    </Modal>
  );
}
