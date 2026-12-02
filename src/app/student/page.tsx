"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { cx, timeAgo } from "@/lib/format";
import { subjectLabel } from "@/lib/subjects";
import TestTaker, { useStartTest, type AttemptStart } from "@/components/TestTaker";
import { Avatar, Icon, Img, SkeletonList, type IconName } from "@/components/ui";
import type { MyAssignment } from "@/components/StudentAssignments";
import type { TeacherCardData } from "@/components/ProfileCards";
import StudentFeed from "@/components/StudentFeed";
import HeroCarousel, { Countdown, type HeroSlideData } from "@/components/HeroCarousel";

interface Enrollment {
  id: string;
  status: "PENDING" | "ACCEPTED" | "DECLINED";
  group: { id: string; name: string; schedule: string | null; coverPhoto?: string | null; _count?: { members: number } };
  teacher: { id: string; name: string; photo: string | null };
}
interface Attempt {
  id: string;
  score: number | null;
  totalScore: number | null;
  startedAt: string;
  finishedAt: string | null;
  package: { id: string; name: string };
}
interface Notice { id: string; text: string; href: string; at: string }

/** "Bu gün" kartı: rəng mənası — qırmızımtıl = vaxt, göy = davam et, sarı = sınaq/yarış */
function TodayCard({ tone, icon, kicker, title, meta, children, href }: {
  tone: "rose" | "sky" | "yellow" | "mint"; icon: IconName; kicker: string; title: string; meta?: string; children?: React.ReactNode; href?: string;
}) {
  const bg = { rose: "bg-[#fbe4e8]", sky: "bg-[#e1eefb]", yellow: "bg-[#fbf3d0]", mint: "bg-[#ddf3e8]" }[tone];
  const fg = { rose: "text-bad", sky: "text-brand", yellow: "text-warn", mint: "text-ok" }[tone];
  const body = (
    <>
      <span className={cx("flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide", fg)}><Icon name={icon} size={14} /> {kicker}</span>
      <span className="text-[17px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{title}</span>
      {meta && <span className="text-[13px] text-ink/75">{meta}</span>}
      {children && <span className="mt-auto pt-1">{children}</span>}
    </>
  );
  const cls = cx("flex min-h-[150px] flex-col gap-2 rounded-xl p-4 transition", bg, href && "hover:brightness-[.98]");
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

export default function StudentHome() {
  const { user } = useAuth();
  const enrollments = useFetch<{ enrollments: Enrollment[] }>("/api/enrollment/my");
  const attempts = useFetch<Attempt[]>("/api/attempts");
  const tasks = useFetch<{ assignments: MyAssignment[] }>("/api/student/assignments");
  const teachers = useFetch<{ teachers: TeacherCardData[] }>("/api/teacher/public");
  const hero = useFetch<{ slides: HeroSlideData[] }>("/api/hero");
  const notes = useFetch<{ items: Notice[] }>("/api/notifications");
  const retakes = useFetch<{ retakes: { id: string; teacher: string; continues?: boolean; package: { id: string; name: string } }[] }>("/api/retakes");

  const { start, starting } = useStartTest();
  const [taking, setTaking] = useState<{ name: string; data: AttemptStart } | null>(null);

  const groups = (enrollments.data?.enrollments ?? []).filter((e) => e.status === "ACCEPTED");
  const pending = (enrollments.data?.enrollments ?? []).filter((e) => e.status === "PENDING");
  const running = (attempts.data ?? []).filter((a) => !a.finishedAt);
  // Müəllimin icazəsi ilə yenidən işlənəcək testlər (hələ başlanmayıb)
  const retake = (retakes.data?.retakes ?? []).find((r) => !running.some((a) => a.package.id === r.package.id));
  const openTasks = (tasks.data?.assignments ?? [])
    .filter((a) => a.status === "pending" && a.active)
    .sort((a, b) => +new Date(a.deadline) - +new Date(b.deadline));
  const nextTask = openTasks[0];
  const exam = (hero.data?.slides ?? []).find((s) => s.template === "exam" && s.countdownAt && new Date(s.countdownAt) > new Date());

  async function resume(a: Attempt) {
    const data = await start(a.package.id);
    if (data) setTaking({ name: a.package.name, data });
  }

  const loadingToday = !tasks.data || !attempts.data;

  return (
    <>
      {/* ───── Elanlar karuseli: tam enli, kənarsız ───── */}
      {(hero.data?.slides.length ?? 0) > 0 && (
        <div className="hero-under">
          <HeroCarousel slides={hero.data!.slides} full interval={2500} />
        </div>
      )}
    <div className="page mx-auto max-w-[1180px]">

      {/* ───── "Bu gün" ───── */}
      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Bu gün">
        {loadingToday ? (
          [0, 1, 2].map((i) => <div key={i} className="skeleton h-[150px]" />)
        ) : (
          <>
            {nextTask ? (
              <TodayCard tone="rose" icon="clock" kicker="Tapşırıq · son tarix" title={nextTask.package.name} meta={`${Math.min(nextTask.count, nextTask.minAttempts)}/${nextTask.minAttempts} edilib · ${nextTask.teacher}`} href={nextTask.href}>
                <Countdown to={nextTask.deadline} className="today-cd" />
              </TodayCard>
            ) : (
              <TodayCard tone="mint" icon="check" kicker="Tapşırıqlar" title="Açıq tapşırıq yoxdur" meta="Müəllim tapşırıq verəndə burada görünəcək" href="/student/assignments" />
            )}
            {running[0] ? (
              <TodayCard tone="sky" icon="play" kicker="Yarımçıq test" title={running[0].package.name} meta="Qaldığın yerdən davam et">
                <button className="btn-primary btn-sm" onClick={() => resume(running[0])} disabled={starting === running[0].package.id}>Davam et</button>
              </TodayCard>
            ) : retake ? (
              <TodayCard tone="sky" icon="retry" kicker="Yenidən işlə" title={retake.package.name} meta={retake.continues ? `${retake.teacher}: boş qalan sualları yaz` : `${retake.teacher} yenidən işləməyə icazə verdi`}>
                <button className="btn-primary btn-sm" onClick={() => resume({ package: retake.package } as Attempt)} disabled={starting === retake.package.id}>Davam et</button>
              </TodayCard>
            ) : (
              <TodayCard tone="sky" icon="file" kicker="Məşq" title="Yeni test işlə" meta="Hər dəfə yeni suallar gəlir" href="/student/my-tests">
                <span className="btn-primary btn-sm">Testlərə keç</span>
              </TodayCard>
            )}
            {exam ? (
              <TodayCard tone="yellow" icon="trophy" kicker={exam.tag ?? "Aylıq sınaq"} title={exam.title ?? "Aylıq sınaq"} meta={exam.subtitle ?? undefined}>
                <Countdown to={exam.countdownAt!} className="today-cd" />
              </TodayCard>
            ) : (
              <TodayCard tone="yellow" icon="trophy" kicker="Nəticələrim" title="Nəticələrinə bax" meta="Hansı mövzuda güclüsən, hansında yox" href={user ? `/u/${user.id}?tab=results` : "/student"} />
            )}
          </>
        )}
      </section>

      {taking && <TestTaker name={taking.name} data={taking.data} onClose={() => { setTaking(null); attempts.reload(); retakes.reload(); }} />}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {/* ───── Qruplarım ───── */}
          <section className="mb-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Qruplarım</h2>
              <Link href="/student/teacher" className="text-sm font-medium text-info hover:underline">Hamısı →</Link>
            </div>
            {enrollments.loading && !enrollments.data ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[0, 1].map((i) => <div key={i} className="skeleton h-36" />)}</div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {groups.map((e) => (
                  <Link key={e.id} href={`/student/groups/${e.group.id}`} className="group overflow-hidden rounded-xl border border-line bg-surface transition hover:border-line-strong">
                    <div className="h-16 bg-gradient-to-br from-brand to-[#3b6ea5]">
                      {e.group.coverPhoto && <Img src={e.group.coverPhoto} className="h-full w-full object-cover" />}
                    </div>
                    <div className="px-3.5 pb-3.5 pt-3">
                      <p className="line-clamp-1 font-semibold [overflow-wrap:anywhere] group-hover:underline">{e.group.name}</p>
                      <p className="mt-0.5 line-clamp-1 text-[12.5px] text-muted">{e.teacher.name}{e.group.schedule ? ` · ${e.group.schedule}` : ""}</p>
                      {e.group._count && <span className="badge-muted mt-2"><Icon name="users" size={12} /> {e.group._count.members} üzv</span>}
                    </div>
                  </Link>
                ))}
                <Link href="/student/teachers" className="grid min-h-36 place-items-center rounded-xl border border-dashed border-line-strong text-muted transition hover:bg-surface hover:text-ink">
                  <span className="text-center"><Icon name="search" size={20} className="mx-auto" /><span className="mt-1 block text-sm font-medium">Yeni qrup tap</span></span>
                </Link>
              </div>
            )}
            {pending.length > 0 && (
              <p className="mt-3 text-sm text-muted"><span className="badge-warn mr-2">{pending.length}</span>müraciət cavab gözləyir: {pending.map((p) => p.group.name).join(", ")}</p>
            )}
          </section>

          {/* ───── Paylaşımlar ───── */}
          <Suspense fallback={<SkeletonList rows={2} />}><StudentFeed /></Suspense>
        </div>

        {/* ───── Sağ sütun: bildirişlər və müəllimlər ───── */}
        {/* Telefonda gizlidir: səhifə paylaşımlarla davam edir */}
        <aside className="hidden min-w-0 space-y-8 lg:block">
          <section>
            <h2 className="mb-3 text-lg font-semibold">Son bildirişlər</h2>
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              {notes.loading && !notes.data ? (
                <div className="p-3"><SkeletonList rows={3} className="h-10" /></div>
              ) : (notes.data?.items ?? []).length === 0 ? (
                <p className="px-4 py-5 text-sm text-muted">Hələ bildiriş yoxdur.</p>
              ) : (
                notes.data!.items.slice(0, 4).map((n) => (
                  <Link key={n.id} href={n.href} className="flex gap-3 border-b border-line px-4 py-3 transition last:border-0 hover:bg-surface-2">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand/60" />
                    <span className="min-w-0">
                      <span className="line-clamp-2 block text-sm font-medium">{n.text}</span>
                      <span className="text-xs text-muted">{timeAgo(n.at)}</span>
                    </span>
                  </Link>
                ))
              )}
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Müəllimlər</h2>
              <Link href="/student/teachers" className="text-sm font-medium text-info hover:underline">Hamısı →</Link>
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-surface">
              {teachers.loading && !teachers.data ? (
                <div className="p-3"><SkeletonList rows={3} className="h-12" /></div>
              ) : (
                (teachers.data?.teachers ?? []).slice(0, 5).map((t) => (
                  <Link key={t.id} href={`/u/${t.id}`} className="flex items-center gap-3 border-b border-line px-4 py-3 transition last:border-0 hover:bg-surface-2">
                    <Avatar src={t.photo} name={t.name} size={36} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{t.name}</span>
                      <span className="block truncate text-xs text-muted">
                        {[(t.subjects ?? []).map(subjectLabel).join(", "), t.experienceYears ? `${t.experienceYears} il` : null, t.students ? `${t.students} tələbə` : null].filter(Boolean).join(" · ")}
                        {t.liveOnline && <span className="text-info"> · canlı dərs</span>}
                      </span>
                    </span>
                  </Link>
                ))
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
    </>
  );
}
