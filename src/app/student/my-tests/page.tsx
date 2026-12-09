"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useFetch } from "@/lib/api";
import { cx, fmtDateTime, minutes, percent } from "@/lib/format";
import { useTestRunner } from "@/components/TestTaker";
import { BankRow, bankEntries, type TestPackageLite } from "@/components/content";
import { Empty, ErrorBox, Icon, Modal, PageHeader, SkeletonList, Spinner, Tabs } from "@/components/ui";
import type { MyAssignment } from "@/components/StudentAssignments";
import { Countdown } from "@/components/HeroCarousel";

interface Attempt {
  id: string;
  score: number | null;
  totalScore: number | null;
  startedAt: string;
  finishedAt: string | null;
  package: {
    id: string;
    name: string;
    isTimed: boolean;
    duration: number | null;
    allowRetry: boolean;
    isBank?: boolean;
    isMonthly?: boolean;
    group: { id: string; name: string; teacher: { name: string } } | null;
    testPackageGroups: { group: { id: string; name: string } }[];
  };
}

function Ring({ value }: { value: number }) {
  const tone = value >= 70 ? "text-ok" : value >= 40 ? "text-warn" : "text-bad";
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <span className={cx("relative inline-flex h-14 w-14 shrink-0 items-center justify-center", tone)}>
      <svg className="-rotate-90" width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={r} fill="none" strokeWidth="5" className="stroke-surface-2" />
        <circle cx="28" cy="28" r={r} fill="none" strokeWidth="5" strokeLinecap="round" stroke="currentColor"
          strokeDasharray={c} strokeDashoffset={c - (c * value) / 100} />
      </svg>
      <span className="absolute text-xs font-extrabold">{value}%</span>
    </span>
  );
}

export default function MyTestsPage() {
  const { data, loading, error, reload } = useFetch<Attempt[]>("/api/attempts");
  const [tab, setTab] = useState<"all" | "running" | "done">("all");
  const banks = useFetch<{ tests: TestPackageLite[] }>("/api/banks");
  const tasks = useFetch<{ assignments: MyAssignment[] }>("/api/student/assignments");
  const { begin: run, starting, node } = useTestRunner(() => { reload(); banks.reload(); tasks.reload(); });
  const topics = bankEntries(banks.data?.tests ?? []);
  const [history, setHistory] = useState<string | null>(null);
  // Ən yaxın son tarixli tamamlanmamış tapşırıq – səhifənin ən yuxarısında
  const nextTask = (tasks.data?.assignments ?? [])
    .filter((a) => a.status === "pending" && a.active)
    .sort((a, b) => +new Date(a.deadline) - +new Date(b.deadline))[0];

  const all = useMemo(() => data ?? [], [data]);
  // Bir paketin bütün cəhdləri bir kartda: kartda son nəticə, qalanları "Cəhdlər" pəncərəsində (müəllim görünüşündəki kimi)
  const groups = useMemo(() => {
    const m = new Map<string, Attempt[]>();
    for (const a of all) m.set(a.package.id, [...(m.get(a.package.id) ?? []), a]);
    return [...m.values()].map((list) => {
      const sorted = [...list].sort((x, y) => +new Date(y.startedAt) - +new Date(x.startedAt));
      return { pkg: sorted[0].package, running: sorted.find((a) => !a.finishedAt) ?? null, done: sorted.filter((a) => a.finishedAt) };
    });
  }, [all]);
  const list = useMemo(
    () => groups.filter((g) => (tab === "all" ? true : tab === "running" ? !!g.running : g.done.length > 0)),
    [groups, tab],
  );

  const begin = (a: Attempt) => run(a.package);
  const histGroup = history ? groups.find((g) => g.pkg.id === history) : undefined;
  const histList = histGroup?.done ?? [];

  return (
    <div className="page-narrow">
      <PageHeader
        title="Testlərim"
        subtitle="Bütün cəhdləriniz və nəticələriniz"
        actions={<div className="flex flex-wrap gap-2"><Link href="/student/topics" className="btn-secondary btn-sm"><Icon name="book" size={14} /> Mövzular</Link><Link href="/student/pinned" className="btn-secondary btn-sm"><Icon name="pin" size={14} /> Saxlanmış suallar</Link><Link href="/student/reports" className="btn-secondary btn-sm"><Icon name="flag" size={14} /> Bildirdiyim suallar</Link></div>}
      />

      {tasks.data && (nextTask ? (
        <section className="mb-6 rounded-xl border border-[#f3c9d1] bg-[#fbe4e8] p-4 sm:p-5" aria-label="Tamamlanmamış tapşırıq">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-bad"><Icon name="clock" size={14} /> Tamamlanmamış tapşırıq</p>
          <p className="mt-1 text-lg font-semibold">{nextTask.package.name}</p>
          <p className="mt-0.5 text-sm text-muted">
            {Math.min(nextTask.count, nextTask.minAttempts)}/{nextTask.minAttempts} edilib · {nextTask.teacher}
            {nextTask.coinReward ? ` · bitirənə +${nextTask.coinReward} coin` : ""}
          </p>
          {nextTask.note && <p className="mt-1 text-sm">{nextTask.note}</p>}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <Countdown to={nextTask.deadline} className="today-cd" />
            <button className="btn-primary" disabled={starting === nextTask.package.id} onClick={() => run({ id: nextTask.package.id, name: nextTask.package.name })}>
              {starting === nextTask.package.id ? <Spinner /> : <Icon name="play" size={16} />} İşləməyə başla
            </button>
          </div>
        </section>
      ) : (
        <p className="mb-6 flex items-center gap-2 rounded-xl border border-ok/25 bg-[#ddf3e8] px-4 py-3 text-sm font-semibold text-ok">
          <Icon name="check" size={16} /> Bütün tapşırıqları tamamlamısınız
        </p>
      ))}

      {topics.length > 0 && (
        <section className="mb-6 space-y-3" aria-label="Mövzu testləri">
          <h2 className="text-base font-bold">Mövzu testləri</h2>
          {topics.map((e) => (
            <BankRow key={e.key} pkg={e.pkg} title={e.title} onStart={(p) => run(p)} busy={starting === e.pkg.id} />
          ))}
        </section>
      )}

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "all", label: "Hamısı", count: groups.length },
          { id: "running", label: "Davam edən", count: groups.filter((g) => g.running).length },
          { id: "done", label: "Tamamlanan", count: groups.filter((g) => g.done.length > 0).length },
        ]}
      />

      {loading ? (
        <SkeletonList />
      ) : error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : list.length === 0 ? (
        <Empty
          icon="file"
          title="Burada hələ heç nə yoxdur"
          text="Qrupunuzdakı testləri həll etdikdə nəticələr burada görünəcək."
          action={<Link href="/student" className="btn-primary">Ana səhifə</Link>}
        />
      ) : (
        <div className="space-y-3">
          {list.map((g) => {
            // "Tamamlanan"da son bitmiş cəhd, qalan hallarda davam edən cəhd (varsa) kartda göstərilir
            const a = tab !== "done" && g.running ? g.running : g.done[0];
            const pct = percent(a.score, a.totalScore);
            const groupName = a.package.group?.name ?? a.package.testPackageGroups[0]?.group.name;
            const canRetry = (a.package.allowRetry || a.package.isBank) && !g.running;
            return (
              // Mobildə: üstdə nəticə və məlumat (uzun ad alt sətrə keçir), düymələr kartın altında; genişlikdə bir sətir
              <div key={g.pkg.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                {a.finishedAt ? (
                  <Ring value={pct} />
                ) : (
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-warn/10 text-warn"><Icon name="clock" size={22} /></span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="break-words font-bold [overflow-wrap:anywhere]">{a.package.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted">
                    {groupName && <span>{groupName}</span>}
                    <span>{fmtDateTime(a.finishedAt ?? a.startedAt)}</span>
                    {a.package.isTimed && a.package.duration && <span>⏱ {minutes(a.package.duration)} dəq</span>}
                  </p>
                  {(a.finishedAt || g.done.length > 0) && (
                    <p className="mt-1 text-sm font-semibold">
                      {a.finishedAt ? <>{a.score} / {a.totalScore} düzgün</> : <span className="font-normal text-warn">Davam edir</span>}
                      {g.done.length > 1 && <span className="font-normal text-muted"> · cəmi {g.done.length} cəhd</span>}
                    </p>
                  )}
                </div>
                </div>
                <div className="flex flex-wrap gap-2 sm:shrink-0 sm:justify-end">
                  {!a.finishedAt && (
                    <button className="btn-primary btn-sm" onClick={() => begin(a)} disabled={starting === a.package.id}>
                      {starting === a.package.id ? <Spinner /> : <Icon name="play" size={14} />} Davam et
                    </button>
                  )}
                  {g.done.length === 1 && <Link href={`/student/attempts/${g.done[0].id}`} className="btn-secondary btn-sm">Cavablara bax</Link>}
                  {g.done.length > 1 && (
                    <button className="btn-secondary btn-sm" onClick={() => setHistory(g.pkg.id)}><Icon name="calendar" size={14} /> Cəhdlər ({g.done.length})</button>
                  )}
                  {g.done.length > 0 && (
                    <Link href={`/student/results/${a.package.id}`} className="btn-soft btn-sm"><Icon name="chart" size={14} /> {a.package.isBank ? "Reytinq" : "Cədvəl"}</Link>
                  )}
                  {canRetry && (
                    <button className="btn-soft btn-sm" onClick={() => begin(a)} disabled={starting === a.package.id}>
                      {starting === a.package.id ? <Spinner /> : <Icon name="retry" size={14} />} {a.package.isBank ? "Yenidən işlə" : "Təkrar"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {node}

      <Modal open={!!history} onClose={() => setHistory(null)} title={histGroup?.pkg.name ?? "Cəhdlər"}>
        <ul className="divide-y divide-line">
          {histList.map((a, i) => {
            const pct = percent(a.score, a.totalScore);
            const no = histList.length - i;
            return (
              <li key={a.id}>
                <Link href={`/student/attempts/${a.id}`} className="flex items-center gap-3 py-2.5 hover:bg-tint/50">
                  <span className="w-8 shrink-0 text-center text-sm font-bold text-muted">{no}</span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{a.score}/{a.totalScore}</span>
                    {/* Aylıq sınaqda yalnız birinci cəhd cədvələ düşür */}
                    {a.package.isMonthly && <span className={cx("badge ml-2", no === 1 ? "bg-tint text-accent" : "bg-surface-2 text-muted")}>{no === 1 ? "Cədvələ düşən" : "Məşq"}</span>}
                    <span className="block text-xs text-muted">{fmtDateTime(a.finishedAt)}</span>
                  </span>
                  <span className={cx("badge shrink-0", pct >= 70 ? "bg-ok/10 text-ok" : pct >= 40 ? "bg-warn/10 text-warn" : "bg-bad/10 text-bad")}>{pct}%</span>
                  <Icon name="right" size={16} className="shrink-0 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      </Modal>
    </div>
  );
}
