"use client";

import Link from "next/link";
import { useFetch } from "@/lib/api";
import { fmtDateTime, percent, timeAgo } from "@/lib/format";
import { useState } from "react";
import GiftModal from "@/components/GiftModal";
import { Avatar, Empty, Icon, SkeletonList } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { PushPrompt } from "@/components/PushNotifications";

interface Stats {
  students: number;
  videos: number;
  packages: number;
  attempts: number;
  pendingRequests: number;
  groups: number;
  topics: number;
}
interface Enrollment {
  id: string;
  status: string;
  message: string | null;
  createdAt: string;
  student: { id: string; name: string; photo: string | null };
  group: { id: string; name: string };
}
interface Attempt {
  id: string;
  score: number | null;
  totalScore: number | null;
  finishedAt: string | null;
  student: { id: string; name: string; photo: string | null };
  package: { name: string };
}

export default function TeacherDashboard() {
  const [gift, setGift] = useState(false);
  const stats = useFetch<Stats>("/api/teacher/stats");
  const reqs = useFetch<{ enrollments: Enrollment[] }>("/api/enrollment/my");
  const attempts = useFetch<{ attempts: Attempt[] }>("/api/teacher/attempts");

  const pending = (reqs.data?.enrollments ?? []).filter((e) => e.status === "PENDING").slice(0, 4);
  const recent = (attempts.data?.attempts ?? []).slice(0, 5);
  const s = stats.data;

  const { user } = useAuth();
  const h = new Date().getHours();
  const hello = h < 12 ? "Sabahınız xeyir" : h < 18 ? "Günortanız xeyir" : "Axşamınız xeyir";
  const kpis = [
    { label: "Qrup", value: s?.groups, href: "/teacher/groups" },
    { label: "Tələbə", value: s?.students, href: "/teacher/students" },
    { label: "Dərc olunmuş test", value: s?.packages, href: "/teacher/tests" },
    { label: "Tamamlanan cəhd", value: s?.attempts, href: "/teacher/results" },
  ];

  return (
    <div className="page mx-auto max-w-[1180px] space-y-8">
      <PushPrompt />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">{hello}, {user?.name.split(" ")[0]} müəllim</h1>
          <p className="mt-1 text-muted">{pending.length ? `${pending.length} yeni müraciət cavab gözləyir.` : "Bu gün diqqət tələb edən iş yoxdur."}</p>
        </div>
        <button className="btn-secondary" onClick={() => setGift(true)}>
          <Icon name="coin" size={16} /> Coin hədiyyə et
        </button>
      </div>
      <GiftModal open={gift} onClose={() => setGift(false)} />

      {/* Qısa göstəricilər (Notion: xətli kartlar, kölgəsiz) */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="rounded-xl border border-line bg-surface px-4 py-3.5 transition hover:border-line-strong">
            <span className="text-sm text-muted">{k.label}</span>
            {s ? <b className="mt-0.5 block text-[26px] font-semibold tabular-nums">{(k.value ?? 0).toLocaleString("az-AZ")}</b> : <span className="skeleton mt-2 block h-7 w-16" />}
          </Link>
        ))}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Diqqət tələb edir · müraciətlər</h2>
            <Link href="/teacher/requests" className="text-sm font-medium text-info hover:underline">Hamısı →</Link>
          </div>
          {reqs.loading ? (
            <SkeletonList rows={2} className="h-16" />
          ) : pending.length === 0 ? (
            <Empty icon="inbox" title="Yeni müraciət yoxdur" />
          ) : (
            <div className="card divide-y divide-line">
              {pending.map((e) => (
                <Link key={e.id} href="/teacher/requests" className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2">
                  <Avatar src={e.student.photo} name={e.student.name} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{e.student.name}</p>
                    <p className="truncate text-xs text-muted">{e.group.name} · {timeAgo(e.createdAt)}</p>
                  </div>
                  <Icon name="right" className="text-muted" />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Son nəticələr</h2>
            <Link href="/teacher/results" className="text-sm font-medium text-info hover:underline">Bütün nəticələr →</Link>
          </div>
          {attempts.loading ? (
            <SkeletonList rows={2} className="h-16" />
          ) : recent.length === 0 ? (
            <Empty icon="chart" title="Hələ nəticə yoxdur" />
          ) : (
            <div className="card divide-y divide-line">
              {recent.map((a) => (
                <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                  <Avatar src={a.student.photo} name={a.student.name} size={38} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{a.student.name}</p>
                    <p className="truncate text-xs text-muted">{a.package.name} · {fmtDateTime(a.finishedAt)}</p>
                  </div>
                  <span className={percent(a.score, a.totalScore) >= 70 ? "badge-ok" : percent(a.score, a.totalScore) >= 40 ? "badge-warn" : "badge-bad"}>{percent(a.score, a.totalScore)}%</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
