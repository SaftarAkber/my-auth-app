"use client";

import { useEffect, useRef, useState } from "react";
import { api, errMsg, useFetch } from "@/lib/api";
import { cx, timeAgo } from "@/lib/format";
import { Avatar, Empty, ErrorBox, Icon, SkeletonList, Spinner, useConfirm, useToast } from "@/components/ui";
import QuestionImage from "@/components/QuestionImage";
import ItemComments, { type ItemComment } from "@/components/ItemComments";

/* "Aktiv baxılan suallar": dərs zamanı hamı eyni suala baxsın deyə qrupa göndərilən suallar.
   Sual bankında hər kəsə fərqli suallar düşdüyü üçün kimsə öz testindəki sualı buraya göndərir.
   Panel açıq olanda 5 saniyədən bir özü yenilənir (səhifəni yeniləmək lazım deyil). */

interface SharedItem {
  id: string;
  createdAt: string;
  canDelete: boolean;
  package: string;
  question: { id: string; text: string; type: "MULTIPLE_CHOICE" | "OPEN_ENDED"; options: string[] | null; imageUrl: string | null; correctAnswer: string | null };
  answer: string | null;
  answerBy: string | null;
  isCorrect: boolean | null;
  /** Tələbə bu paketin testini hələ bitirməyib – cavab gizlidir */
  locked: boolean;
  comments: ItemComment[];
}
interface Sender { user: { id: string; name: string; photo: string | null; teacher: boolean }; items: SharedItem[] }
interface Data { me: string; moderator: boolean; senders: Sender[] }

const POLL_MS = 5000;

export function SharedPanel({ groupId }: { groupId: string }) {
  const { data, loading, error, reload } = useFetch<Data>(`/api/shared?groupId=${groupId}`);
  const [sel, setSel] = useState<string | null>(null);
  const toast = useToast();
  const confirm = useConfirm();

  // Canlı: görünən vaxt hər 5 san. yenilənir
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [reload]);

  const senders = data?.senders ?? [];
  const current = senders.find((s) => s.user.id === sel) ?? senders[senders.length - 1] ?? null;

  async function remove(id: string) {
    try {
      await api(`/api/shared?id=${id}`, { method: "DELETE" });
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  async function clearAll() {
    const ok = await confirm({ title: "Panel təmizlənsin?", message: "Ortaq baxışdakı bütün suallar silinəcək (testlərin özünə toxunulmur).", confirmText: "Təmizlə", danger: true });
    if (!ok) return;
    try {
      await api(`/api/shared?groupId=${groupId}&all=1`, { method: "DELETE" });
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  if (loading && !data) return <SkeletonList rows={3} />;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok/60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ok" /></span>
          Canlı · testdəki “Ortaq baxışa göndər” ilə sual əlavə olunur
        </p>
        {data?.moderator && senders.length > 0 && (
          <button type="button" className="btn-ghost btn-sm ml-auto text-bad" onClick={clearAll}><Icon name="trash" size={14} /> Paneli təmizlə</button>
        )}
      </div>

      {senders.length === 0 ? (
        <Empty icon="eye" title="Hələ sual göndərilməyib" text="Test nəticəsində və ya saxlanmış suallarda “Ortaq baxışa göndər” düyməsini basın – sual burada hamıya görünəcək." />
      ) : (
        <>
          <div className="scroll-hide -mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
            {senders.map((s) => {
              const on = current?.user.id === s.user.id;
              return (
                <button
                  key={s.user.id}
                  type="button"
                  onClick={() => setSel(s.user.id)}
                  className={cx(
                    "flex shrink-0 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-semibold transition",
                    on ? "border-brand bg-brand text-white" : "border-line bg-surface hover:border-brand/40",
                  )}
                >
                  <Avatar src={s.user.photo} name={s.user.name} size={26} />
                  <span className="max-w-[140px] truncate">{s.user.name}{s.user.teacher && " (müəllim)"}</span>
                  <span className={cx("grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs tabular-nums", on ? "bg-white/25" : "bg-surface-2 text-muted")}>{s.items.length}</span>
                </button>
              );
            })}
          </div>
          {current && (
            <div className="space-y-4">
              {current.items.map((it, i) => (
                <SharedCard key={it.id} item={it} n={i + 1} onRemove={() => remove(it.id)} moderator={!!data?.moderator} onChanged={reload} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function SharedCard({ item, n, onRemove, moderator, onChanged }: { item: SharedItem; n: number; onRemove: () => void; moderator: boolean; onChanged: () => void }) {
  const [show, setShow] = useState(false);
  const q = item.question;
  return (
    <article className="card p-4 sm:p-6">
      <div className="mb-3 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Sual {n}</p>
          <p className="break-words text-xs text-muted [overflow-wrap:anywhere]">{item.package} · {timeAgo(item.createdAt)}</p>
        </div>
        {item.canDelete && (
          <button
            type="button"
            onClick={onRemove}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-xl font-bold leading-none text-muted transition hover:border-bad hover:text-bad"
            aria-label="Ortaq baxışdan çıxar"
            title="Ortaq baxışdan çıxar"
          >
            −
          </button>
        )}
      </div>
      <h3 className="whitespace-pre-wrap break-words text-base font-bold leading-relaxed sm:text-lg">{q.text}</h3>
      <QuestionImage src={q.imageUrl} />
      {q.type === "MULTIPLE_CHOICE" && q.options && (
        <ul className="mt-4 space-y-2">
          {q.options.map((opt, i) => {
            const right = show && opt === q.correctAnswer;
            const theirs = show && opt === item.answer && opt !== q.correctAnswer;
            return (
              <li key={i} className={cx("flex items-center gap-3 rounded-xl border p-3", right ? "border-ok/40 bg-ok/5" : theirs ? "border-bad/40 bg-bad/5" : "border-line")}>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-sm font-bold text-muted">{String.fromCharCode(65 + i)}</span>
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{opt}</span>
                {right && <Icon name="check" size={16} className="shrink-0 text-ok" />}
                {theirs && <span className="shrink-0 text-xs font-semibold text-bad">{item.answerBy ?? "Cavab"}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {item.locked ? (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted"><Icon name="lock" size={14} /> Bu testi bitirəndən sonra cavabı burada görəcəksiniz.</p>
      ) : (
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="btn-secondary btn-sm" onClick={() => setShow((v) => !v)}>
          <Icon name={show ? "eyeOff" : "eye"} size={14} /> {show ? "Cavabı gizlət" : "Cavabı göstər"}
        </button>
        {show && q.type === "OPEN_ENDED" && q.correctAnswer && <span className="text-muted">Düzgün cavab: <b className="text-ink">{q.correctAnswer}</b></span>}
        {show && item.answerBy && (
          item.answer === null ? <span className="badge-muted">{item.answerBy} cavab verməyib</span>
          : item.isCorrect ? <span className="badge-ok">{item.answerBy} düz cavab verib</span>
          : item.isCorrect === false ? <span className="badge-bad">{item.answerBy} səhv cavab verib</span> : null
        )}
      </div>
      )}
      <ItemComments target={{ sharedId: item.id }} comments={item.comments} canEdit={moderator} onChanged={onChanged} hint="İzah yazın – qrupdakı hamı görəcək. Link, şəkil və video da əlavə edə bilərsiniz." />
    </article>
  );
}

/** Sualı qrupun "Aktiv baxılan suallar" panelinə göndərir. Bir qrup varsa birbaşa, bir neçə varsa seçim çıxır. */
let targetsCache: Promise<{ id: string; name: string }[]> | null = null;

export function ShareButton({ questionId, attemptId, className }: { questionId: string; attemptId?: string | null; className?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [choices, setChoices] = useState<{ id: string; name: string }[] | null>(null);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!choices) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setChoices(null); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [choices]);

  async function send(groupId: string) {
    setChoices(null);
    setBusy(true);
    try {
      const r = await api<{ already?: boolean }>("/api/shared", { body: { groupId, questionId, ...(attemptId ? { attemptId } : {}) } });
      setDone(true);
      toast.success(r.already ? "Bu sual artıq ortaq baxışdadır" : "Ortaq baxışa göndərildi");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }
  async function click() {
    setBusy(true);
    try {
      targetsCache ??= api<{ groups: { id: string; name: string }[] }>("/api/shared?targets=1").then((r) => r.groups);
      const groups = await targetsCache;
      setBusy(false);
      if (groups.length === 0) toast.error("Heç bir qrupda deyilsiniz");
      else if (groups.length === 1) await send(groups[0].id);
      else setChoices(groups);
    } catch (e) {
      targetsCache = null;
      setBusy(false);
      toast.error(errMsg(e));
    }
  }

  return (
    <span ref={box} className={cx("relative inline-flex", className)}>
      <button
        type="button"
        onClick={click}
        disabled={busy}
        className={cx("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition", done ? "text-ok" : "text-muted hover:bg-surface-2 hover:text-brand")}
        title="Sualı qrupun “Aktiv baxılan suallar” panelinə göndər – hamı görsün"
      >
        {busy ? <Spinner /> : <Icon name={done ? "check" : "eye"} size={13} />} {done ? "Ortaq baxışdadır" : "Ortaq baxışa göndər"}
      </button>
      {choices && (
        <span className="absolute right-0 top-full z-30 mt-1 w-56 overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-lg">
          <span className="block px-3 py-1.5 text-xs font-semibold text-muted">Hansı qrupa?</span>
          {choices.map((g) => (
            <button key={g.id} type="button" onClick={() => send(g.id)} className="block w-full truncate px-3 py-2 text-left text-sm hover:bg-surface-2">{g.name}</button>
          ))}
        </span>
      )}
    </span>
  );
}
