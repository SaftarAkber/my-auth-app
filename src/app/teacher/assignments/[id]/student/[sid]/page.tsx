"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useFetch } from "@/lib/api";
import { cx, fmtDateTime, percent } from "@/lib/format";
import { Avatar, Empty, ErrorBox, Icon, PageHeader, SkeletonList } from "@/components/ui";
import AttemptReview from "@/components/AttemptReview";

interface Data {
  attempts: { id: string; score: number | null; totalScore: number | null; finishedAt: string }[];
  minAttempts: number;
  coins: number;
  student: { id: string; name: string; photo: string | null } | null;
  package: { id: string; name: string };
  deadline: string;
  createdAt: string;
}

/**
 * Müəllim: tələbənin tapşırığa sayılan cəhdləri. Cəhdə kliklənəndə altında yalnız səhv və cavabsız suallar açılır –
 * hər sual kitabçadakı kimi (seçdiyi variant, düzgün variant, şərh, paketdə redaktə, düzgün say).
 */
export default function AssignmentStudentMistakesPage() {
  const { id, sid } = useParams<{ id: string; sid: string }>();
  const { data, loading, error, reload } = useFetch<Data>(`/api/assignments/${id}/student/${sid}`);
  const [open, setOpen] = useState<string | null>(null);

  if (loading && !data) return <div className="page-narrow"><SkeletonList rows={4} /></div>;
  if (error || !data) return <div className="page-narrow"><ErrorBox message={error ?? "Tapılmadı"} onRetry={reload} /></div>;

  return (
    <div className="page mx-auto max-w-[1100px]">
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {data.student && <Avatar src={data.student.photo} name={data.student.name} size={40} />}
            <span>{data.student?.name ?? "Tələbə"} – səhvlər</span>
          </span>
        }
        subtitle={`${data.package.name} · tapşırığa sayılan cəhdlər (${fmtDateTime(data.createdAt)} – ${fmtDateTime(data.deadline)})`}
        back="/teacher/assignments"
      />

      {data.attempts.length === 0 ? (
        <Empty icon="file" title="Bu müddətdə sayılan cəhd yoxdur" />
      ) : (
        <div className="space-y-3">
          {data.attempts.map((t, i) => {
            const p = percent(t.score, t.totalScore);
            const on = open === t.id;
            return (
              <section key={t.id} className={cx("card overflow-hidden", on && "ring-1 ring-brand/30")}>
                <button
                  type="button"
                  onClick={() => setOpen(on ? null : t.id)}
                  aria-expanded={on}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-surface-2"
                >
                  <span className="w-6 text-center text-sm font-bold text-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{t.score}/{t.totalScore} düz</span>
                    <span className="block text-xs text-muted">{fmtDateTime(t.finishedAt)}</span>
                  </span>
                  <span className={cx("badge shrink-0", p >= 70 ? "badge-ok" : p >= 40 ? "badge-warn" : "badge-bad")}>{p}%</span>
                  <Icon name="down" size={18} className={cx("shrink-0 text-muted transition-transform", on && "rotate-180")} />
                </button>
                {on && (
                  <div className="border-t border-line px-3 pb-4 sm:px-4">
                    <AttemptReview id={t.id} back={`/teacher/assignments/${id}/student/${sid}`} viewer="teacher" embedded onlyWrong />
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
