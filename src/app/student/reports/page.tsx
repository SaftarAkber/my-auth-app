"use client";

import Link from "next/link";
import { useFetch } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { Empty, ErrorBox, Icon, PageHeader, SkeletonList } from "@/components/ui";
import QuestionImage from "@/components/QuestionImage";
import ItemComments, { type ItemComment } from "@/components/ItemComments";

interface Row {
  id: string;
  text: string;
  createdAt: string;
  resolvedAt: string | null;
  attemptId: string | null;
  question: { id: string; text: string; imageUrl: string | null; package: { name: string } };
  comments: ItemComment[];
}

/** Tələbə: bildirdiyim suallar və müəllimin cavabı */
export default function StudentReportsPage() {
  const { data, loading, error, reload } = useFetch<{ items: Row[] }>("/api/reports/mine");
  return (
    <div className="page mx-auto max-w-3xl">
      <PageHeader title="Bildirdiyim suallar" subtitle="Testdə səhv kimi bildirdiyiniz suallar və müəllimin cavabı" back="/student/my-tests" />
      {loading && !data ? (
        <SkeletonList rows={3} />
      ) : error || !data ? (
        <ErrorBox message={error ?? "Xəta"} onRetry={reload} />
      ) : data.items.length === 0 ? (
        <Empty icon="flag" title="Bildirdiyiniz sual yoxdur" text="Testdə sualın özündə səhv görsəniz, “Bildir” düyməsi ilə müəllimə yazın." />
      ) : (
        <div className="space-y-4">
          {data.items.map((r) => (
            <article key={r.id} className="card p-4 sm:p-6">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="font-semibold text-ink">{r.question.package.name}</span>
                <span>{fmtDateTime(r.createdAt)}</span>
                {r.comments.length > 0 ? <span className="badge-brand !py-0">Müəllim cavab yazıb</span> : r.resolvedAt ? <span className="badge-ok !py-0">Baxılıb</span> : <span className="badge-muted !py-0">Gözləyir</span>}
                {r.attemptId && <Link href={`/student/attempts/${r.attemptId}#q-${r.question.id}`} className="ml-auto font-semibold text-info hover:underline">Testə bax →</Link>}
              </div>
              <h2 className="whitespace-pre-wrap break-words text-base font-bold leading-relaxed">{r.question.text}</h2>
              <QuestionImage src={r.question.imageUrl} />
              {r.text && (
                <p className="mt-3 flex gap-2 rounded-lg bg-[#fbe4e8]/60 px-3 py-2 text-sm"><Icon name="flag" size={14} className="mt-0.5 shrink-0 text-bad" /> <span className="break-words">{r.text}</span></p>
              )}
              <ItemComments target={{ reportId: r.id }} comments={r.comments} canEdit={false} onChanged={reload} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
