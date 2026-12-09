"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, errMsg, useFetch } from "@/lib/api";
import { cx, timeAgo, fmtDateTime } from "@/lib/format";
import ItemComments, { type ItemComment } from "@/components/ItemComments";
import { Avatar, Empty, ErrorBox, Icon, PageHeader, SkeletonList, Tabs, useConfirm, useToast } from "@/components/ui";

interface Report {
  id: string;
  text: string;
  createdAt: string;
  resolvedAt: string | null;
  attemptId: string | null;
  number: number | null;
  student: { id: string; name: string; photo: string | null };
  comments: ItemComment[];
  question: { id: string; text: string; isActive: boolean; package: { id: string; name: string; collectionId: string | null } };
}
type Status = "open" | "resolved" | "all";

export default function TeacherReportsPage() {
  return (
    <Suspense fallback={<div className="page"><SkeletonList rows={4} /></div>}>
      <Reports />
    </Suspense>
  );
}

function Reports() {
  const sp = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<Status>("open");
  const [packageId, setPackageId] = useState(sp.get("packageId") ?? "");
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<"new" | "old">("new");

  useEffect(() => {
    const t = setTimeout(() => setQ(qInput.trim()), 300);
    return () => clearTimeout(t);
  }, [qInput]);

  const params = useMemo(() => {
    const p = new URLSearchParams({ status, sort });
    if (packageId) p.set("packageId", packageId);
    if (q) p.set("q", q);
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (from || to) p.set("tz", String(new Date().getTimezoneOffset()));
    return p.toString();
  }, [status, sort, packageId, q, from, to]);

  const { data, loading, error, reload } = useFetch<{ open: number; packages: { id: string; name: string }[]; items: Report[] }>(`/api/teacher/reports?${params}`);
  const items = data?.items ?? [];
  const filtered = !!(packageId || q || from || to);

  async function resolve(r: Report, resolved: boolean) {
    try {
      await api(`/api/teacher/reports/${r.id}`, { method: "PATCH", body: { resolved } });
      toast.success(resolved ? "Həll olunmuş kimi qeyd edildi" : "Yenidən açıldı");
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  async function remove(r: Report) {
    const ok = await confirm({ title: "Bildiriş silinsin?", message: "Bu bildiriş siyahıdan birdəfəlik silinəcək. Sual dəyişmir.", confirmText: "Sil", danger: true });
    if (!ok) return;
    try {
      await api(`/api/teacher/reports/${r.id}`, { method: "DELETE" });
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  const editHref = (r: Report) =>
    r.question.package.collectionId ? `/teacher/tests/${r.question.package.collectionId}/${r.question.package.id}?q=${r.question.id}` : null;

  return (
    <div className="page mx-auto max-w-[1100px]">
      <PageHeader
        title="Bildirilən suallar"
        subtitle="Tələbələrin testlərdə səhv kimi bildirdiyi suallar. Suala kliklə – paketdə redaktə pəncərəsi açılacaq. Sualı düzəldəndə bildiriş avtomatik bağlanır."
        back="/teacher"
      />

      <Tabs<Status>
        tabs={[
          { id: "open", label: "Açıq", count: data?.open, icon: "flag" },
          { id: "resolved", label: "Həll olunub", icon: "check" },
          { id: "all", label: "Hamısı", icon: "inbox" },
        ]}
        value={status}
        onChange={setStatus}
      />

      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto_auto_auto]">
        <div className="relative">
          <Icon name="search" size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input pl-10" value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="Tələbə adı ilə axtar…" />
        </div>
        <select className="input" value={packageId} onChange={(e) => setPackageId(e.target.value)} aria-label="Test paketi">
          <option value="">Bütün test paketləri</option>
          {(data?.packages ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-muted">
          <span className="shrink-0">Başlanğıc</span>
          <input type="date" className="input h-10" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm text-muted">
          <span className="shrink-0">Son</span>
          <input type="date" className="input h-10" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </label>
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value as "new" | "old")} aria-label="Sıralama">
          <option value="new">Ən yeni yuxarıda</option>
          <option value="old">Ən köhnə yuxarıda</option>
        </select>
      </div>
      {filtered && (
        <button type="button" className="mt-2 text-sm font-semibold text-brand hover:underline" onClick={() => { setPackageId(""); setQInput(""); setFrom(""); setTo(""); }}>
          Filtrləri sıfırla
        </button>
      )}

      <div className="mt-5">
        {loading && !data ? (
          <SkeletonList rows={4} />
        ) : error ? (
          <ErrorBox message={error} onRetry={reload} />
        ) : items.length === 0 ? (
          <Empty icon="flag" title={status === "open" ? "Açıq bildiriş yoxdur" : "Bildiriş tapılmadı"} text={filtered ? "Filtrləri dəyişin və ya sıfırlayın." : "Tələbə testdə səhv görəndə “Bildir” düyməsi ilə sizə yazacaq."} />
        ) : (
          <ul className="card divide-y divide-line overflow-hidden">
            {items.map((r) => {
              const href = editHref(r);
              return (
                <li key={r.id} className={cx("p-4", r.resolvedAt && "bg-surface-2/40")}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <Link href={`/u/${r.student.id}`} className="flex shrink-0 items-center gap-2.5 sm:w-48">
                    <Avatar src={r.student.photo} name={r.student.name} size={36} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{r.student.name}</span>
                      <span className="block text-xs text-muted" title={fmtDateTime(r.createdAt)}>{timeAgo(r.createdAt)}</span>
                    </span>
                  </Link>
                  {href ? (
                    <Link href={href} className="min-w-0 flex-1 rounded-lg transition hover:bg-surface-2 sm:-m-2 sm:p-2">
                      <ReportBody r={r} />
                    </Link>
                  ) : (
                    <div className="min-w-0 flex-1"><ReportBody r={r} /></div>
                  )}
                  <div className="flex shrink-0 items-center gap-1.5 sm:flex-col sm:items-end">
                    {href && <Link href={href} className="btn-primary btn-sm"><Icon name="edit" size={14} /> Redaktə et</Link>}
                    {r.resolvedAt ? (
                      <button type="button" className="btn-ghost btn-sm" onClick={() => resolve(r, false)}>Yenidən aç</button>
                    ) : (
                      <button type="button" className="btn-secondary btn-sm" onClick={() => resolve(r, true)}><Icon name="check" size={14} /> Həll olundu</button>
                    )}
                    <button type="button" className="btn-icon text-muted hover:!text-bad" aria-label="Sil" title="Sil" onClick={() => remove(r)}><Icon name="trash" size={16} /></button>
                  </div>
                  </div>
                  <div className="sm:pl-[204px]">
                    <ItemComments target={{ reportId: r.id }} comments={r.comments} canEdit onChanged={reload} hint={`Cavabınızı yalnız ${r.student.name} görəcək. Məs.: sual düzgündür, belə həll olunur… Link, şəkil, video əlavə edə bilərsiniz.`} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function ReportBody({ r }: { r: Report }) {
  return (
    <>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span className="font-semibold text-ink">{r.question.package.name}</span>
        {r.number && <span className="badge-muted !py-0">Sual {r.number}</span>}
        {r.resolvedAt && <span className="badge-ok !py-0">Həll olunub</span>}
        {!r.question.isActive && <span className="badge-warn !py-0">Sual deaktivdir</span>}
      </span>
      <span className="mt-1 line-clamp-2 block whitespace-pre-wrap break-words text-sm">{r.question.text}</span>
      {r.text ? (
        <span className="mt-2 flex gap-2 rounded-lg bg-[#fbe4e8]/60 px-3 py-2 text-sm"><Icon name="flag" size={14} className="mt-0.5 shrink-0 text-bad" /> <span className="break-words">{r.text}</span></span>
      ) : (
        <span className="mt-2 block text-xs italic text-muted">Tələbə izah yazmayıb</span>
      )}
    </>
  );
}
