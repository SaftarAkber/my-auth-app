"use client";

import Link from "next/link";
import { api, errMsg, useFetch } from "@/lib/api";
import { cx, fmtDateTime } from "@/lib/format";
import { Avatar, Empty, ErrorBox, Icon, SkeletonList, useToast } from "@/components/ui";
import QuestionImage from "@/components/QuestionImage";
import { ShareButton } from "@/components/SharedQuestions";

interface PinStudent { id: string; name: string; photo: string | null; pinnedAt: string; answer: string | null; isCorrect: boolean | null; attemptId: string | null }
interface Pin {
  id: string;
  pinnedAt: string;
  text: string;
  type: "MULTIPLE_CHOICE" | "OPEN_ENDED";
  options: string[] | null;
  imageUrl: string | null;
  package: { id: string; name: string };
  open: boolean;
  correctAnswer: string | null;
  myAnswer: string | null;
  isCorrect: boolean | null;
  attemptId: string | null;
  /** Müəllim görünüşü: bu sualı saxlayan tələbələr */
  students?: PinStudent[];
}

/**
 * Yadda saxlanmış suallar.
 * viewer="student": tələbənin öz sualları (cavab yalnız testi bitirdikdən sonra), çıxarmaq olar.
 * viewer="teacher": tələbələrin saxladıqları (studentId verilsə – yalnız o tələbə), kim saxlayıb və nə cavab verib.
 */
export default function PinnedList({ viewer, studentId }: { viewer: "student" | "teacher"; studentId?: string }) {
  const url = viewer === "teacher" ? `/api/pins${studentId ? `?studentId=${studentId}` : ""}` : "/api/pins";
  const { data, loading, error, reload } = useFetch<{ items: Pin[] }>(url);
  const toast = useToast();

  async function unpin(id: string) {
    try {
      await api(`/api/questions/${id}/pin`, { method: "DELETE" });
      toast.success("Saxlanmış suallardan çıxarıldı");
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  if (loading && !data) return <SkeletonList />;
  if (error || !data) return <ErrorBox message={error ?? "Xəta"} onRetry={reload} />;
  if (data.items.length === 0) {
    return viewer === "teacher" ? (
      <Empty icon="pin" title="Saxlanmış sual yoxdur" text="Tələbələr test işləyərkən “Yadda saxla” etdikləri suallar burada görünəcək." />
    ) : (
      <Empty icon="pin" title="Hələ saxlanmış sual yoxdur" text="Test işləyərkən sualın yuxarısındakı “Yadda saxla” düyməsinə basın, sual burada görünəcək." />
    );
  }

  return (
    <div className="space-y-4">
      {data.items.map((q) => {
        const one = viewer === "teacher" && studentId ? q.students?.[0] : undefined;
        const shownAnswer = viewer === "student" ? q.myAnswer : one?.answer ?? null;
        return (
          <article key={q.id} className="card p-4 sm:p-6">
            <div className="mb-3 flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="break-words text-xs font-semibold text-muted [overflow-wrap:anywhere]">{q.package.name}</p>
                <p className="text-xs text-muted">Saxlanıb: {fmtDateTime(q.pinnedAt)}</p>
              </div>
              {(viewer === "teacher" || (q.open && q.attemptId)) && (
                <ShareButton questionId={q.id} attemptId={viewer === "student" ? q.attemptId : one?.attemptId} className="shrink-0" />
              )}
              {viewer === "student" && (
                <button type="button" className="btn-icon shrink-0 text-muted hover:!text-bad" aria-label="Saxlanmışlardan çıxar" title="Saxlanmışlardan çıxar" onClick={() => unpin(q.id)}>
                  <Icon name="trash" size={16} />
                </button>
              )}
            </div>
            <h2 className="whitespace-pre-wrap break-words text-base font-bold leading-relaxed sm:text-lg">{q.text}</h2>
            <QuestionImage src={q.imageUrl} />
            {q.type === "MULTIPLE_CHOICE" && q.options && (
              <ul className="mt-4 space-y-2">
                {q.options.map((opt, i) => {
                  const right = q.open && opt === q.correctAnswer;
                  const mineWrong = q.open && opt === shownAnswer && opt !== q.correctAnswer;
                  return (
                    <li key={i} className={cx("flex items-center gap-3 rounded-xl border p-3", right ? "border-ok/40 bg-ok/5" : mineWrong ? "border-bad/40 bg-bad/5" : "border-line")}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-sm font-bold text-muted">{String.fromCharCode(65 + i)}</span>
                      <span className="min-w-0 flex-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{opt}</span>
                      {right && <Icon name="check" size={16} className="shrink-0 text-ok" />}
                      {mineWrong && <span className="shrink-0 text-xs font-semibold text-bad">{viewer === "student" ? "Sizin cavab" : "Tələbənin cavabı"}</span>}
                    </li>
                  );
                })}
              </ul>
            )}
            {viewer === "teacher" ? (
              <div className="mt-4 space-y-2">
                {q.type === "OPEN_ENDED" && q.correctAnswer && <p className="text-sm text-muted">Düzgün cavab: <b className="text-ink">{q.correctAnswer}</b></p>}
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Saxlayanlar ({q.students?.length ?? 0})</p>
                <div className="flex flex-wrap gap-2">
                  {(q.students ?? []).map((s) => {
                    const chip = (
                      <>
                        <Avatar src={s.photo} name={s.name} size={22} />
                        <span className="max-w-[140px] truncate">{s.name}</span>
                        {s.answer === null ? <span className="text-muted">· cavabsız</span> : s.isCorrect ? <Icon name="check" size={13} className="text-ok" /> : s.isCorrect === false ? <Icon name="x" size={13} className="text-bad" /> : null}
                      </>
                    );
                    const cls = "inline-flex items-center gap-1.5 rounded-full border border-line py-0.5 pl-0.5 pr-2.5 text-xs font-semibold";
                    return s.attemptId ? (
                      <Link key={s.id} href={`/teacher/attempts/${s.attemptId}#q-${q.id}`} className={cx(cls, "hover:border-brand/40")}>{chip}</Link>
                    ) : (
                      <span key={s.id} className={cls}>{chip}</span>
                    );
                  })}
                </div>
              </div>
            ) : q.open ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                {q.isCorrect === true && <span className="badge-ok">Düz cavab vermisiniz</span>}
                {q.isCorrect === false && <span className="badge-bad">Səhv cavab vermisiniz</span>}
                {q.myAnswer === null && <span className="badge-muted">Cavab verməmisiniz</span>}
                {q.type === "OPEN_ENDED" && q.correctAnswer && <span className="text-muted">Düzgün cavab: <b className="text-ink">{q.correctAnswer}</b></span>}
                {q.attemptId && <Link href={`/student/attempts/${q.attemptId}`} className="ml-auto text-sm font-semibold text-info hover:underline">Testə bax →</Link>}
              </div>
            ) : (
              <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">Düzgün cavab bu testi bitirdikdən sonra burada görünəcək.</p>
            )}
          </article>
        );
      })}
    </div>
  );
}
