"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { api, errMsg, uploadImage, useFetch } from "@/lib/api";
import { cx, fmtDateTime, percent } from "@/lib/format";
import { ContactCard, PasswordCard, ProfileEditor } from "@/components/settings";
import { PushCard } from "@/components/PushNotifications";
import StudentAssignments from "@/components/StudentAssignments";
import AssignmentCalendar from "@/components/AssignmentCalendar";
import RetakeButton from "@/components/RetakeButton";
import PinnedList from "@/components/PinnedList";
import { CoverArt, COVER_BOX } from "@/components/covers";
import { PostCard, VideoPackageBlock, type PostLite, type VideoLite } from "@/components/content";
import { SubjectBadges } from "@/components/Subjects";
import {
  Avatar, Empty, ErrorBox, Field, Icon, Img, Modal, SkeletonList, Spinner, FolderTabs, useConfirm, useToast,
} from "@/components/ui";

interface GroupCard {
  id: string;
  name: string;
  description: string | null;
  schedule: string | null;
  isActive?: boolean;
  members?: number;
  state?: "owner" | "member" | "pending" | "none";
  teacher?: { name: string };
  teacherId?: string;
}
interface TestCard {
  id: string;
  name: string;
  description: string | null;
  isPublished: boolean;
  isPublic: boolean;
  isTimed: boolean;
  duration: number | null;
  rewardEnabled: boolean;
  rewardMinCorrect: number | null;
  rewardCoins: number | null;
  _count: { questions: number };
  member: boolean;
}
interface Profile {
  user: { id: string; name: string; role: "STUDENT" | "TEACHER" | "ADMIN"; bio: string | null; photo: string | null; coverPhoto: string | null; subjects?: string[]; createdAt: string; experienceYears?: number | null; liveOnline?: boolean };
  isOwn: boolean;
  // E-poçt/telefon: yalnız tələbənin müəllimi, admin və özü üçün gəlir
  contact?: { email: string | null; phone: string | null } | null;
  stats: { students?: string | null; groups?: number; posts?: number; attempts?: number };
  groups: GroupCard[];
  posts: (PostLite & { group: { id: string; name: string } })[];
  hiddenPosts: number;
  tests: TestCard[];
  videos: { id: string; name: string; description: string | null; isPublished: boolean; isPublic: boolean; videos: VideoLite[] }[];
}
interface Tx { id: string; amount: number; type: string; reason: string | null; createdAt: string; counterpartyId: string | null; counterpartyName: string | null }
interface Attempt { id: string; score: number | null; totalScore: number | null; finishedAt: string | null; package: { name: string } }

const TX_LABEL: Record<string, string> = {
  INITIAL_GRANT: "Başlanğıc bonus",
  TEST_CREATED: "Test yaradıldı",
  CORRECT_ANSWER: "Düzgün cavablar",
  RANK_REWARD: "Reytinq mükafatı",
  PURCHASE: "Alış-veriş",
  ADMIN_ADJUST: "Admin düzəlişi",
  GIFT_SENT: "Göndərilən hədiyyə",
  GIFT_RECEIVED: "Müəllimdən hədiyyə",
  TEST_REWARD: "Test mükafatı",
};

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="page"><SkeletonList rows={3} className="h-40" /></div>}>
      <ProfileInner />
    </Suspense>
  );
}

function ProfileInner() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { user: me, logout } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch<Profile>(`/api/users/${id}`);
  const [edit, setEdit] = useState(false);
  const [join, setJoin] = useState<GroupCard | null>(null);

  if (loading) return <div className="page"><SkeletonList rows={3} className="h-40" /></div>;
  if (error || !data) return <div className="page"><ErrorBox message={error ?? "Profil tapılmadı"} onRetry={reload} /></div>;

  const { user, isOwn } = data;
  const isTeacher = user.role === "TEACHER";
  const viewerStudent = me?.role === "STUDENT";
  const groupHref = (g: { id: string; state?: string }) =>
    g.state === "owner" && me?.role === "TEACHER" ? `/teacher/groups/${g.id}` : viewerStudent ? `/student/groups/${g.id}` : null;

  const tabs: { id: string; label: string; count?: number; own?: boolean }[] = isTeacher
    ? [
        { id: "posts", label: "Paylaşımlar", count: data.stats.posts },
        { id: "groups", label: "Qruplar", count: data.groups.length },
        { id: "tests", label: "Testlər", count: data.tests.length },
        { id: "videos", label: "Videolar", count: data.videos.length },
      ]
    : user.role === "STUDENT"
      ? [{ id: "groups", label: "Qruplar", count: data.groups.length }]
      : [];
  if (isOwn && me?.role === "STUDENT") tabs.push({ id: "results", label: "Nəticələr", own: true });
  if (isOwn && me?.role === "STUDENT") tabs.push({ id: "tasks", label: "Tapşırıqlar", own: true });
  // Müəllim tələbənin öz testlərindəki keçmişini görür (hər cəhddə hansı sual səhvdir)
  if (!isOwn && me?.role === "TEACHER" && user.role === "STUDENT") tabs.push({ id: "history", label: "Test keçmişi" });
  // Tapşırıq təqvimi: tələbənin özü və müəllimi görür (digər tələbələr yox)
  if (!isOwn && me?.role === "TEACHER" && user.role === "STUDENT") tabs.push({ id: "tasks", label: "Tapşırıqlar" });
  if (!isOwn && me?.role === "TEACHER" && user.role === "STUDENT") tabs.push({ id: "pinned", label: "Saxlanmış suallar" });
  if (isOwn && me?.role !== "ADMIN") tabs.push({ id: "coins", label: "Coin tarixçəsi", own: true });
  if (isOwn) tabs.push({ id: "settings", label: "Tənzimləmələr", own: true });

  const wanted = search.get("tab");
  const tab = tabs.some((t) => t.id === wanted) ? (wanted as string) : tabs[0]?.id;
  const setTab = (t: string) => router.replace(`/u/${id}?tab=${t}`, { scroll: false });

  return (
    <div className="page space-y-6">
      {/* Profil başlığı: kənarlara qədər, boşluqsuz */}
      <section className="cover-under cover-frame card -mx-4 -mt-[90px] overflow-hidden rounded-none border-x-0 border-t-0 shadow-none sm:-mx-6 sm:-mt-[98px] lg:-mx-8 lg:-mt-[106px]">
        <div className={`cover-box relative overflow-hidden border-b border-line bg-surface-2 ${COVER_BOX}`}>
          <CoverArt value={user.coverPhoto} seed={user.id} />
          {isOwn && me?.role !== "ADMIN" && (
            <button
              onClick={() => setEdit(true)}
              aria-label="Divar kağızını dəyiş"
              className="cover-top absolute right-4 grid h-10 w-10 place-items-center rounded-full border border-line bg-white shadow-soft transition hover:bg-tint"
            >
              <Icon name="image" size={18} />
            </button>
          )}
        </div>
        <div className="relative flow-root px-5 pb-6 sm:px-8">
          {isOwn && me?.role !== "ADMIN" && (
            <button
              onClick={() => setEdit(true)}
              aria-label="Profili redaktə et"
              className="absolute right-5 top-4 grid h-10 w-10 place-items-center rounded-full border border-line bg-white shadow-soft transition hover:bg-tint sm:right-8"
            >
              <Icon name="edit" size={17} />
            </button>
          )}
          <Avatar src={user.photo} name={user.name} size={132} className="-mt-[44px] !h-[88px] !w-[88px] !text-[32px] border-4 border-white bg-tint text-ink shadow-soft sm:-mt-[66px] sm:!h-[132px] sm:!w-[132px] sm:!text-[50px]" />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{user.name}</h1>
            <span className={user.role === "TEACHER" ? "badge-brand" : user.role === "ADMIN" ? "badge-bad" : "badge-warn"}>
              {user.role === "TEACHER" ? "Müəllim" : user.role === "ADMIN" ? "Admin" : "Tələbə"}
            </span>
            {isTeacher && <SubjectBadges subjects={user.subjects} />}
            {isTeacher && user.experienceYears != null && user.experienceYears > 0 && <span className="badge-muted"><Icon name="briefcase" size={12} /> {user.experienceYears} il təcrübə</span>}
            {isTeacher && data.stats.students != null && data.stats.students !== "0" && <span className="badge-muted"><Icon name="grad" size={12} /> {data.stats.students} tələbə</span>}
            {isTeacher && user.liveOnline && <span className="badge-info"><Icon name="live" size={12} /> Canlı onlayn dərs</span>}
          </div>
          {user.bio ? (
            <p className="mt-2 line-clamp-4 max-w-3xl whitespace-pre-wrap">{user.bio}</p>
          ) : isOwn && me?.role !== "ADMIN" ? (
            <p className="mt-2 text-muted">Haqqında bir şey yaz: qələmə bas.</p>
          ) : null}
          {!isOwn && data.contact && (data.contact.email || data.contact.phone) && (
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {data.contact.email && <a href={`mailto:${data.contact.email}`} className="inline-flex items-center gap-1.5 text-muted hover:text-ink"><Icon name="mail" size={15} /> {data.contact.email}</a>}
              {data.contact.phone && <a href={`tel:${data.contact.phone}`} className="inline-flex items-center gap-1.5 text-muted hover:text-ink"><Icon name="phone" size={15} /> {data.contact.phone}</a>}
            </p>
          )}
        </div>
      </section>
      {edit && <ProfileEditor open withCover onClose={() => { setEdit(false); reload(); }} />}

      {tabs.length > 0 && (
      <FolderTabs tabs={tabs} value={tab} onChange={setTab}>

      {tab === "posts" && <PostsTab data={data} isOwn={isOwn && me?.role === "TEACHER"} reload={reload} />}

      {tab === "groups" && (
        data.groups.length === 0 ? (
          <Empty icon="users" title="Qrup yoxdur" />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {data.groups.map((g) => (
              <article key={g.id} className={cx("card relative flex flex-col gap-3 p-5 transition", groupHref(g) && "hover:-translate-y-0.5 hover:border-line-strong")}>
                {/* Kartın hər yeri qrup səhifəsinə aparır (düymələr üstdə qalır) */}
                {groupHref(g) && <Link href={groupHref(g)!} className="absolute inset-0 rounded-[inherit]" aria-label={g.name} />}
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 break-words text-lg font-bold [overflow-wrap:anywhere]">{g.name}</h3>
                  {g.state === "member" && <span className="badge-ok">Qrupdasan</span>}
                  {g.state === "pending" && <span className="badge-warn">Gözlənilir</span>}
                  {g.isActive === false && <span className="badge-muted">Deaktiv</span>}
                </div>
                {g.description && <p className="text-sm text-muted">{g.description}</p>}
                <div className="flex flex-wrap gap-2">
                  {g.schedule && <span className="badge-brand"><Icon name="calendar" size={12} /> {g.schedule}</span>}
                  {g.members !== undefined && <span className="badge-muted"><Icon name="users" size={12} /> {g.members} üzv</span>}
                  {g.teacher && <span className="badge-muted">{g.teacher.name}</span>}
                </div>
                <div className="relative mt-auto flex justify-end pt-1">
                  {g.state === "owner" && me?.role === "TEACHER" && <Link href={`/teacher/groups/${g.id}`} className="btn-secondary btn-sm">İdarə et</Link>}
                  {g.state === "member" && <Link href={`/student/groups/${g.id}`} className="btn-primary btn-sm">Qrupa keç</Link>}
                  {g.state === "none" && viewerStudent && <button className="btn-primary btn-sm" onClick={() => setJoin(g)}>Müraciət et</button>}
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {tab === "tests" && (
        data.tests.length === 0 ? (
          <Empty icon="file" title="Açıq test yoxdur" text="Müəllim testləri profilində açıq göstərəndə burada görünür." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.tests.map((t) => (
              <article key={t.id} className="card flex flex-col gap-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-bold">{t.name}</h3>
                  {isOwn && <span className={t.isPublished ? "badge-ok" : "badge-muted"}>{t.isPublished ? "Dərc olunub" : "Qaralama"}</span>}
                </div>
                {t.description && <p className="line-clamp-2 text-sm text-muted">{t.description}</p>}
                <div className="flex flex-wrap gap-2">
                  <span className="badge-brand">{t._count.questions} sual</span>
                  {t.isTimed && t.duration && <span className="badge-muted"><Icon name="clock" size={12} /> {Math.round(t.duration / 60)} dəq</span>}
                  {t.rewardEnabled && t.rewardCoins && (
                    <span className="badge-warn"><Icon name="coin" size={12} /> {t.rewardMinCorrect}+ düz = {t.rewardCoins} coin</span>
                  )}
                </div>
                <div className="relative mt-auto flex justify-end pt-1">
                  {isOwn && me?.role === "TEACHER" ? (
                    <Link href="/teacher/tests" className="btn-secondary btn-sm">İdarə et</Link>
                  ) : t.member ? (
                    <Link href="/student/my-tests" className="btn-primary btn-sm">Testlərə keç</Link>
                  ) : (
                    <span className="badge-muted"><Icon name="lock" size={12} /> Qrup üzvləri üçün</span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {tab === "videos" && (
        data.videos.length === 0 ? (
          <Empty icon="video" title="Açıq video yoxdur" />
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {data.videos.map((p) => <VideoPackageBlock key={p.id} pkg={p} />)}
          </div>
        )
      )}

      {tab === "results" && <ResultsTab />}
      {tab === "tasks" && (
        <div className="space-y-6">
          <AssignmentCalendar studentId={user.id} />
          {isOwn && <div className="max-w-3xl"><StudentAssignments /></div>}
        </div>
      )}
      {tab === "history" && <HistoryTab studentId={user.id} studentName={user.name} />}
      {tab === "pinned" && <PinnedList viewer="teacher" studentId={user.id} />}
      {tab === "coins" && <CoinsTab />}
      {tab === "settings" && (
        <div className="grid max-w-3xl gap-5">
          <ContactCard />
          <PushCard />
          <PasswordCard />
          <section className="card flex items-center justify-between gap-4 p-5 sm:p-6">
            <div>
              <h2 className="text-lg font-bold">Hesabdan çıxış</h2>
              <p className="text-sm text-muted">Bu cihazda sessiyanı bitirin.</p>
            </div>
            <button className="btn-secondary" onClick={logout}><Icon name="logout" size={16} /> Çıxış</button>
          </section>
        </div>
      )}

      </FolderTabs>
      )}

      <JoinModal group={join} onClose={() => setJoin(null)} onDone={() => { setJoin(null); toast.success("Müraciət göndərildi"); reload(); }} />
    </div>
  );
}


function JoinModal({ group, onClose, onDone }: { group: GroupCard | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!group) return;
    setBusy(true);
    try {
      await api("/api/enrollment/request", { body: { groupId: group.id, message } });
      setMessage("");
      onDone();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={!!group}
      onClose={onClose}
      title={`“${group?.name ?? ""}” qrupuna müraciət`}
      size="sm"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Ləğv et</button>
          <button className="btn-primary" onClick={send} disabled={busy}>{busy ? <Spinner /> : "Göndər"}</button>
        </>
      }
    >
      <Field label="Müəllimə mesaj (istəyə bağlı)">
        <textarea className="input min-h-24" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Müəllimə bir şey yazmaq istəyirsinizsə…" />
      </Field>
    </Modal>
  );
}

/* ───── Paylaşımlar: müəllimin öz profilində yazma sahəsi var ───── */
function PostsTab({ data, isOwn, reload }: { data: Profile; isOwn: boolean; reload: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  // Paylaşım bir neçə qrupa birlikdə göndərilə bilər
  const [picked, setPicked] = useState<string[]>([]);
  const [content, setContent] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [isPublic, setIsPublic] = useState(true);
  const [posting, setPosting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const groups = data.groups;
  const chosen = picked.filter((id) => groups.some((g) => g.id === id));
  const allPicked = groups.length > 0 && chosen.length === groups.length;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function pickImages(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    try {
      const urls = await Promise.all([...files].slice(0, 4 - images.length).map(uploadImage));
      setImages((p) => [...p, ...urls].slice(0, 4));
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function publish() {
    if (!groups.length) return toast.error("Əvvəlcə qrup yaradın");
    if (!chosen.length) return toast.error("Ən azı bir qrup seçin");
    if (!content.trim()) return;
    setPosting(true);
    try {
      await api("/api/posts", { body: { groupIds: chosen, content, images, visibility: isPublic ? "PUBLIC" : "GROUP" } });
      setContent("");
      setImages([]);
      toast.success(chosen.length > 1 ? `${chosen.length} qrupda paylaşıldı` : "Paylaşıldı");
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setPosting(false);
    }
  }

  async function removePost(p: PostLite & { group: { id: string } }) {
    if (!(await confirm({ title: "Paylaşım silinsin?", confirmText: "Sil", danger: true }))) return;
    try {
      // Bir neçə qrupa göndərilibsə hamısından silinir
      await api(`/api/groups/${p.group.id}/posts?postId=${p.id}&all=1`, { method: "DELETE" });
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  return (
    <div className="grid max-w-4xl gap-4">
      {isOwn && (
        <div className="card p-4">
          <textarea className="input min-h-24" placeholder="Tələbələrə nəsə paylaşın…" value={content} onChange={(e) => setContent(e.target.value)} />
          {images.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {images.map((u) => (
                <span key={u} className="relative h-20 w-20 overflow-hidden rounded-xl border border-line">
                  <Img src={u} className="h-full w-full object-cover" />
                  <button onClick={() => setImages((p) => p.filter((x) => x !== u))} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-white" aria-label="Şəkli sil">
                    <Icon name="x" size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
          {/* Qruplar: bir neçəsini birlikdə seçmək olar */}
          {groups.length > 0 && (
            <fieldset className="mt-3">
              <legend className="mb-1.5 flex w-full items-center justify-between text-xs font-bold text-muted">
                <span>Hansı qruplarda paylaşılsın?</span>
                <button type="button" className="font-semibold text-brand hover:underline" onClick={() => setPicked(allPicked ? [] : groups.map((g) => g.id))}>
                  {allPicked ? "Seçimi təmizlə" : "Hamısını seç"}
                </button>
              </legend>
              <div className="flex flex-wrap gap-2">
                {groups.map((g) => {
                  const on = chosen.includes(g.id);
                  return (
                    <label
                      key={g.id}
                      className={cx(
                        "flex max-w-full cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm transition",
                        on ? "border-brand bg-tint font-semibold" : "border-line hover:bg-surface-2",
                      )}
                    >
                      <input type="checkbox" className="h-4 w-4 shrink-0 accent-[rgb(var(--brand))]" checked={on} onChange={() => toggle(g.id)} />
                      <span className="min-w-0 break-words [overflow-wrap:anywhere]">{g.name}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button className="btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={uploading || images.length >= 4} aria-label="Şəkil əlavə et">
              {uploading ? <Spinner /> : <Icon name="image" size={16} />}
            </button>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => pickImages(e.target.files)} />
            <button type="button" onClick={() => setIsPublic((v) => !v)} className={cx("btn-secondary btn-sm", isPublic && "!bg-iris/30")}>
              <Icon name={isPublic ? "globe" : "lock"} size={14} /> {isPublic ? "Hamıya açıq" : "Yalnız qrup"}
            </button>
            <button className="btn-primary btn-sm ml-auto" onClick={publish} disabled={posting || !content.trim() || chosen.length === 0}>
              {posting ? <Spinner /> : <Icon name="send" size={14} />} Paylaş{chosen.length > 1 ? ` (${chosen.length})` : ""}
            </button>
          </div>
        </div>
      )}

      {data.posts.length === 0 ? (
        <Empty icon="message" title="Hələ paylaşım yoxdur" />
      ) : (
        data.posts.map((p) => (
          <PostCard key={p.id} post={{ ...p, teacher: { id: data.user.id, name: data.user.name, photo: data.user.photo } }} onDelete={isOwn ? () => removePost(p) : undefined} />
        ))
      )}

    </div>
  );
}

/** Müəllim üçün: tələbənin bu müəllimin testlərindəki cəhdləri, testlər üzrə qruplaşdırılmış */
function HistoryTab({ studentId, studentName }: { studentId: string; studentName: string }) {
  const { data, loading, error, reload } = useFetch<{ attempts: (Attempt & { package: { id: string; name: string; isBank: boolean; isMonthly: boolean } })[] }>(
    `/api/teacher/student-attempts/${studentId}`,
  );
  const confirm = useConfirm();
  const toast = useToast();
  // Səhvən daxil olunmuş / vaxtı boşa çıxmış cəhdi silmək: ortalama və cədvəllər onsuz hesablanır
  async function removeAttempt(a: Attempt & { package: { name: string } }) {
    const ok = await confirm({
      title: "Cəhd silinsin?",
      message: `“${a.package.name}” – ${a.score}/${a.totalScore} nəticəli cəhd birdəfəlik silinəcək. Tələbənin ortalaması, reytinq və aylıq cədvəl onsuz yenidən hesablanacaq. Verilmiş coin geri alınmır.`,
      confirmText: "Sil",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/api/attempts/${a.id}`, { method: "DELETE" });
      toast.success("Cəhd silindi");
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }
  if (loading && !data) return <SkeletonList />;
  if (error || !data) return <ErrorBox message={error ?? "Xəta"} onRetry={reload} />;
  if (data.attempts.length === 0) return <Empty icon="file" title="Testlərinizdə hələ cəhd yoxdur" />;
  const groups = new Map<string, typeof data.attempts>();
  for (const a of data.attempts) groups.set(a.package.id, [...(groups.get(a.package.id) ?? []), a]);
  return (
    <div className="max-w-3xl space-y-4">
      {[...groups.values()].map((list) => {
        const pk = list[0].package;
        const avg = Math.round((list.reduce((n, a) => n + percent(a.score, a.totalScore), 0) / list.length) * 10) / 10;
        return (
          <section key={pk.id} className="card overflow-hidden">
            <header className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2 px-4 py-2.5">
              <p className="min-w-0 flex-1 break-words font-bold [overflow-wrap:anywhere]">{pk.name}</p>
              {pk.isBank && <span className="badge-brand">Sual bankı</span>}
              {pk.isMonthly && <span className="badge-brand">Aylıq sınaq</span>}
              <span className="text-xs text-muted">{list.length} cəhd · orta <b className="text-[#1d4ed8]">{avg}%</b></span>
              <RetakeButton bank={pk.isBank} packageId={pk.id} studentId={studentId} packageName={pk.name} studentName={studentName} />
            </header>
            <div className="divide-y divide-line">
              {list.map((a) => {
                const p = percent(a.score, a.totalScore);
                return (
                  <div key={a.id} className="flex items-center">
                    <Link href={`/teacher/attempts/${a.id}`} className="row-link min-w-0 flex-1">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{a.score}/{a.totalScore} düz</p>
                        <p className="text-xs text-muted">{fmtDateTime(a.finishedAt)}</p>
                      </div>
                      <span className={p >= 70 ? "badge-ok" : p >= 40 ? "badge-warn" : "badge-bad"}>{p}%</span>
                    </Link>
                    <button type="button" className="btn-icon mr-2 shrink-0 text-muted hover:!text-bad" aria-label="Cəhdi sil" title="Cəhdi sil" onClick={() => removeAttempt(a)}>
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function ResultsTab() {
  const attempts = useFetch<Attempt[]>("/api/attempts");
  const done = (attempts.data ?? []).filter((a) => a.finishedAt);
  if (attempts.loading) return <SkeletonList />;
  if (done.length === 0) return <Empty icon="file" title="Hələ tamamlanmış test yoxdur" />;
  return (
    <div className="card max-w-3xl divide-y-2 divide-line overflow-hidden">
      {done.map((a) => {
        const p = percent(a.score, a.totalScore);
        return (
          <Link key={a.id} href={`/student/attempts/${a.id}`} className="row-link">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{a.package.name}</p>
              <p className="text-xs text-muted">{fmtDateTime(a.finishedAt)}</p>
            </div>
            <span className="text-sm text-muted">{a.score}/{a.totalScore}</span>
            <span className={p >= 70 ? "badge-ok" : p >= 40 ? "badge-warn" : "badge-bad"}>{p}%</span>
          </Link>
        );
      })}
    </div>
  );
}

/** Coin tarixçəsi: 16 sətirlik səhifələr; ad, miqdar aralığı və tarix aralığı (təqvim) ilə filtr */
function CoinsTab() {
  const [f, setF] = useState({ q: "", min: "", max: "", from: "", to: "" });
  const [applied, setApplied] = useState(f);
  const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ page: String(page), ...Object.fromEntries(Object.entries(applied).filter(([, v]) => v.trim())) }).toString();
  const coins = useFetch<{ balance: number; transactions: Tx[]; total: number; page: number; pages: number }>(`/api/coins?${qs}`);
  // Ad yazanda bir az gözləyib tətbiq olunur
  useEffect(() => {
    const t = setTimeout(() => { setApplied(f); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [f]);
  const filtered = Object.values(applied).some((v) => v.trim());
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const list = coins.data?.transactions ?? [];
  const pages = coins.data?.pages ?? 1;

  const filters = (
    <div className="card mb-3 flex max-w-3xl flex-wrap gap-2 p-3">
      <label className="relative min-w-[180px] flex-1">
        <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input className="input h-10 pl-9 text-sm" placeholder="Ada görə axtar" value={f.q} onChange={set("q")} aria-label="Ada görə axtar" />
      </label>
      <div className="flex w-full items-center gap-1.5 sm:w-[190px]">
        <input className="input h-10 min-w-0 text-sm" type="number" min={0} inputMode="numeric" placeholder="Min" value={f.min} onChange={set("min")} aria-label="Ən az miqdar" />
        <span className="text-muted">–</span>
        <input className="input h-10 min-w-0 text-sm" type="number" min={0} inputMode="numeric" placeholder="Maks" value={f.max} onChange={set("max")} aria-label="Ən çox miqdar" />
      </div>
      <div className="flex w-full items-center gap-1.5 sm:w-auto">
        <input className="input h-10 min-w-0 flex-1 px-2 text-sm sm:w-[150px] sm:flex-none" type="date" value={f.from} max={f.to || undefined} onChange={set("from")} aria-label="Başlanğıc tarix" />
        <span className="text-muted">–</span>
        <input className="input h-10 min-w-0 flex-1 px-2 text-sm sm:w-[150px] sm:flex-none" type="date" value={f.to} min={f.from || undefined} onChange={set("to")} aria-label="Son tarix" />
      </div>
      {filtered && (
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs text-muted">{coins.data?.total ?? 0} nəticə</span>
          <button type="button" className="btn-ghost btn-sm" onClick={() => { const e = { q: "", min: "", max: "", from: "", to: "" }; setF(e); setApplied(e); setPage(1); }}>
            <Icon name="x" size={14} /> Filtri təmizlə
          </button>
        </div>
      )}
    </div>
  );

  if (coins.loading && !coins.data) return <SkeletonList />;
  if (list.length === 0 && !filtered && page === 1) {
    return <Empty icon="coin" title="Hələ coin əməliyyatı yoxdur" text="Coin müəllimlərdən hədiyyə və ya test mükafatı kimi gəlir." />;
  }
  return (
    <div>
    {filters}
    {list.length === 0 ? (
      <p className="card max-w-3xl p-6 text-center text-sm text-muted">Filtrə uyğun əməliyyat yoxdur.</p>
    ) : (
    <div className="card max-w-3xl divide-y-2 divide-line overflow-hidden">
      {list.map((t) => (
        <div key={t.id} className="flex items-center gap-3 px-4 py-3">
          <span className={cx("grid h-9 w-9 place-items-center rounded-full border border-line", t.amount > 0 ? "bg-ok/25" : "bg-bad/10")}>
            <Icon name={t.amount > 0 ? "plus" : "coin"} size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              {TX_LABEL[t.type] ?? t.type}
              {t.counterpartyName && (
                <>
                  <span className="font-normal text-muted">{t.type === "GIFT_SENT" ? " → " : " · "}</span>
                  {t.counterpartyId ? (
                    <Link href={`/u/${t.counterpartyId}`} className="hover:underline">{t.counterpartyName}</Link>
                  ) : t.counterpartyName}
                </>
              )}
              {!t.counterpartyName && t.type === "GIFT_SENT" && <span className="font-normal text-muted"> → silinmiş hesab</span>}
            </p>
            <p className="truncate text-xs text-muted" title={fmtDateTime(t.createdAt)}>
              {t.reason && t.reason !== TX_LABEL[t.type] && t.reason !== "Müəllimdən hədiyyə" ? `${t.reason} · ` : ""}{fmtDateTime(t.createdAt)}
            </p>
          </div>
          <span className={cx("font-extrabold tabular-nums", t.amount > 0 ? "text-ok" : "text-bad")}>{t.amount > 0 ? "+" : ""}{t.amount}</span>
        </div>
      ))}
    </div>
    )}
    {pages > 1 && (
      <nav className="mt-3 flex max-w-3xl items-center justify-center gap-1" aria-label="Səhifələr">
        <button type="button" className="btn-icon" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Əvvəlki səhifə"><Icon name="left" size={18} /></button>
        {pageList(page, pages).map((p, i) =>
          p === 0 ? (
            <span key={`g${i}`} className="px-1 text-muted">…</span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => setPage(p)}
              aria-current={p === page ? "page" : undefined}
              className={cx("h-9 min-w-9 rounded-lg px-2 text-sm font-semibold tabular-nums transition", p === page ? "bg-brand text-white" : "hover:bg-surface-2")}
            >
              {p}
            </button>
          ),
        )}
        <button type="button" className="btn-icon" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Növbəti səhifə"><Icon name="right" size={18} /></button>
      </nav>
    )}
    </div>
  );
}

/** 1 … 4 5 6 … 12 (0 = boşluq) */
function pageList(cur: number, total: number): number[] {
  const want = new Set([1, total, cur - 1, cur, cur + 1].filter((p) => p >= 1 && p <= total));
  const out: number[] = [];
  let prev = 0;
  for (const p of [...want].sort((a, b) => a - b)) {
    if (p - prev > 1) out.push(0);
    out.push(p);
    prev = p;
  }
  return out;
}
