"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth, type User } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { cx, timeAgo } from "@/lib/format";
import { LANGS, useLang, type DictKey } from "@/lib/i18n";
import { Avatar, FullPageLoader, Icon, Modal, type IconName } from "@/components/ui";
import { BRAND, LogoMark } from "@/components/Logo";
import { Flag } from "@/components/Flags";
import ThemeToggle from "@/components/ThemeToggle";

type ShellRole = "STUDENT" | "TEACHER" | "ADMIN" | "ANY";

const HOME: Record<User["role"], string> = { STUDENT: "/student", TEACHER: "/teacher", ADMIN: "/admin" };

/* ───── Axtarış (üst zolaqda, Notion üslubu) ───── */
export interface Hit { kind: string; id: string; title: string; sub: string; href: string; photo: string | null }

const RECENT_KEY = "eduflow-recent-search";
function readRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]").slice(0, 5); } catch { return []; }
}
function removeRecent(q: string) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(readRecent().filter((x) => x !== q))); } catch { /* ignore */ }
}
export function saveRecent(q: string) {
  const v = q.trim();
  if (v.length < 2) return;
  try {
    const rest = readRecent().filter((x) => x.toLocaleLowerCase("az") !== v.toLocaleLowerCase("az"));
    localStorage.setItem(RECENT_KEY, JSON.stringify([v, ...rest].slice(0, 5)));
  } catch { /* ignore */ }
}

/** Axtarılan hərfləri yaşıl işarələyir */
export function Mark({ text, q }: { text: string; q: string }) {
  const t = q.trim().toLocaleLowerCase("az");
  const i = t ? text.toLocaleLowerCase("az").indexOf(t) : -1;
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark className="rounded bg-tint px-px text-brand-hover">{text.slice(i, i + t.length)}</mark>{text.slice(i + t.length)}</>;
}

export const HIT_ICON: Record<string, IconName> = { groups: "users", tests: "file", videos: "video", posts: "news", people: "user" };

function Search({ t }: { t: (k: DictKey) => string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const ready = q.trim().length >= 2;

  useEffect(() => {
    if (!ready) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHits([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal });
        const d = await res.json();
        setHits(res.ok ? d.results : []);
        setSel(-1);
      } catch {
        /* ləğv və ya şəbəkə xətası */
      } finally {
        setBusy(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, ready]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false);
    setQ("");
  }, [pathname]);

  useEffect(() => {
    const click = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const typing = /INPUT|TEXTAREA|SELECT/.test(el?.tagName ?? "") || !!el?.isContentEditable;
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
    };
  }, []);

  const go = (h: Hit) => {
    saveRecent(q);
    setOpen(false);
    setQ("");
    router.push(h.href);
  };
  const all = () => {
    saveRecent(q);
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  const groups = hits.reduce<Record<string, Hit[]>>((m, h) => ((m[h.kind] ??= []).push(h), m), {});
  const LABEL: Record<string, string> = {
    people: t("people"), groups: t("groups"), tests: t("tests"), videos: t("videos"), posts: "Paylaşımlar",
  };
  const showRecent = open && !ready && recent.length > 0;

  return (
    <div ref={box} className="relative w-full max-w-[560px]" role="search">
        <div className="nsearch">
          <Icon name="search" size={18} className="shrink-0 text-muted" />
          <input
            ref={input}
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => { setRecent(readRecent()); setOpen(true); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === "Enter" && ready) { if (sel >= 0 && hits[sel]) go(hits[sel]); else all(); }
              else if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
            }}
            placeholder={t("search")}
            aria-label={t("search")}
            autoComplete="off"
            enterKeyHint="search"
            className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] font-medium text-ink placeholder:font-normal placeholder:text-muted/80 focus:outline-none focus:ring-0"
          />
          {q ? (
            <button
              type="button"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink"
              aria-label="Təmizlə"
              onClick={() => { setQ(""); input.current?.focus(); }}
            >
              <Icon name="x" size={14} stroke={2.4} />
            </button>
          ) : null}
        </div>

      {(showRecent || (open && ready)) && (
        <div className="search-pop animate-slide-in">
          <div className="search-scroll">
            {showRecent && (
              <>
                <p className="search-gh">Son axtarışlar</p>
                {recent.map((r) => (
                  <div key={r} className="group/rec flex items-center">
                    <button type="button" className="search-item min-w-0 flex-1" onClick={() => { setQ(r); input.current?.focus(); }}>
                      <span className="search-ic"><Icon name="clock" size={13} /></span>
                      <span className="truncate text-[13px] font-semibold">{r}</span>
                    </button>
                    <button
                      type="button"
                      className="mr-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-bad"
                      aria-label={`“${r}” axtarışını sil`}
                      title="Sil"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { removeRecent(r); setRecent(readRecent()); input.current?.focus(); }}
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                ))}
              </>
            )}
            {ready && busy && hits.length === 0 && <p className="px-3 py-3 text-[13px] text-muted">…</p>}
            {ready && !busy && hits.length === 0 && <p className="px-3 py-3 text-[13px] text-muted">{t("searchNone")}</p>}
            {ready && Object.entries(groups).map(([kind, list]) => (
              <div key={kind}>
                <p className="search-gh">{LABEL[kind] ?? kind}</p>
                {list.map((h) => {
                  const i = hits.indexOf(h);
                  return (
                    <button
                      key={`${h.kind}${h.id}`}
                      type="button"
                      onMouseEnter={() => setSel(i)}
                      onClick={() => go(h)}
                      className={cx("search-item", sel === i && "bg-surface-2")}
                    >
                      {h.kind === "people" ? (
                        <Avatar src={h.photo} name={h.title} size={26} />
                      ) : (
                        <span className="search-ic"><Icon name={HIT_ICON[h.kind] ?? "file"} size={13} /></span>
                      )}
                      <span className="min-w-0 text-left">
                        <span className="block truncate text-[13px] font-semibold"><Mark text={h.title} q={q} /></span>
                        <span className="block truncate text-[11px] text-muted">{h.sub}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          {ready && hits.length > 0 && (
            <button
              type="button"
              onClick={all}
              className="mt-1 w-full border-t border-line px-3 pb-1.5 pt-2.5 text-center text-[13px] font-bold text-brand-hover hover:underline"
            >
              Bütün nəticələrə bax →
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface Notice { id: string; text: string; href: string; at: string }
interface SideGroup { id: string; name: string; href: string }

/* Qrupları rənglə ayırmaq üçün sabit palitra (ada görə) */
const DOTS = ["#3b6ea5", "#b7791f", "#7a2e3a", "#2f7d5b", "#5b3fa3", "#2b6360"];
const dotOf = (s: string) => DOTS[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % DOTS.length];

type Link_ = { href: string; label: string; icon: IconName; match?: string[]; exact?: boolean; badge?: number };
type Section = { title?: string; items: Link_[]; groups?: SideGroup[]; groupsMore?: Link_ };

function SideLink({ l, active, onClick }: { l: Link_; active: boolean; onClick?: () => void }) {
  const cls = cx("side-it", active && "on");
  const inner = (
    <>
      <Icon name={l.icon} size={18} />
      <span className="min-w-0 flex-1 truncate">{l.label}</span>
      {!!l.badge && <span className="side-badge">{l.badge}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>{inner}</button>
  ) : (
    <Link href={l.href} className={cls} aria-current={active ? "page" : undefined}>{inner}</Link>
  );
}

export default function AppShell({ role, children }: { role: ShellRole; children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const search = typeof window !== "undefined" ? window.location.search : "";
  const { lang, setLang, t } = useLang();
  const [langOpen, setLangOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [sheet, setSheet] = useState<{ title: string; items: Link_[] } | null>(null);
  // Bildirişlər: "son baxış" vaxtı brauzerdə saxlanılır; ondan yeni olanlar oxunmamış sayılır
  const [seenTick, setSeenTick] = useState(0);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState(0);
  const [tasks, setTasks] = useState(0);
  const [groups, setGroups] = useState<SideGroup[]>([]);
  const [notes, setNotes] = useState<Notice[]>([]);
  const [reports, setReports] = useState(0);
  // Yan panel açıq/bağlı (kompüterdə), seçim yadda saxlanılır
  const [shut, setShut] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setShut(localStorage.getItem("side-shut") === "1"); } catch { /* yaddaş bağlıdır */ }
  }, []);
  const toggleSide = () => setShut((v) => {
    try { localStorage.setItem("side-shut", v ? "0" : "1"); } catch { /* yaddaş bağlıdır */ }
    return !v;
  });
  const langBox = useRef<HTMLDivElement>(null);
  const meBox = useRef<HTMLDivElement>(null);
  const [meOpen, setMeOpen] = useState(false);
  const createBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login");
    else if (role !== "ANY" && user.role !== role) router.replace(HOME[user.role]);
  }, [user, loading, role, router]);

  // Bildirişlər (60 san-dən bir və səhifə dəyişəndə)
  const loadNotes = useCallback(() => {
    api<{ items: Notice[] }>("/api/notifications").then((d) => setNotes(d.items)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!user) return;
    loadNotes();
    const id = setInterval(loadNotes, 60_000);
    return () => clearInterval(id);
  }, [user, pathname, loadNotes]);

  useEffect(() => {
    if (user?.role !== "TEACHER") return;
    api<{ count: number }>("/api/teacher/requests/count").then((d) => setPending(d.count)).catch(() => {});
    api<{ open: number }>("/api/teacher/reports?count=1").then((d) => setReports(d.open)).catch(() => {});
  }, [user, pathname]);

  // Yan paneldəki qruplar (tələbə: üzv olduğu, müəllim: öz qrupları) və açıq tapşırıq sayı
  useEffect(() => {
    if (!user) return;
    if (user.role === "STUDENT") {
      api<{ enrollments: { status: string; group: { id: string; name: string } }[] }>("/api/enrollment/my")
        .then((d) => setGroups(d.enrollments.filter((e) => e.status === "ACCEPTED").map((e) => ({ id: e.group.id, name: e.group.name, href: `/student/groups/${e.group.id}` }))))
        .catch(() => {});
      api<{ assignments: { status: string; active: boolean }[] }>("/api/student/assignments")
        .then((d) => setTasks(d.assignments.filter((a) => a.status === "pending" && a.active).length))
        .catch(() => {});
    } else if (user.role === "TEACHER") {
      api<{ groups: { id: string; name: string }[] }>("/api/groups")
        .then((d) => setGroups(d.groups.map((g) => ({ id: g.id, name: g.name, href: `/teacher/groups/${g.id}` }))))
        .catch(() => {});
    }
  }, [user, pathname]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLangOpen(false);
    setMeOpen(false);
    setCreateOpen(false);
    setSheet(null);
  }, [pathname]);

  useEffect(() => {
    const click = (e: PointerEvent) => {
      if (langBox.current && !langBox.current.contains(e.target as Node)) setLangOpen(false);
      if (meBox.current && !meBox.current.contains(e.target as Node)) setMeOpen(false);
      if (createBox.current && !createBox.current.contains(e.target as Node)) setCreateOpen(false);
    };
    document.addEventListener("pointerdown", click);
    return () => document.removeEventListener("pointerdown", click);
  }, []);

  if (loading || !user || (role !== "ANY" && user.role !== role)) return <FullPageLoader />;

  const seenKey = `notif-seen:${user.id}`;
  let seen = 0;
  try {
    seen = seenTick >= 0 ? Number(localStorage.getItem(seenKey) ?? 0) : 0;
  } catch { /* brauzer yaddaşı bağlıdırsa hamısı oxunmamış sayılır */ }
  const unread = notes.filter((n) => new Date(n.at).getTime() > seen);
  function openNotes() {
    setFresh(new Set(unread.map((n) => n.id)));
    setNotesOpen(true);
    loadNotes();
    const newest = Math.max(0, ...notes.map((n) => new Date(n.at).getTime()));
    try { localStorage.setItem(seenKey, String(newest)); } catch { /* ignore */ }
    setSeenTick((x) => x + 1);
  }

  const isActive = (l: Link_) => {
    const [path, qs] = l.href.split("?");
    if (qs) return pathname === path && search.includes(qs);
    return (l.match ?? [path]).some((m) => (l.exact ? pathname === m : pathname === m || pathname.startsWith(m + "/")));
  };
  const me = `/u/${user.id}`;

  /* ───── Yan panelin quruluşu (rol üzrə) ───── */
  const sections: Section[] =
    user.role === "STUDENT"
      ? [
          { items: [{ href: "/student", label: t("home"), icon: "home", exact: true }] },
          { title: "Qruplarım", items: [], groups, groupsMore: { href: "/student/teachers", label: "Qrup tap", icon: "plus" } },
          {
            title: "Məşq",
            items: [
              { href: "/student/my-tests", label: t("tests"), icon: "file", match: ["/student/my-tests", "/student/attempts", "/student/results"] },
              { href: "/student/assignments", label: t("tasks"), icon: "checklist", badge: tasks },
              { href: "/student/topics", label: t("topics"), icon: "book", match: ["/student/topics"] },
              { href: `${me}?tab=results`, label: "Nəticələrim", icon: "trophy" },
              { href: "/student/pinned", label: "Saxlanmış suallar", icon: "pin" },
            ],
          },
          {
            title: "Kəşf et",
            items: [
              { href: "/student/teachers", label: "Müəllimlər", icon: "grad", match: ["/student/teachers", "/student/teacher"] },
              { href: "/student/videos", label: t("videos"), icon: "video" },
              { href: "/student/market", label: t("shop"), icon: "bag" },
            ],
          },
        ]
      : user.role === "TEACHER"
        ? [
            { items: [{ href: "/teacher", label: t("home"), icon: "home", exact: true }] },
            { title: "Qruplar", items: [], groups, groupsMore: { href: "/teacher/groups", label: "Bütün qruplar", icon: "users", exact: true } },
            {
              title: "Məzmun",
              items: [
                { href: "/teacher/topics", label: "Mövzular", icon: "book" },
                { href: "/teacher/tests", label: "Test paketləri", icon: "file" },
                { href: "/teacher/lessons", label: t("videos"), icon: "video" },
              ],
            },
            {
              title: "İzləmə",
              items: [
                { href: "/teacher/students", label: t("students"), icon: "grad", match: ["/teacher/students", "/teacher/requests"], badge: pending },
                { href: "/teacher/assignments", label: t("tasks"), icon: "checklist" },
                { href: "/teacher/results", label: "Nəticələr", icon: "chart", match: ["/teacher/results", "/teacher/attempts"] },
                { href: "/teacher/reports", label: "Bildirilən suallar", icon: "flag", badge: reports },
                { href: "/teacher/pinned", label: "Saxlanmış suallar", icon: "pin" },
                { href: "/teacher/market", label: t("shop"), icon: "bag" },
              ],
            },
          ]
        : [
            {
              items: [
                { href: "/admin", label: t("dashboard"), icon: "chart", exact: true },
                { href: "/admin/users", label: t("users"), icon: "users" },
                { href: "/admin/content", label: t("content"), icon: "file" },
                { href: "/admin/carousel", label: t("carousel"), icon: "image" },
                { href: "/admin/pins", label: t("pins"), icon: "pin" },
                { href: "/admin/deleted", label: t("deleted"), icon: "trash" },
                { href: "/admin/site", label: t("site"), icon: "globe" },
              ],
            },
          ];

  const CREATE: Link_[] = [
    { href: "/teacher/tests", label: "Test paketi", icon: "file" },
    { href: me, label: "Paylaşım", icon: "message" },
    { href: "/teacher/assignments/new", label: "Tapşırıq", icon: "checklist" },
    { href: "/teacher/lessons", label: "Video", icon: "video" },
    { href: "/teacher/topics", label: "Mövzu", icon: "book" },
    { href: "/teacher/groups", label: "Qrup", icon: "users" },
  ];

  /* ───── Telefon: alt menyu (5 bölmə) ───── */
  const mobile: (Link_ & { sheet?: Link_[] })[] =
    user.role === "STUDENT"
      ? [
          { href: "/student", label: t("home"), icon: "home", exact: true },
          { href: "/student/teacher", label: t("groups"), icon: "users", match: ["/student/teacher", "/student/groups"] },
          { href: "/student/my-tests", label: "Məşq", icon: "checklist", match: ["/student/my-tests", "/student/assignments", "/student/attempts", "/student/results", "/student/pinned", "/student/topics"], badge: tasks },
          { href: "#", label: "Kəşf", icon: "globe", sheet: sections[3].items },
          { href: me, label: t("profile"), icon: "user", exact: true },
        ]
      : user.role === "TEACHER"
        ? [
            { href: "/teacher", label: t("home"), icon: "home", exact: true },
            { href: "/teacher/groups", label: t("groups"), icon: "users" },
            { href: "#", label: "Məzmun", icon: "book", sheet: [...sections[2].items, ...CREATE.slice(1, 2)] },
            { href: "#", label: "İzləmə", icon: "chart", sheet: sections[3].items, badge: pending + reports },
            { href: me, label: t("profile"), icon: "user", exact: true },
          ]
        : [
            ...sections[0].items.slice(0, 4),
            { href: "#", label: "Daha çox", icon: "menu", sheet: sections[0].items.slice(4) },
          ];


  const langMenu = (
    <div className="relative" ref={langBox}>
      <button
        type="button"
        className={cx("bar-ib", langOpen && "on")}
        aria-label={`${t("language")}: ${LANGS.find((l) => l.code === lang)?.label}`}
        title={t("language")}
        aria-expanded={langOpen}
        onClick={() => setLangOpen((v) => !v)}
      >
        <Flag code={lang} />
      </button>
      {langOpen && (
        <div className="pop-menu right-0 top-11 w-52 p-1.5" role="menu">
          {LANGS.filter((l) => l.code !== lang).map((l) => (
            <button key={l.code} role="menuitem" onClick={() => { setLang(l.code); setLangOpen(false); }} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition hover:bg-surface-2">
              <Flag code={l.code} /> {l.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen">
      {/* ───── Vahid navbar: loqo, axtarış, dil, bildirişlər ───── */}
      <header className="topbar-g">
        <button type="button" className="bar-ib bar-side" onClick={toggleSide} aria-label={shut ? "Menyunu aç" : "Menyunu bağla"} title={shut ? "Menyunu aç" : "Menyunu bağla"} aria-expanded={!shut}>
          <Icon name="sidebar" size={22} />
        </button>
        <Link href={HOME[user.role]} className="flex shrink-0 items-center gap-2.5" aria-label={BRAND}>
          <LogoMark size={34} />
          <span className="hidden text-lg font-bold tracking-tight text-brand md:inline">{BRAND}</span>
        </Link>
        <div className="flex min-w-0 flex-1 justify-center"><Search t={t} /></div>
        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />
          {langMenu}
          {user.role !== "ADMIN" && (
            <button type="button" className="bar-ib" aria-label={`${t("notifications")}${unread.length ? ` (${unread.length})` : ""}`} title={t("notifications")} onClick={openNotes}>
              <Icon name="bell" size={22} />
              {unread.length > 0 && <span className="bar-count">{unread.length > 99 ? "99+" : unread.length}</span>}
            </button>
          )}
          <div className="relative" ref={meBox}>
            <button type="button" className={cx("bar-ib", meOpen && "on")} aria-label="Profil menyusu" aria-expanded={meOpen} onClick={() => setMeOpen((v) => !v)}>
              <Avatar src={user.photo} name={user.name} size={34} />
            </button>
            {meOpen && (
              <div className="pop-menu right-0 top-12 w-60 p-1.5" role="menu">
                <div className="flex items-center gap-2.5 px-3 py-2">
                  <Avatar src={user.photo} name={user.name} size={32} />
                  <span className="min-w-0 truncate text-sm font-semibold">{user.name}</span>
                </div>
                <div className="my-1 h-px bg-line" />
                <Link href={me} role="menuitem" className="side-it"><Icon name="user" size={17} /> Profilə bax</Link>
                {user.role !== "ADMIN" && (
                  <Link href={`${me}?tab=coins`} role="menuitem" className="side-it">
                    <span className="coin-ic" /> <span className="flex-1">Coin</span>
                    <b className="tabular-nums">{user.coinBalance.toLocaleString("az-AZ")}</b>
                  </Link>
                )}
                <button type="button" role="menuitem" className="side-it hover:!text-bad" onClick={logout}><Icon name="logout" size={17} /> Çıxış</button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ───── Yan panel (kompüter, açılıb-bağlanır) ───── */}
      <aside className={cx("side", shut && "shut")} aria-label="Əsas menyu" aria-hidden={shut || undefined}>
        {user.role === "TEACHER" && (
          <div className="relative mb-2" ref={createBox}>
            <button type="button" className="btn-primary w-full" aria-expanded={createOpen} onClick={() => setCreateOpen((v) => !v)}>
              <Icon name="plus" size={16} /> Yarat
            </button>
            {createOpen && (
              <div className="pop-menu left-0 right-0 top-12 p-1.5" role="menu">
                {CREATE.map((c) => (
                  <Link key={c.label} href={c.href} role="menuitem" className="side-it">
                    <Icon name={c.icon} size={17} /> {c.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pb-2">
          {sections.map((sec, si) => (
            <div key={si} className="flex flex-col gap-0.5">
              {sec.title && <p className="side-sec">{sec.title}</p>}
              {sec.items.map((l) => <SideLink key={l.href + l.label} l={l} active={isActive(l)} />)}
              {sec.groups?.map((g) => (
                <Link key={g.id} href={g.href} className={cx("side-it", pathname.startsWith(g.href) && "on")} title={g.name}>
                  <span className="side-dot" style={{ background: dotOf(g.id) }} />
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                </Link>
              ))}
              {sec.groupsMore && <SideLink l={sec.groupsMore} active={isActive(sec.groupsMore)} />}
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-0.5 border-t border-line pt-2">
          {user.role !== "ADMIN" && (
            <Link href={`${me}?tab=coins`} className={cx("side-it", pathname === me && search.includes("tab=coins") && "on")}>
              <span className="coin-ic" />
              <span className="tabular-nums">{user.coinBalance.toLocaleString("az-AZ")} coin</span>
            </Link>
          )}
        </div>
      </aside>

      <main className={cx("shell-main relative z-10 min-w-0 pb-24 lg:pb-0", shut && "wide")}>{children}</main>

      {/* ───── Telefon: alt menyu ───── */}
      <nav className="mob-nav lg:hidden" aria-label="Alt menyu">
        {mobile.map((m) => {
          const on = m.sheet ? m.sheet.some(isActive) : isActive(m);
          const body = (
            <>
              <span className="relative">
                <Icon name={m.icon} size={22} stroke={on ? 2.3 : 1.9} />
                {!!m.badge && <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-bad" />}
              </span>
              <span>{m.label}</span>
            </>
          );
          return m.sheet ? (
            <button key={m.label} type="button" className={cx("mob-it", on && "on")} onClick={() => setSheet({ title: m.label, items: m.sheet! })}>{body}</button>
          ) : (
            <Link key={m.label} href={m.href} className={cx("mob-it", on && "on")} aria-current={on ? "page" : undefined}>{body}</Link>
          );
        })}
      </nav>

      <Modal open={!!sheet} onClose={() => setSheet(null)} title={sheet?.title} size="sm">
        <div className="-mx-2 flex flex-col gap-0.5">
          {sheet?.items.map((l) => (
            <Link key={l.href + l.label} href={l.href} className={cx("side-it !py-3 !text-[15px]", isActive(l) && "on")}>
              <Icon name={l.icon} size={20} /> {l.label}
              {!!l.badge && <span className="side-badge ml-auto">{l.badge}</span>}
            </Link>
          ))}
        </div>
      </Modal>

      <Modal open={notesOpen} onClose={() => setNotesOpen(false)} title={t("notifications")} size="md">
        {notes.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">{t("noNotifications")}</p>
        ) : (
          <ul className="-mx-5 -my-5 divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id}>
                <Link href={n.href} onClick={() => setNotesOpen(false)} className={cx("flex gap-3 px-5 py-3 transition-colors hover:bg-surface-2", fresh.has(n.id) && "bg-tint/60")}>
                  <span className={cx("mt-1.5 h-2 w-2 shrink-0 rounded-full", fresh.has(n.id) ? "bg-bad" : "bg-line-strong")} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{n.text}</span>
                    <span className="mt-0.5 block text-xs text-muted">{timeAgo(n.at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}
