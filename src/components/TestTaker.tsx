"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { api, errMsg } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { cx, fmtClock, percent } from "@/lib/format";
import { Icon, ProgressBar, Spinner, lockScroll, useConfirm, useToast } from "@/components/ui";
import QuestionImage from "@/components/QuestionImage";
import { ShareButton } from "@/components/SharedQuestions";

const WordApp = dynamic(() => import("@/components/word/WordApp"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center"><Spinner /></div>,
});

// Test və Word yan-yana sığan ekran (Tailwind lg)
const WIDE = "(min-width: 1024px)";
const onWide = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const isWide = () => window.matchMedia(WIDE).matches;
const wideOnServer = () => false;

export interface TakeQuestion {
  id: string;
  text: string;
  type: "MULTIPLE_CHOICE" | "OPEN_ENDED";
  options: string[] | null;
  imageUrl?: string | null;
  order: number;
}

export interface AttemptStart {
  attemptId: string;
  questions: TakeQuestion[];
  isTimed: boolean;
  duration: number | null;
  startedAt: string;
  /** Davam edən testdə əvvəl saxlanmış cavablar */
  answers?: Record<string, string>;
  /** Sual bankı: hər cəhddə yeni təsadüfi suallar */
  isBank?: boolean;
  /** Testlə yanaşı açılan tətbiq (paket ayarı); hələlik yalnız "word" */
  app?: string | null;
  /** Tələbənin yadda saxladığı suallar */
  pinned?: string[];
  /** Bankda "təkrar işlə": əvvəl cavablanmış (kilidli) suallar – cavab, düz/səhv və düzgün cavab */
  locked?: Record<string, { answer: string; isCorrect: boolean | null; correctAnswer: string | null }>;
}

interface Result {
  score: number | null;
  totalScore: number | null;
  coinsEarned?: number;
  rewardPending?: boolean;
}

/** Testi başladır. Uğurlu olarsa `AttemptStart` qaytarır, əks halda toast göstərir və null qaytarır. */
export function useStartTest() {
  const toast = useToast();
  const [starting, setStarting] = useState<string | null>(null);

  const start = useCallback(
    async (packageId: string): Promise<AttemptStart | null> => {
      setStarting(packageId);
      try {
        return await api<AttemptStart>("/api/attempts", { body: { packageId } });
      } catch (e) {
        toast.error(errMsg(e));
        return null;
      } finally {
        setStarting(null);
      }
    },
    [toast],
  );

  return { start, starting };
}

/**
 * Testi açıb-bağlayan ortaq məntiq: `begin(paket)` testi başladır, `node` isə açıq test pəncərəsidir.
 * Sual bankında nəticə ekranındakı "Yenidən işlə" yeni təsadüfi suallarla dərhal başladır.
 */
export function useTestRunner(onDone?: () => void) {
  const { start, starting } = useStartTest();
  const [taking, setTaking] = useState<{ name: string; pkgId: string; data: AttemptStart } | null>(null);

  const begin = useCallback(
    async (pkg: { id: string; name: string }) => {
      const d = await start(pkg.id);
      if (d) setTaking({ name: pkg.name, pkgId: pkg.id, data: d });
    },
    [start],
  );

  const node = taking ? (
    <TestTaker
      key={taking.data.attemptId}
      name={taking.name}
      data={taking.data}
      onClose={() => {
        setTaking(null);
        onDone?.();
      }}
      onRetry={async () => {
        const d = await start(taking.pkgId);
        if (d) setTaking({ ...taking, data: d });
      }}
    />
  ) : null;

  return { begin, starting, node };
}

export default function TestTaker({
  name, data, onClose, onRetry,
}: {
  name: string;
  data: AttemptStart;
  /** Test bağlananda çağırılır (bitmiş və ya yarımçıq). */
  onClose: (finished: boolean) => void;
  /** Bank testində nəticə ekranından yeni suallarla yenidən başlamaq */
  onRetry?: () => void;
}) {
  const { refreshUser } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const questions = useMemo(() => [...data.questions].sort((a, b) => a.order - b.order), [data.questions]);
  const [answers, setAnswers] = useState<Record<string, string>>(() => data.answers ?? {});
  const [index, setIndex] = useState(0);
  // Word paneli: kompüterdə açıq, telefonda bağlı başlayır; tələbə dəyişəndən sonra onun seçimi qalır
  const hasWord = data.app === "word";
  const wide = useSyncExternalStore(onWide, isWide, wideOnServer);
  const [wordPref, setWordPref] = useState<boolean | null>(null);
  const wordOpen = hasWord && (wordPref ?? wide);
  // Sualdakı səhvi müəllimə bildirmək (test zamanı)
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [reportText, setReportText] = useState("");
  const [reported, setReported] = useState<Set<string>>(new Set());
  const [reporting, setReporting] = useState(false);
  async function sendReport(qid: string) {
    setReporting(true);
    try {
      await api(`/api/questions/${qid}/report`, { body: { attemptId: data.attemptId, text: reportText } });
      setReported((s) => new Set(s).add(qid));
      setReportFor(null);
      setReportText("");
      toast.success("Müəllimə bildirildi");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setReporting(false);
    }
  }
  // "Yadda saxla": sual tələbənin "Saxlanmış suallar" bölməsinə düşür
  const [pinned, setPinned] = useState<Set<string>>(() => new Set(data.pinned ?? []));
  async function togglePin(qid: string) {
    const on = pinned.has(qid);
    setPinned((s) => { const n = new Set(s); if (on) n.delete(qid); else n.add(qid); return n; });
    try {
      if (on) await api(`/api/questions/${qid}/pin`, { method: "DELETE" });
      else await api(`/api/questions/${qid}/pin`, { body: { attemptId: data.attemptId } });
      toast.success(on ? "Saxlanmış suallardan çıxarıldı" : "Sual saxlanıldı. Sonra “Saxlanmış suallar” bölməsində baxa bilərsiniz");
    } catch (e) {
      setPinned((s) => { const n = new Set(s); if (on) n.add(qid); else n.delete(qid); return n; });
      toast.error(errMsg(e));
    }
  }
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  // Qalan vaxt serverdəki startedAt-dan hesablanır (səhifə yenilənəndə də düzgün qalır)
  const deadline = useMemo(
    () => (data.isTimed && data.duration ? new Date(data.startedAt).getTime() + data.duration * 1000 : null),
    [data],
  );
  const [left, setLeft] = useState<number | null>(() => (deadline ? Math.max(0, (deadline - Date.now()) / 1000) : null));

  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);
  const doneRef = useRef(false);

  // Hər cavab serverdə də saxlanılır: səhifə bağlansa və ya internet kəsilsə, test qaldığı yerdən davam edir
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const locked = data.locked;
  const setAnswer = useCallback(
    (qid: string, value: string, delay = 0) => {
      setAnswers((a) => ({ ...a, [qid]: value }));
      clearTimeout(timers.current[qid]);
      timers.current[qid] = setTimeout(() => {
        if (doneRef.current) return;
        api(`/api/attempts/${data.attemptId}`, { method: "PATCH", body: { questionId: qid, answer: value } }).catch(() => {});
      }, delay);
    },
    [data.attemptId],
  );
  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach(clearTimeout);
  }, []);

  const submit = useCallback(async () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setSubmitting(true);
    try {
      const payload = Object.entries(answersRef.current).map(([questionId, answer]) => ({ questionId, answer }));
      const res = await api<Result>(`/api/attempts/${data.attemptId}`, { body: { answers: payload } });
      setResult(res);
      refreshUser();
    } catch (e) {
      doneRef.current = false;
      toast.error(errMsg(e));
    } finally {
      setSubmitting(false);
    }
  }, [data.attemptId, refreshUser, toast]);

  useEffect(() => {
    if (!deadline || result) return;
    const t = setInterval(() => {
      const s = Math.max(0, (deadline - Date.now()) / 1000);
      setLeft(s);
      if (s <= 0) {
        clearInterval(t);
        submit();
      }
    }, 500);
    return () => clearInterval(t);
  }, [deadline, result, submit]);

  // Təsadüfən bağlanmanın qarşısı
  useEffect(() => {
    if (result) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [result]);

  const answered = questions.filter((q) => answers[q.id]?.trim()).length;
  const q = questions[index];
  const lk = q ? locked?.[q.id] : undefined;

  async function finish() {
    const missing = questions.length - answered;
    if (missing > 0) {
      const ok = await confirm({
        title: "Testi bitirmək istəyirsiniz?",
        message: `${missing} sual cavablandırılmayıb. Bitirdikdən sonra dəyişiklik edə bilməyəcəksiniz.`,
        confirmText: "Bitir",
      });
      if (!ok) return;
    }
    submit();
  }

  async function leave() {
    const ok = await confirm({
      title: "Testdən çıxmaq istəyirsiniz?",
      message: data.isTimed
        ? "Cavablarınız saxlanılır, testi sonra qaldığınız yerdən davam etdirə bilərsiniz. Vaxt isə işləməyə davam edir: bitəndə test avtomatik bitmiş sayılır."
        : "Cavablarınız saxlanılır, testi sonra qaldığınız yerdən davam etdirə bilərsiniz.",
      confirmText: "Çıx",
      danger: true,
    });
    if (ok) onClose(false);
  }

  /* ─────── Nəticə ekranı ─────── */
  if (result) {
    const pct = percent(result.score, result.totalScore);
    const tone = pct >= 70 ? "ok" : pct >= 40 ? "warn" : "bad";
    const hasOpen = questions.some((x) => x.type === "OPEN_ENDED");
    return (
      <Overlay>
        <div className="mx-auto flex min-h-0 w-full flex-1 overflow-y-auto max-w-md flex-col items-center justify-center px-4 py-10 text-center">
          <div
            className={cx(
              "flex h-32 w-32 items-center justify-center rounded-full border-8 text-4xl font-extrabold",
              tone === "ok" && "border-ok/30 text-ok",
              tone === "warn" && "border-warn/30 text-warn",
              tone === "bad" && "border-bad/30 text-bad",
            )}
          >
            {pct}%
          </div>
          <h2 className="mt-6 text-2xl font-extrabold">{pct >= 70 ? "Əla nəticə!" : pct >= 40 ? "Pis deyil!" : "Davam edin!"}</h2>
          <p className="mt-1 text-muted">{name}</p>
          <p className="mt-4 text-lg font-semibold">
            {result.score} / {result.totalScore} düzgün cavab
          </p>
          {!!result.coinsEarned && (
            <p className="mt-3 inline-flex items-center gap-2 rounded-md border border-line bg-tint px-4 py-1.5 font-bold text-ink">
              <Icon name="coin" size={16} /> Müəllimdən +{result.coinsEarned} coin qazandınız
            </p>
          )}
          {result.rewardPending && (
            <p className="mt-3 text-sm text-muted">Mükafat şərti ödənib. Coin müəllimin təsdiqindən sonra hesabınıza əlavə olunacaq.</p>
          )}
          {hasOpen && (
            <p className="mt-4 text-sm text-muted">Açıq sualları müəllim yoxladıqdan sonra bal yenilənəcək.</p>
          )}
          <div className="mt-8 flex w-full flex-col gap-3 sm:flex-row">
            <Link href={`/student/attempts/${data.attemptId}`} className="btn-primary flex-1">Cavablara bax</Link>
            {data.isBank && onRetry && (
              <button className="btn-soft flex-1" onClick={onRetry}><Icon name="retry" size={16} /> Yenidən işlə</button>
            )}
            <button className="btn-secondary flex-1" onClick={() => onClose(true)}>Bağla</button>
          </div>
          {data.isBank && <p className="mt-3 text-xs text-muted">Hər dəfə yeni təsadüfi suallar gəlir.</p>}
        </div>
      </Overlay>
    );
  }

  if (!q) {
    return (
      <Overlay>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="text-muted">Bu testdə sual yoxdur.</p>
          <button className="btn-secondary" onClick={() => onClose(false)}>Bağla</button>
        </div>
      </Overlay>
    );
  }

  const danger = left !== null && left < 60;
  const clock = left !== null && (
    <span
      className={cx(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-sm font-bold",
        danger ? "animate-pulse bg-bad/10 text-bad" : "bg-brand/10 text-brand",
      )}
    >
      <Icon name="clock" size={15} /> {fmtClock(left)}
    </span>
  );

  return (
    <Overlay>
      <header className="shrink-0 border-b border-line bg-surface pt-[env(safe-area-inset-top)]">
        <div className={cx("mx-auto flex max-w-3xl items-center gap-3 px-4 py-3", hasWord && "lg:max-w-none lg:px-6")}>
          <button className="btn-icon -ml-2" onClick={leave} aria-label="Çıx"><Icon name="x" /></button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{name}</p>
            <p className="text-xs text-muted">{answered}/{questions.length} cavablandı</p>
          </div>
          {clock}
          {hasWord && (
            <button type="button" className="btn-secondary btn-sm hidden lg:inline-flex" aria-expanded={wordOpen} onClick={() => setWordPref(!wordOpen)}>
              <Icon name="file" size={14} /> {wordOpen ? "Wordu gizlət" : "Wordu aç"}
            </button>
          )}
        </div>
        <ProgressBar value={((index + 1) / questions.length) * 100} />
      </header>

      <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-3xl px-4 py-6">
        <div className="card animate-fade-up p-5 sm:p-7" key={q.id}>
          <div className="mb-4 flex items-center justify-between gap-2">
            <span className="badge-brand shrink-0">Sual {index + 1} / {questions.length}</span>
            <span className="flex flex-wrap items-center justify-end gap-1 sm:gap-2">
              <ShareButton key={q.id} questionId={q.id} attemptId={data.attemptId} />
              <button
                type="button"
                className={cx("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition", pinned.has(q.id) ? "bg-brand/10 text-brand" : "text-muted hover:bg-surface-2 hover:text-brand")}
                onClick={() => togglePin(q.id)}
                aria-pressed={pinned.has(q.id)}
                title={pinned.has(q.id) ? "Saxlanmış suallardan çıxar" : "Sualı yadda saxla: sonra istədiyin vaxt baxa bilərsən"}
              >
                <Icon name={pinned.has(q.id) ? "check" : "pin"} size={13} /> {pinned.has(q.id) ? "Saxlanıb" : "Yadda saxla"}
              </button>
              <button
                type="button"
                className={cx("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition", reported.has(q.id) ? "text-ok" : "text-muted hover:bg-surface-2 hover:text-bad")}
                onClick={() => { setReportFor(reportFor === q.id ? null : q.id); setReportText(""); }}
                disabled={reported.has(q.id)}
                title="Sualda səhv varsa müəllimə bildir"
              >
                <Icon name={reported.has(q.id) ? "check" : "flag"} size={13} /> {reported.has(q.id) ? "Bildirildi" : "Bildir"}
              </button>
              <span className="badge-muted">{q.type === "MULTIPLE_CHOICE" ? "Test" : "Açıq sual"}</span>
            </span>
          </div>
          {reportFor === q.id && (
            <div className="mb-4 rounded-xl border border-line bg-surface-2 p-3">
              <p className="mb-2 flex gap-2 rounded-lg bg-[#fbf3d0] px-3 py-2 text-xs leading-relaxed text-ink"><Icon name="info" size={14} className="mt-0.5 shrink-0 text-warn" /> <span>Yalnız sualın özündə səhv olduğunu düşünürsünüzsə bildirin. Sualı başa düşmürsünüzsə və ya soruşmaq istəyirsinizsə, “Ortaq baxışa göndər” düyməsi ilə qrupun “Aktiv suallar” bölməsinə göndərin.</span></p>
              <p className="mb-2 text-sm font-semibold">Sualda nə səhvdir?</p>
              <textarea className="input min-h-[72px] bg-surface" maxLength={1000} value={reportText} onChange={(e) => setReportText(e.target.value)} placeholder="Məsələn: düzgün variant yoxdur, mətn natamamdır (istəyə bağlı)" />
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" className="btn-ghost btn-sm" onClick={() => setReportFor(null)}>Ləğv et</button>
                <button type="button" className="btn-primary btn-sm" disabled={reporting} onClick={() => sendReport(q.id)}>{reporting ? <Spinner /> : <Icon name="send" size={14} />} Göndər</button>
              </div>
            </div>
          )}
          <h2 className="whitespace-pre-wrap break-words text-lg font-bold leading-relaxed sm:text-xl">{q.text}</h2>
          <QuestionImage src={q.imageUrl} />
          {lk && (
            <p className={cx("mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold", lk.isCorrect ? "bg-ok/10 text-ok" : lk.isCorrect === false ? "bg-bad/10 text-bad" : "bg-surface-2 text-muted")}>
              <Icon name="lock" size={14} /> Bu suala əvvəl cavab vermisiniz{lk.isCorrect ? " – düzdür" : lk.isCorrect === false ? " – səhvdir" : ""}. Dəyişmək olmaz.
            </p>
          )}

          <div className="mt-6 space-y-3">
            {q.type === "MULTIPLE_CHOICE" ? (
              (q.options ?? []).map((opt, i) => {
                const on = answers[q.id] === opt;
                const right = !!lk && opt === lk.correctAnswer;
                const wrong = !!lk && on && !right;
                return (
                  <button
                    key={i}
                    onClick={() => !lk && setAnswer(q.id, opt)}
                    disabled={!!lk}
                    className={cx(
                      "flex w-full items-center gap-3 rounded-xl border-2 p-4 text-left transition",
                      lk
                        ? right ? "border-ok/60 bg-ok/10" : wrong ? "border-bad/60 bg-bad/10" : "border-line opacity-70"
                        : on ? "border-brand bg-brand/5" : "border-line hover:border-brand/40",
                    )}
                  >
                    <span
                      className={cx(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold",
                        lk ? (right ? "bg-ok text-white" : wrong ? "bg-bad text-white" : "bg-surface-2 text-muted") : on ? "bg-brand text-white" : "bg-surface-2 text-muted",
                      )}
                    >
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="min-w-0 flex-1 whitespace-pre-wrap break-words font-medium [overflow-wrap:anywhere]">{opt}</span>
                    {lk && on && <span className={cx("shrink-0 text-xs font-semibold", right ? "text-ok" : "text-bad")}>Sizin cavab</span>}
                  </button>
                );
              })
            ) : (
              <textarea
                className="input min-h-40"
                placeholder="Cavabınızı yazın…"
                value={answers[q.id] ?? ""}
                readOnly={!!lk}
                onChange={(e) => !lk && setAnswer(q.id, e.target.value, 800)}
              />
            )}
          </div>
        </div>

        {/* Sual naviqasiyası */}
        <div className="mt-5 flex flex-wrap gap-2">
          {questions.map((x, i) => (
            <button
              key={x.id}
              onClick={() => setIndex(i)}
              className={cx(
                "h-9 w-9 rounded-lg text-sm font-bold transition",
                i === index
                  ? "bg-brand text-white"
                  : locked?.[x.id]
                    ? locked[x.id].isCorrect ? "bg-ok/25 text-ok ring-1 ring-ok/40" : "bg-bad/15 text-bad ring-1 ring-bad/30"
                  : answers[x.id]?.trim()
                    ? "bg-ok/15 text-ok"
                    : "bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {i + 1}
            </button>
          ))}
        </div>

      </div>
      </div>

      <footer className="shrink-0 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        {hasWord && (
          <div className="mx-auto max-w-3xl px-4 pt-3 lg:hidden">
            <button type="button" className="btn-soft w-full" onClick={() => setWordPref(true)}>
              <Icon name="file" size={16} /> Word-də yoxla
            </button>
          </div>
        )}
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
            <button className="btn-secondary" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
              <Icon name="left" size={16} /> Əvvəlki
            </button>
            {index < questions.length - 1 ? (
              <button className="btn-primary" onClick={() => setIndex((i) => i + 1)}>
                Növbəti <Icon name="right" size={16} />
              </button>
            ) : (
              <button className="btn-primary" onClick={finish} disabled={submitting}>
                {submitting ? <Spinner /> : <Icon name="check" size={16} />} Testi bitir
              </button>
            )}
          </div>
      </footer>
      </div>

      {/* Word: kompüterdə sağ yarı, telefonda bütün ekran (yuxarıda sual görünür). Gizlədiləndə də yüklü qalır ki, yazılan itməsin */}
      {hasWord && (
        <aside
          aria-label="Word"
          className={cx(
            "fixed inset-0 z-10 flex-col bg-surface lg:static lg:z-auto lg:w-[57%] lg:shrink-0 lg:border-l lg:border-line",
            wordOpen ? "flex" : "hidden",
          )}
        >
          <div className="flex shrink-0 items-center gap-3 border-b border-line px-4 pb-2 pt-[calc(env(safe-area-inset-top)+8px)] lg:hidden">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-muted">Sual {index + 1} / {questions.length}</p>
              <p className="scroll-hide max-h-[80px] overflow-y-auto whitespace-pre-line text-sm font-semibold leading-5">{q.text}</p>
            </div>
            {clock}
            <button type="button" className="btn-primary btn-sm min-h-[40px] shrink-0" onClick={() => setWordPref(false)}>
              <Icon name="down" size={14} /> Suala qayıt
            </button>
          </div>
          <div className="min-h-0 flex-1 pb-[env(safe-area-inset-bottom)] lg:pb-0"><WordApp /></div>
        </aside>
      )}
      </div>
    </Overlay>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  useEffect(() => lockScroll(), []);
  // Portal: səhifənin içində yox, ən üst qatda açılır ki, yuxarı panel və alt menyu testin üstünü örtməsin
  if (typeof document === "undefined") return null;
  return createPortal(<div className="fixed inset-0 z-[400] flex h-[100dvh] flex-col bg-bg">{children}</div>, document.body);
}
