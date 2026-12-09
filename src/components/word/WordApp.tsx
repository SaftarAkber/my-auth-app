"use client";

/**
 * Microsoft Word-a bənzər tədris tətbiqi.
 * – Başlanğıc pəncərə (Home / New / Open, son sənədlər)
 * – Lent (ribbon): File, Home (tam), Insert, Draw, Design, Layout, References, Mailings, Review, View, Help
 * – Hər düymənin üzərinə gələndə Word-dəki kimi izah paneli çıxır (tips.ts)
 * Sənədlər brauzerdə (localStorage) saxlanılır; serverə heç nə göndərilmir.
 */

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type MouseEvent as RME } from "react";
import { WIcon } from "./icons";
import { TIPS } from "./tips";
import "./word.css";

/* ───────────── sabitlər ───────────── */

const FONTS = ["Calibri", "Calibri Light", "Arial", "Arial Black", "Cambria", "Comic Sans MS", "Courier New", "Georgia", "Impact", "Segoe UI", "Tahoma", "Times New Roman", "Trebuchet MS", "Verdana"];
const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
const THEME = ["#ffffff", "#000000", "#e7e6e6", "#44546a", "#4472c4", "#ed7d31", "#a5a5a5", "#ffc000", "#5b9bd5", "#70ad47"];
const STANDARD = ["#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"];
const HIGHLIGHTS = ["#ffff00", "#00ff00", "#00ffff", "#ff00ff", "#0000ff", "#ff0000", "#000080", "#008080", "#008000", "#800080", "#800000", "#808000", "#808080", "#c0c0c0", "#000000"];
const SYMBOLS = "©®™±≠≤≥÷×°∞µπΩΣ√∆←→↑↓↔✓✗★☆♥♦♣♠☺€£¥¢§¶•…–—«»ƏəĞğIıİiÖöŞşÜüÇç".split("");
const PAGE: Record<string, [number, number]> = { A4: [794, 1123], A5: [559, 794], Letter: [816, 1056] };
const MARGINS: Record<string, { t: number; s: number; label: string; desc: string }> = {
  normal: { t: 96, s: 96, label: "Normal", desc: "Yuxarı/aşağı/sol/sağ: 2,54 sm" },
  narrow: { t: 48, s: 48, label: "Narrow", desc: "Hər tərəf: 1,27 sm" },
  moderate: { t: 96, s: 72, label: "Moderate", desc: "Yuxarı/aşağı 2,54 sm · sol/sağ 1,91 sm" },
  wide: { t: 96, s: 192, label: "Wide", desc: "Yuxarı/aşağı 2,54 sm · sol/sağ 5,08 sm" },
};
const BLOCK_RE = /^(P|DIV|H1|H2|H3|LI|BLOCKQUOTE|PRE|TD|TH)$/;
const STORE = "tw-word-docs-v1";

type Setup = { size: string; orient: "portrait" | "landscape"; margin: string; cols: number; color: string; border: boolean; watermark: string };
const DEF_SETUP: Setup = { size: "A4", orient: "portrait", margin: "normal", cols: 1, color: "#ffffff", border: false, watermark: "" };
interface WDoc { id: string; name: string; html: string; updatedAt: number; setup?: Setup }

const TEMPLATES: { id: string; name: string; desc: string; html: string }[] = [
  { id: "blank", name: "Blank document", desc: "Boş sənəd", html: "<p><br></p>" },
  {
    id: "letter", name: "Məktub", desc: "Rəsmi məktub",
    html: `<p class="wd-nospace" style="text-align:right">Bakı şəhəri</p><p style="text-align:right">${new Date().toLocaleDateString("az-AZ")}</p><p>Hörmətli müəllim,</p><p>Bu məktubu sizə ... məqsədilə yazıram. Burada məktubun əsas mətni yazılır.</p><p>Hörmətlə,</p><p><b>Ad Soyad</b></p>`,
  },
  {
    id: "report", name: "Hesabat", desc: "Başlıqlı hesabat",
    html: `<p class="wd-title">Hesabatın adı</p><p class="wd-subtitle">Alt başlıq · Tarix</p><h1>Giriş</h1><p>Hesabatın qısa təsviri buraya yazılır.</p><h1>Əsas hissə</h1><h2>Birinci bölmə</h2><p>Mətn...</p><ul><li>Birinci fikir</li><li>İkinci fikir</li></ul><h1>Nəticə</h1><p>Yekun fikirlər.</p>`,
  },
  {
    id: "flyer", name: "Elan", desc: "Mərkəzlənmiş elan",
    html: `<p style="text-align:center"><span style="font-size:36pt;color:#c00000"><b>ELAN</b></span></p><p style="text-align:center"><span style="font-size:16pt">İnformatika olimpiadası</span></p><p style="text-align:center">Tarix: ____ · Yer: ____</p><p style="text-align:center"><i>Hamınız dəvətlisiniz!</i></p>`,
  },
  {
    id: "cv", name: "CV", desc: "Tərcümeyi-hal",
    html: `<p class="wd-title">Ad Soyad</p><p class="wd-subtitle">Telefon · E-poçt · Şəhər</p><h2>Təhsil</h2><p>Məktəb, sinif, illər</p><h2>Bacarıqlar</h2><ul><li>Microsoft Word</li><li>Microsoft Excel</li></ul><h2>Maraqlar</h2><p>...</p>`,
  },
];

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const loadDocs = (): WDoc[] => { try { return JSON.parse(localStorage.getItem(STORE) || "[]"); } catch { return []; } };
const saveDocs = (d: WDoc[]) => { try { localStorage.setItem(STORE, JSON.stringify(d)); } catch { /* yaddaş dolu */ } };
const fmtDate = (t: number) => new Date(t).toLocaleString("az-AZ", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f > 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
  return "#" + [r, g, b].map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
}

/* ───────────── əsas komponent ───────────── */

export default function WordApp({ onExit, exitLabel = "Geri" }: { onExit?: () => void; exitLabel?: string }) {
  const [docs, setDocs] = useState<WDoc[]>([]);
  const [cur, setCur] = useState<WDoc | null>(null);
  const [start, setStart] = useState<"home" | "new" | "open">("home");
  const [ready, setReady] = useState(false);
  useEffect(() => { setDocs(loadDocs()); setReady(true); }, []);

  const persist = useCallback((d: WDoc) => {
    setDocs((all) => { const next = [d, ...all.filter((x) => x.id !== d.id)]; saveDocs(next); return next; });
  }, []);
  const remove = (id: string) => setDocs((all) => { const next = all.filter((x) => x.id !== id); saveDocs(next); return next; });

  const create = (tplId: string) => {
    const t = TEMPLATES.find((x) => x.id === tplId) ?? TEMPLATES[0];
    const n = docs.filter((d) => /^Sənəd\d+$/.test(d.name)).length + 1;
    setCur({ id: uid(), name: tplId === "blank" ? `Sənəd${n}` : t.name, html: t.html, updatedAt: Date.now(), setup: { ...DEF_SETUP } });
  };

  if (!ready) return <div className="wd h-full bg-white" />;
  if (cur) return <Editor key={cur.id} doc={cur} onSave={persist} onClose={() => { setCur(null); setStart("home"); }} onNew={() => { setCur(null); setStart("new"); }} />;
  return <StartScreen docs={docs} tab={start} setTab={setStart} onCreate={create} onOpen={setCur} onRemove={remove} onExit={onExit} exitLabel={exitLabel} />;
}

/* ───────────── başlanğıc pəncərə ───────────── */

function StartScreen({ docs, tab, setTab, onCreate, onOpen, onRemove, onExit, exitLabel }: {
  docs: WDoc[]; tab: "home" | "new" | "open"; setTab: (t: "home" | "new" | "open") => void;
  onCreate: (id: string) => void; onOpen: (d: WDoc) => void; onRemove: (id: string) => void; onExit?: () => void; exitLabel: string;
}) {
  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const tip = useTip();
  return (
    <div className="wd flex h-full min-h-0 bg-white">
      <aside className="wd-start-side flex w-[64px] shrink-0 flex-col bg-[#2b579a] py-2 sm:w-[200px]">
        <div className="mb-3 hidden items-center gap-2 px-[18px] pb-2 pt-1 text-[15px] font-semibold text-white sm:flex"><WordLogo /> Word</div>
        {onExit && <button onClick={onExit} {...tip.bind("back", ["Geri — Mövzuya qayıt", "Word tətbiqindən çıxıb mövzu səhifəsinə qayıdır."])}><WIcon name="back" /> <span className="hidden sm:inline">{exitLabel}</span></button>}
        <button className={tab === "home" ? "on" : ""} onClick={() => setTab("home")} {...tip.bind("s-home", ["Home — Əsas", "Başlanğıc səhifə: yeni sənəd yaratmaq və son sənədləri açmaq."])}><WIcon name="home" /> <span className="hidden sm:inline">Home</span></button>
        <button className={tab === "new" ? "on" : ""} onClick={() => setTab("new")} {...tip.bind("s-new", ["New — Yeni", "Boş sənəd və ya hazır şablonla (məktub, hesabat, CV) yeni sənəd yaradır."])}><WIcon name="newdoc" /> <span className="hidden sm:inline">New</span></button>
        <button className={tab === "open" ? "on" : ""} onClick={() => setTab("open")} {...tip.bind("s-open", ["Open — Aç", "Əvvəl yadda saxladığınız sənədlərin siyahısı."])}><WIcon name="open" /> <span className="hidden sm:inline">Open</span></button>
        <div className="mt-auto px-[18px] pb-2 text-[11px] leading-snug text-white/70 max-sm:hidden">Sənədlər bu brauzerdə saxlanılır.</div>
      </aside>
      <main className="wd-scroll min-w-0 flex-1 overflow-auto px-5 py-6 sm:px-10">
        <h1 className="mb-5 text-[26px] font-light text-[#262626]">{tab === "home" ? greet : tab === "new" ? "New" : "Open"}</h1>
        {tab !== "open" && (
          <>
            {tab === "home" && <p className="mb-2 text-[13px] font-semibold">New</p>}
            <div className="mb-8 flex flex-wrap gap-4">
              {TEMPLATES.slice(0, tab === "home" ? 3 : undefined).map((t) => (
                <button key={t.id} className="group w-[138px] text-left" onClick={() => onCreate(t.id)} {...tip.bind("tpl-" + t.id, [t.name, t.id === "blank" ? "Boş, təmiz səhifə ilə yeni sənəd açır." : `"${t.desc}" şablonu ilə yeni sənəd açır. Mətnləri öz məlumatınızla əvəz edin.`])}>
                  <div className="wd-tile relative h-[178px] overflow-hidden p-3">
                    {t.id === "blank" ? null : <div className="pointer-events-none origin-top-left scale-[.42] [width:238%]" dangerouslySetInnerHTML={{ __html: `<div class="wd-doc">${t.html}</div>` }} />}
                  </div>
                  <p className="mt-1.5 text-[12px] group-hover:text-[#2b579a]">{t.name}</p>
                </button>
              ))}
              {tab === "home" && (
                <button className="flex w-[100px] items-center gap-1 self-center text-[12px] text-[#2b579a] hover:underline" onClick={() => setTab("new")}>More templates →</button>
              )}
            </div>
          </>
        )}
        {tab !== "new" && (
          <>
            <p className="mb-2 border-b border-[#e1e1e1] pb-1 text-[13px] font-semibold">Recent</p>
            {docs.length === 0 ? (
              <p className="py-6 text-[12.5px] text-[#666]">Hələ yadda saxlanmış sənəd yoxdur. Yeni sənəd yaradın və Save (Ctrl+S) basın.</p>
            ) : (
              <ul>
                {docs.map((d) => (
                  <li key={d.id} className="group flex items-center gap-3 border-b border-[#f0f0f0] px-2 py-2 hover:bg-[#f3f6fb]">
                    <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => onOpen(d)}>
                      <WIcon name="doc" size={26} />
                      <span className="min-w-0 flex-1 truncate text-[13px]">{d.name}</span>
                      <span className="shrink-0 text-[11.5px] text-[#666]">{fmtDate(d.updatedAt)}</span>
                    </button>
                    <button className="wd-rbtn opacity-60 group-hover:opacity-100" onClick={() => onRemove(d.id)} {...tip.bind("del-" + d.id, ["Sil", "Sənədi bu brauzerdən silir."])}><WIcon name="trash" size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
      {tip.node}
    </div>
  );
}

function WordLogo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="2" width="16" height="20" rx="2" fill="#41a5ee" />
      <rect x="6" y="8" width="16" height="6" fill="#2b7cd3" />
      <rect x="6" y="14" width="16" height="8" rx="0" fill="#185abd" />
      <rect x="1.5" y="6" width="12" height="12" rx="1.5" fill="#103f91" />
      <text x="3.4" y="15.6" fontSize="9" fontWeight="700" fill="#fff" fontFamily="Segoe UI,Arial">W</text>
    </svg>
  );
}

/* ───────────── izah paneli (tooltip) ───────────── */

function useTip() {
  const [tip, setTip] = useState<{ t: [string, string]; x: number; y: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bind = useCallback((key: string, custom?: [string, string]) => ({
    onMouseEnter: (e: RME<HTMLElement>) => {
      const t = custom ?? TIPS[key]; if (!t) return;
      const r = e.currentTarget.getBoundingClientRect();
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setTip({ t, x: Math.min(r.left, window.innerWidth - 310), y: r.bottom + 6 }), 380);
    },
    onMouseLeave: () => { if (timer.current) clearTimeout(timer.current); setTip(null); },
    onMouseDownCapture: () => { if (timer.current) clearTimeout(timer.current); setTip(null); },
  }), []);
  const node = tip ? (
    <div className="wd-tip" style={{ left: Math.max(4, tip.x), top: tip.y > window.innerHeight - 90 ? tip.y - 110 : tip.y }} role="tooltip">
      <b>{tip.t[0]}</b><span>{tip.t[1]}</span>
    </div>
  ) : null;
  return { bind, node };
}

/* ───────────── lent düymələri (modul səviyyəsində, kontekstlə) ───────────── */

type TipBind = (key: string, custom?: [string, string]) => Record<string, unknown>;
const RibCtx = createContext<{ tip: TipBind; openMenu: (id: string) => (e: RME<HTMLElement>) => void }>({ tip: () => ({}), openMenu: () => () => {} });
const md = (e: RME) => e.preventDefault(); // seçimi itirmə

function Btn({ k, icon, label, on, onClick, big, menuId, disabled }: { k: string; icon?: string; label?: ReactNode; on?: boolean; onClick?: () => void; big?: boolean; menuId?: string; disabled?: boolean }) {
  const { tip, openMenu } = useContext(RibCtx);
  const body = (<>{icon && <WIcon name={icon} size={big ? 32 : 18} />}{label && <span className={big ? "text-[11.5px]" : "text-[12px]"}>{label}</span>}</>);
  if (menuId && onClick) {
    return (
      <span className="wd-split" {...tip(k)}>
        <button className={"wd-rbtn" + (on ? " on" : "") + (big ? " big" : "")} onMouseDown={md} onClick={onClick} aria-label={TIPS[k]?.[0] ?? k} disabled={disabled}>{body}</button>
        <button className="wd-rbtn" onMouseDown={openMenu(menuId)} aria-label="Seçimlər"><WIcon name="caret" size={10} /></button>
      </span>
    );
  }
  return (
    <button className={"wd-rbtn" + (on ? " on" : "") + (big ? " big" : "")} onMouseDown={menuId ? openMenu(menuId) : md} onClick={menuId ? undefined : onClick} aria-label={TIPS[k]?.[0] ?? k} disabled={disabled} {...tip(k)}>
      {body}{menuId && <WIcon name="caret" size={10} />}
    </button>
  );
}

function Group({ label, children, launch }: { label: string; children: ReactNode; launch?: () => void }) {
  const { tip } = useContext(RibCtx);
  return (
    <div className="wd-group">
      <div className="wd-group-body">{children}</div>
      <div className="wd-group-label">{label}{launch && <button className="wd-launch" onMouseDown={md} onClick={launch} aria-label={label + " pəncərəsi"} {...tip("launch-" + label, [label + " pəncərəsi", `${label} qrupunun bütün ayarlarını ayrıca pəncərədə açır.`])}><svg width="9" height="9" viewBox="0 0 9 9"><path d="M1 1h4M1 1v4M3 6l5 0 0-5M4 5l4 3" fill="none" stroke="currentColor" /></svg></button>}</div>
    </div>
  );
}

/* ───────────── redaktor ───────────── */

interface Fmt { bold: boolean; italic: boolean; underline: boolean; strike: boolean; sub: boolean; sup: boolean; align: string; ul: boolean; ol: boolean; font: string; size: string; block: string }
const EMPTY_FMT: Fmt = { bold: false, italic: false, underline: false, strike: false, sub: false, sup: false, align: "left", ul: false, ol: false, font: "Calibri", size: "11", block: "normal" };
type Menu = { id: string; x: number; y: number } | null;
type Dialog = null | "replace" | "sort" | "wordcount" | "link" | "zoom" | "rename" | "fontdlg" | "paradlg";

function Editor({ doc, onSave, onClose, onNew }: { doc: WDoc; onSave: (d: WDoc) => void; onClose: () => void; onNew: () => void }) {
  const ed = useRef<HTMLDivElement>(null);
  const saved = useRef<Range | null>(null);
  const [name, setName] = useState(doc.name);
  const [setup, setSetup] = useState<Setup>(doc.setup ?? DEF_SETUP);
  const [tab, setTab] = useState("home");
  const [backstage, setBackstage] = useState(false);
  const [fmt, setFmt] = useState<Fmt>(EMPTY_FMT);
  const [menu, setMenu] = useState<Menu>(null);
  const [dlg, setDlgRaw] = useState<Dialog>(null);
  const [dv, setDv] = useState({ a: "", b: "", desc: false, num: false, z: 100 });
  const [marks, setMarks] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [ruler, setRuler] = useState(true);
  const [nav, setNav] = useState(false);
  const [view, setView] = useState<"print" | "web" | "read">("print");
  const [focusMode, setFocusMode] = useState(false);
  const [autosave, setAutosave] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [counts, setCounts] = useState({ words: 0, chars: 0, charsNs: 0, paras: 0, pages: 1 });
  const [fontColor, setFontColor] = useState("#ff0000");
  const [hiColor, setHiColor] = useState("#ffff00");
  const [painter, setPainter] = useState<null | { sticky: boolean; css: Partial<CSSStyleDeclaration> }>(null);
  const [findQ, setFindQ] = useState("");
  const [findHits, setFindHits] = useState<{ range: Range; snip: string }[]>([]);
  const [spell, setSpell] = useState(false);
  const [toast, setToast] = useState("");
  const [listening, setListening] = useState(false);
  const tip = useTip();
  const hist = useRef<{ u: string[]; r: string[]; last: string }>({ u: [], r: [], last: "" });
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const recog = useRef<{ stop: () => void } | null>(null);

  const [pw, ph] = useMemo(() => { const [w, h] = PAGE[setup.size] ?? PAGE.A4; return setup.orient === "portrait" ? [w, h] : [h, w]; }, [setup.size, setup.orient]);
  const mg = MARGINS[setup.margin] ?? MARGINS.normal;

  const setDlg = (d: Dialog) => {
    if (d) setDv({ a: d === "rename" ? name : d === "link" ? "https://" : findQ, b: "", desc: false, num: false, z: zoom });
    setDlgRaw(d);
  };
  const say = useCallback((m: string) => { setToast(m); setTimeout(() => setToast((t) => (t === m ? "" : t)), 2600); }, []);

  /* ilkin məzmun */
  useLayoutEffect(() => {
    const el = ed.current!; el.innerHTML = doc.html || "<p><br></p>"; hist.current.last = el.innerHTML;
    document.execCommand("defaultParagraphSeparator", false, "p");
    const r = document.createRange(); r.selectNodeContents(el.firstElementChild ?? el); r.collapse(true); saved.current = r;
    el.focus(); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r);
    updateCounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ───── seçim ───── */
  const inEd = (n: Node | null) => !!n && !!ed.current && ed.current.contains(n);
  const saveSel = useCallback(() => { const s = getSelection(); if (s && s.rangeCount && inEd(s.anchorNode)) saved.current = s.getRangeAt(0).cloneRange(); }, []);
  const restore = useCallback(() => {
    const el = ed.current; if (!el) return;
    if (document.activeElement !== el) el.focus({ preventScroll: true });
    const r = saved.current; const s = getSelection();
    if (r && s && inEd(r.startContainer)) { s.removeAllRanges(); s.addRange(r); }
  }, []);
  const range = (): Range | null => { const s = getSelection(); return s && s.rangeCount && inEd(s.anchorNode) ? s.getRangeAt(0) : null; };

  const readFmt = useCallback(() => {
    const r = range(); if (!r) return;
    let el: Node | null = r.startContainer; if (el.nodeType === 3) el = el.parentNode; const e = el as HTMLElement;
    const cs = getComputedStyle(e);
    const fam = cs.fontFamily.split(",")[0].replace(/["']/g, "").trim();
    let blk = e.closest("h1,h2,h3,p,li,div") as HTMLElement | null; if (blk === ed.current) blk = null;
    const block = !blk ? "normal" : blk.tagName === "H1" ? "h1" : blk.tagName === "H2" ? "h2" : blk.classList.contains("wd-title") ? "title" : blk.classList.contains("wd-subtitle") ? "subtitle" : blk.classList.contains("wd-quote") ? "quote" : blk.classList.contains("wd-nospace") ? "nospace" : "normal";
    const al = blk ? getComputedStyle(blk).textAlign : "left";
    const q = (c: string) => { try { return document.queryCommandState(c); } catch { return false; } };
    setFmt({
      bold: q("bold"), italic: q("italic"), underline: q("underline"), strike: q("strikeThrough"), sub: q("subscript"), sup: q("superscript"),
      align: al === "center" ? "center" : al === "right" || al === "end" ? "right" : al === "justify" ? "justify" : "left",
      ul: q("insertUnorderedList"), ol: q("insertOrderedList"),
      font: fam === "Carlito" ? "Calibri" : fam, size: String(Math.round(parseFloat(cs.fontSize) * 0.75 * 2) / 2), block,
    });
  }, []);

  useEffect(() => {
    const h = () => { const s = getSelection(); if (s && inEd(s.anchorNode)) { saveSel(); readFmt(); } };
    document.addEventListener("selectionchange", h);
    return () => document.removeEventListener("selectionchange", h);
  }, [saveSel, readFmt]);

  /* ───── tarixçə, saxlama, saylar ───── */
  const updateCounts = useCallback(() => {
    const el = ed.current; if (!el) return;
    const txt = el.innerText.replace(/​/g, "");
    const words = (txt.match(/\S+/g) || []).length;
    const paras = Array.from(el.querySelectorAll("p,h1,h2,h3,li")).filter((p) => (p.textContent || "").trim()).length;
    const pageEl = el.parentElement;
    const pages = Math.max(1, Math.ceil((pageEl?.scrollHeight || ph) / ph) + el.querySelectorAll(".wd-pb").length);
    setCounts({ words, chars: txt.replace(/\n/g, "").length, charsNs: txt.replace(/\s/g, "").length, paras, pages });
  }, [ph]);

  const doSave = useCallback((silent = false) => {
    const el = ed.current; if (!el) return;
    onSave({ id: doc.id, name, html: el.innerHTML, updatedAt: Date.now(), setup });
    setDirty(false); if (!silent) say("Sənəd yadda saxlanıldı");
  }, [doc.id, name, setup, onSave, say]);

  const checkpoint = useCallback(() => {
    const el = ed.current; if (!el) return; const h = el.innerHTML; const H = hist.current;
    if (h !== H.last) { H.u.push(H.last); if (H.u.length > 200) H.u.shift(); H.r = []; H.last = h; }
  }, []);
  const changed = useCallback(() => {
    checkpoint(); updateCounts(); readFmt(); setDirty(true);
    if (autosave) { if (saveTimer.current) clearTimeout(saveTimer.current); saveTimer.current = setTimeout(() => doSave(true), 1200); }
  }, [checkpoint, updateCounts, readFmt, autosave, doSave]);
  const onInput = () => {
    updateCounts(); setDirty(true);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => changed(), 600);
  };
  const flush = () => { if (typingTimer.current) { clearTimeout(typingTimer.current); typingTimer.current = null; checkpoint(); } };
  const setHtml = (h: string) => { const el = ed.current!; el.innerHTML = h; el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); updateCounts(); setDirty(true); };
  const undo = () => { flush(); const H = hist.current; const p = H.u.pop(); if (p === undefined) return; H.r.push(H.last); H.last = p; setHtml(p); };
  const redo = () => { const H = hist.current; const n = H.r.pop(); if (n === undefined) return; H.u.push(H.last); H.last = n; setHtml(n); };

  useEffect(() => { if (dirty && autosave) { if (saveTimer.current) clearTimeout(saveTimer.current); saveTimer.current = setTimeout(() => doSave(true), 1200); } }, [name, setup]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { updateCounts(); }, [setup, updateCounts]);
  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  /* ───── köməkçi DOM funksiyaları ───── */
  const exec = (cmd: string, val?: string) => {
    flush(); restore();
    document.execCommand("styleWithCSS", false, cmd === "hiliteColor" || cmd === "foreColor" || cmd === "fontName" ? "true" : "false");
    document.execCommand(cmd, false, val);
    saveSel(); changed();
  };

  /** Seçimdəki mətn düyünlərini (kənarlarını bölərək) qaytarır */
  const textNodes = (r: Range): Text[] => {
    if (r.collapsed) return [];
    const sc = r.startContainer, ec = r.endContainer;
    if (ec.nodeType === 3 && r.endOffset < (ec as Text).length) (ec as Text).splitText(r.endOffset);
    if (sc.nodeType === 3 && r.startOffset > 0) { const t = (sc as Text).splitText(r.startOffset); if (sc === ec) r.setEnd(t, t.length); r.setStart(t, 0); }
    const root = r.commonAncestorContainer;
    if (root.nodeType === 3) return [root as Text];
    const out: Text[] = []; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode as Text; if (n.length && r.intersectsNode(n)) out.push(n); }
    return out;
  };
  const reselect = (first: Node, last: Node) => {
    const r = document.createRange(); r.setStartBefore(first); r.setEndAfter(last);
    const s = getSelection()!; s.removeAllRanges(); s.addRange(r); saved.current = r.cloneRange();
  };
  /** Seçilmiş hər mətn parçasını span-a bükür */
  const wrapEach = (style: (span: HTMLSpanElement, t: Text) => void) => {
    flush(); restore(); const r = range(); if (!r || r.collapsed) { say("Əvvəlcə mətni seçin"); return; }
    const spans: HTMLSpanElement[] = [];
    for (const t of textNodes(r)) { const sp = document.createElement("span"); t.parentNode!.insertBefore(sp, t); sp.appendChild(t); style(sp, t); spans.push(sp); }
    if (spans.length) reselect(spans[0], spans[spans.length - 1]);
    changed();
  };
  /** Seçimə düşən abzaslar */
  const blocks = (): HTMLElement[] => {
    restore(); const r = range(); const el = ed.current!; if (!r) return [];
    const set = new Set<HTMLElement>();
    const up = (n: Node | null) => {
      let x: Node | null = n; while (x && x !== el) { if (x.nodeType === 1 && BLOCK_RE.test((x as HTMLElement).tagName) && (x as HTMLElement).parentElement?.closest("td,th") !== x) { set.add(x as HTMLElement); return; } x = x.parentNode; }
      if (n && n !== el) { // abzassız mətn → p-yə bük
        let top: Node = n; while (top.parentNode && top.parentNode !== el) top = top.parentNode;
        if (top.nodeType === 3 || !BLOCK_RE.test((top as HTMLElement).tagName)) { const p = document.createElement("p"); el.insertBefore(p, top); p.appendChild(top); set.add(p); }
      }
    };
    up(r.startContainer);
    const root = r.commonAncestorContainer; const w = document.createTreeWalker(root.nodeType === 3 ? root.parentNode! : root, NodeFilter.SHOW_ELEMENT);
    while (w.nextNode()) { const n = w.currentNode as HTMLElement; if (BLOCK_RE.test(n.tagName) && r.intersectsNode(n) && !n.querySelector("p,h1,h2,h3,li,div")) set.add(n); }
    up(r.endContainer);
    return Array.from(set);
  };
  const forBlocks = (f: (b: HTMLElement) => void) => { flush(); const bs = blocks(); if (!bs.length) { say("Kursoru abzasın içinə qoyun"); return; } bs.forEach(f); changed(); };

  /* ───── Font əmrləri ───── */
  const setFont = (f: string) => exec("fontName", f);
  const setSize = (pt: number) => { if (!(pt > 0 && pt <= 1638)) return; wrapEach((s) => { s.style.fontSize = pt + "pt"; }); };
  const stepSize = (dir: 1 | -1) => wrapEach((s, t) => {
    const curPt = parseFloat(getComputedStyle(t.parentElement!.parentElement!).fontSize) * 0.75;
    const next = dir > 0 ? SIZES.find((z) => z > curPt + 0.01) ?? curPt + 10 : [...SIZES].reverse().find((z) => z < curPt - 0.01) ?? Math.max(1, curPt - 1);
    s.style.fontSize = next + "pt";
  });
  const changeCase = (mode: string) => {
    flush(); restore(); const r = range(); if (!r || r.collapsed) { say("Əvvəlcə mətni seçin"); return; }
    const nodes = textNodes(r); let sentenceStart = true;
    for (const t of nodes) {
      const s = t.data;
      t.data = mode === "upper" ? s.toLocaleUpperCase("az") : mode === "lower" ? s.toLocaleLowerCase("az")
        : mode === "toggle" ? Array.from(s).map((c) => (c === c.toLocaleUpperCase("az") ? c.toLocaleLowerCase("az") : c.toLocaleUpperCase("az"))).join("")
        : mode === "title" ? s.toLocaleLowerCase("az").replace(/(^|[\s(«"'-])(\S)/g, (_m, a, b) => a + b.toLocaleUpperCase("az"))
        : Array.from(s.toLocaleLowerCase("az")).map((c) => { if (sentenceStart && /\p{L}/u.test(c)) { sentenceStart = false; return c.toLocaleUpperCase("az"); } if (/[.!?]/.test(c)) sentenceStart = true; return c; }).join("");
    }
    if (nodes.length) reselect(nodes[0], nodes[nodes.length - 1]);
    changed();
  };
  const clearFormat = () => {
    flush(); restore(); document.execCommand("removeFormat");
    const r = range(); if (r) for (const t of textNodes(r)) { let p = t.parentElement; while (p && p !== ed.current && p.tagName === "SPAN") { const parent = p.parentNode!; while (p.firstChild) parent.insertBefore(p.firstChild, p); const nx = parent as HTMLElement; parent.removeChild(p); p = nx.tagName === "SPAN" ? nx : null; } }
    forBlocks((b) => { b.removeAttribute("style"); b.className = ""; if (/^H[1-3]$/.test(b.tagName)) { const p = document.createElement("p"); p.innerHTML = b.innerHTML; b.replaceWith(p); } });
  };
  const effect = (k: string) => wrapEach((s) => {
    s.style.textShadow = k === "shadow" ? "2px 2px 3px rgba(0,0,0,.45)" : k === "glow" ? "0 0 6px #5b9bd5, 0 0 10px #5b9bd5" : k === "outline" ? "" : "";
    if (k === "outline") { s.style.color = "#fff"; (s.style as unknown as Record<string, string>).webkitTextStroke = "1px #2f5496"; }
    if (k === "blue") { s.style.color = "#4472c4"; s.style.textShadow = "1px 1px 2px rgba(0,0,0,.3)"; }
    if (k === "none") { s.style.textShadow = "none"; (s.style as unknown as Record<string, string>).webkitTextStroke = "0"; }
  });

  /* ───── Format Painter ───── */
  const pickPainter = (sticky: boolean) => {
    if (painter) { setPainter(null); return; }
    restore(); const r = range(); if (!r) return;
    let n: Node | null = r.startContainer; if (n.nodeType === 3) n = n.parentNode; const cs = getComputedStyle(n as HTMLElement);
    let bg = "transparent"; for (let x = n as HTMLElement | null; x && x !== ed.current; x = x.parentElement) { if (x.style.backgroundColor) { bg = x.style.backgroundColor; break; } }
    setPainter({ sticky, css: { fontWeight: cs.fontWeight, fontStyle: cs.fontStyle, textDecoration: cs.textDecorationLine === "none" ? "none" : cs.textDecorationLine, color: cs.color, fontFamily: cs.fontFamily, fontSize: cs.fontSize, backgroundColor: bg } });
    say(sticky ? "Format köçürücü: bir neçə yerə tətbiq edin, dayandırmaq üçün Esc" : "İndi formatı tətbiq etmək istədiyiniz mətni seçin");
  };
  const applyPainter = () => {
    if (!painter) return; const r = range(); if (!r || r.collapsed) return;
    const css = painter.css;
    wrapEach((s) => { Object.assign(s.style, css); });
    if (!painter.sticky) setPainter(null);
  };

  /* ───── Paragraph ───── */
  const setLine = (v: string) => forBlocks((b) => { b.style.lineHeight = v; });
  const spaceAround = (k: "before" | "after", add: boolean) => forBlocks((b) => { if (k === "before") b.style.marginTop = add ? "12pt" : "0"; else b.style.marginBottom = add ? "12pt" : "0"; });
  const setShade = (c: string) => forBlocks((b) => { b.style.backgroundColor = c === "none" ? "" : c; });
  const setBorder = (k: string) => forBlocks((b) => {
    const L = "1px solid #000";
    if (k === "none") { b.style.border = ""; b.style.padding = ""; return; }
    if (k === "all" || k === "outside") { b.style.border = L; b.style.padding = "1px 4px"; return; }
    const side = k === "bottom" ? "borderBottom" : k === "top" ? "borderTop" : k === "left" ? "borderLeft" : "borderRight";
    (b.style as unknown as Record<string, string>)[side] = L; b.style.padding = "1px 4px";
  });
  const setStyle = (k: string) => {
    flush(); restore();
    if (k === "strong" || k === "emph" || k === "subtle" || k === "intense") {
      wrapEach((s) => { if (k === "strong") s.style.fontWeight = "700"; else { s.style.fontStyle = "italic"; if (k === "subtle") s.style.color = "#404040"; if (k === "intense") s.style.color = "#4472c4"; } });
      return;
    }
    const tag = k === "h1" ? "H1" : k === "h2" ? "H2" : k === "h3" ? "H3" : "P";
    document.execCommand("formatBlock", false, tag);
    const bs = blocks();
    bs.forEach((b) => { b.classList.remove("wd-title", "wd-subtitle", "wd-quote", "wd-nospace"); if (k === "title") b.classList.add("wd-title"); if (k === "subtitle") b.classList.add("wd-subtitle"); if (k === "quote") b.classList.add("wd-quote"); if (k === "nospace") b.classList.add("wd-nospace"); });
    saveSel(); changed();
  };
  const doSort = (desc: boolean, numeric: boolean) => {
    flush(); let bs = blocks().filter((b) => b.tagName !== "TD" && b.tagName !== "TH");
    if (bs.length < 2) { bs = Array.from(ed.current!.children).filter((c) => /^(P|H1|H2|H3)$/.test(c.tagName)) as HTMLElement[]; }
    const parentGroups = new Map<Node, HTMLElement[]>(); bs.forEach((b) => { const p = b.parentNode!; parentGroups.set(p, [...(parentGroups.get(p) ?? []), b]); });
    parentGroups.forEach((items) => {
      const anchor = document.createComment("s"); items[0].before(anchor);
      const key = (b: HTMLElement) => (b.textContent || "").trim();
      items.sort((a, b) => { const r = numeric ? (parseFloat(key(a)) || 0) - (parseFloat(key(b)) || 0) : key(a).localeCompare(key(b), "az"); return desc ? -r : r; });
      items.forEach((b) => anchor.parentNode!.insertBefore(b, anchor)); anchor.remove();
    });
    setDlg(null); changed();
  };

  /* ───── Clipboard ───── */
  const doPaste = async (textOnly: boolean) => {
    restore();
    try {
      if (!textOnly && "read" in navigator.clipboard) {
        const items = await navigator.clipboard.read();
        for (const it of items) if (it.types.includes("text/html")) { const html = await (await it.getType("text/html")).text(); restore(); document.execCommand("insertHTML", false, html.replace(/<(script|style|meta|link)[\s\S]*?>[\s\S]*?(<\/\1>)?/gi, "")); changed(); return; }
      }
      const t = await navigator.clipboard.readText(); restore(); document.execCommand("insertText", false, t); changed();
    } catch { say("Brauzer icazə vermədi: Ctrl+V ilə yapışdırın"); }
  };
  const doCutCopy = (cmd: "cut" | "copy") => { restore(); const ok = document.execCommand(cmd); if (!ok) say(`Ctrl+${cmd === "cut" ? "X" : "C"} istifadə edin`); else if (cmd === "cut") changed(); };

  /* ───── Find / Replace ───── */
  const findAll = useCallback((q: string) => {
    const el = ed.current; const hl = (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
    if (!el || !q) { setFindHits([]); hl?.delete("wd-find"); return; }
    const out: { range: Range; snip: string }[] = []; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const ql = q.toLocaleLowerCase("az");
    while (w.nextNode()) {
      const t = w.currentNode as Text; const s = t.data.toLocaleLowerCase("az"); let i = s.indexOf(ql);
      while (i >= 0) { const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + q.length); out.push({ range: r, snip: t.data.slice(Math.max(0, i - 25), i + q.length + 30) }); i = s.indexOf(ql, i + q.length); }
    }
    setFindHits(out);
    const H = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (hl && H) hl.set("wd-find", new H(...out.map((o) => o.range)));
  }, []);
  useEffect(() => { if (nav) findAll(findQ); else (globalThis as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights?.delete("wd-find"); }, [findQ, nav, findAll]);
  const goHit = (r: Range) => { ed.current!.focus(); const s = getSelection()!; s.removeAllRanges(); s.addRange(r); (r.startContainer.parentElement)?.scrollIntoView({ block: "center", behavior: "smooth" }); };
  const replaceAll = (a: string, b: string) => {
    if (!a) return 0; flush(); let n = 0; const w = document.createTreeWalker(ed.current!, NodeFilter.SHOW_TEXT); const re = new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    const list: Text[] = []; while (w.nextNode()) list.push(w.currentNode as Text);
    list.forEach((t) => { const m = t.data.match(re); if (m) { n += m.length; t.data = t.data.replace(re, b); } });
    changed(); return n;
  };
  const replaceNext = (a: string, b: string) => {
    restore(); const r = range(); if (r && !r.collapsed && r.toString().toLocaleLowerCase("az") === a.toLocaleLowerCase("az")) { document.execCommand("insertText", false, b); changed(); }
    findNext(a);
  };
  const findNext = (a: string) => {
    const el = ed.current!; if (!a) return; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const r0 = range(); const al = a.toLocaleLowerCase("az");
    const hits: Range[] = []; while (w.nextNode()) { const t = w.currentNode as Text; const s = t.data.toLocaleLowerCase("az"); let i = s.indexOf(al); while (i >= 0) { const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + a.length); hits.push(r); i = s.indexOf(al, i + a.length); } }
    if (!hits.length) { say(`"${a}" tapılmadı`); return; }
    const next = hits.find((h) => !r0 || h.compareBoundaryPoints(Range.START_TO_END, r0) > 0 && !(h.startContainer === r0.startContainer && h.startOffset === r0.startOffset)) ?? hits[0];
    goHit(next);
  };

  /* ───── Insert ───── */
  const insertHTML = (h: string) => { flush(); restore(); document.execCommand("insertHTML", false, h); saveSel(); changed(); };
  const insertTable = (rows: number, cols: number) => {
    const row = "<tr>" + "<td><br></td>".repeat(cols) + "</tr>"; insertHTML(`<table><tbody>${row.repeat(rows)}</tbody></table><p><br></p>`); setMenu(null);
  };
  const onPicture = (f: File | undefined) => {
    if (!f) return; if (f.size > 4 * 1024 * 1024) { say("Şəkil 4 MB-dan böyük olmamalıdır"); return; }
    const rd = new FileReader(); rd.onload = () => insertHTML(`<img src="${rd.result}" alt="">`); rd.readAsDataURL(f);
  };
  const insertShape = (k: string) => {
    const svg = k === "rect" ? `<rect x="2" y="2" width="116" height="66" fill="#4472c4" stroke="#2f528f" stroke-width="2"/>` : k === "circle" ? `<ellipse cx="60" cy="35" rx="56" ry="32" fill="#4472c4" stroke="#2f528f" stroke-width="2"/>` : k === "arrow" ? `<path d="M2 25h80V8l36 27-36 27V45H2z" fill="#4472c4" stroke="#2f528f" stroke-width="2"/>` : `<path d="M60 3l14 22 26 3-19 18 5 26-26-13-26 13 5-26L20 28l26-3z" fill="#ffc000" stroke="#bf9000" stroke-width="2"/>`;
    insertHTML(`<img alt="" src="data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="74">${svg}</svg>`)}">`); setMenu(null);
  };
  const dictate = () => {
    if (listening) { recog.current?.stop(); return; }
    const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!C) { say("Bu brauzer diktəni dəstəkləmir (Chrome və Edge-də işləyir)"); return; }
    const r = new C(); r.lang = "az-AZ"; r.interimResults = false; r.continuous = true;
    r.onresult = (e) => { const res = e.results[e.results.length - 1]; if (res.isFinal) { restore(); document.execCommand("insertText", false, res[0].transcript + " "); changed(); } };
    r.onend = () => setListening(false); r.onerror = () => { setListening(false); say("Mikrofona icazə verilmədi"); };
    recog.current = r; r.start(); setListening(true); say("Danışın… dayandırmaq üçün yenidən basın");
  };

  /* ───── Fayl ───── */
  const download = () => {
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${name}</title></head><body>${ed.current!.innerHTML}</body></html>`;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿", html], { type: "application/msword" })); a.download = `${name || "Sənəd"}.doc`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const close = () => { if (dirty) doSave(true); onClose(); };

  /* ───── klaviatura ───── */
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase(); const c = e.ctrlKey || e.metaKey;
    if (e.key === "Escape") { setPainter(null); if (view === "read") setView("print"); setFocusMode(false); setMenu(null); }
    if (e.key === "Tab") { e.preventDefault(); if (fmt.ul || fmt.ol) exec(e.shiftKey ? "outdent" : "indent"); else insertHTML("&nbsp;&nbsp;&nbsp;&nbsp;"); return; }
    if (!c) return;
    const map: Record<string, () => void> = {
      z: undo, y: redo, s: () => doSave(), f: () => setNav(true), h: () => setDlg("replace"), e: () => exec("justifyCenter"), l: () => exec("justifyLeft"), r: () => exec("justifyRight"), j: () => exec("justifyFull"),
      k: () => { saveSel(); setDlg("link"); }, enter: () => insertHTML('<div class="wd-pb" contenteditable="false"></div><p><br></p>'), "]": () => stepSize(1), "[": () => stepSize(-1),
      b: () => exec("bold"), i: () => exec("italic"), u: () => exec("underline"),
    };
    if (k === "=" || k === "+") { e.preventDefault(); exec(e.shiftKey ? "superscript" : "subscript"); return; }
    if (k === "c" && e.shiftKey) { e.preventDefault(); pickPainter(false); return; }
    if (k === "a") return; if ((k === "x" || k === "c" || k === "v") && !e.shiftKey) { if (k !== "c") setTimeout(changed, 0); return; }
    const f = map[k === "enter" ? "enter" : k]; if (f) { e.preventDefault(); f(); }
  };

  /* ───── menyu ───── */
  const openMenu = (id: string) => (e: RME<HTMLElement>) => {
    e.preventDefault(); saveSel(); const r = e.currentTarget.getBoundingClientRect();
    setMenu((m) => (m?.id === id ? null : { id, x: Math.min(r.left, window.innerWidth - 240), y: r.bottom + 2 }));
  };

  const soon = (what: string) => () => say(`"${what}" bu nümunə versiyada yalnız tanışlıq üçündür`);

  /* ───── lentlər ───── */
  const fontSizeInput = useRef<HTMLInputElement>(null);
  const homeRibbon = (
    <>
      <Group label="Clipboard">
        <Btn k="paste" icon="paste" label="Paste" big onClick={() => doPaste(false)} menuId="paste" />
        <div className="flex flex-col items-start">
          <Btn k="cut" icon="cut" label="Cut" onClick={() => doCutCopy("cut")} />
          <Btn k="copy" icon="copy" label="Copy" onClick={() => doCutCopy("copy")} />
          <button className={"wd-rbtn" + (painter ? " on" : "")} onMouseDown={md} onClick={() => pickPainter(false)} onDoubleClick={() => { setPainter(null); setTimeout(() => pickPainter(true), 0); }} {...tip.bind("painter")}><WIcon name="painter" size={18} /><span>Format Painter</span></button>
        </div>
      </Group>
      <Group label="Font" launch={() => setDlg("fontdlg")}>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            <span {...tip.bind("font")}>
              <select className="wd-select w-[132px]" value={FONTS.includes(fmt.font) ? fmt.font : ""} onMouseDown={saveSel} onChange={(e) => setFont(e.target.value)} style={{ fontFamily: fmt.font }} aria-label="Font">
                {!FONTS.includes(fmt.font) && <option value="">{fmt.font}</option>}
                {FONTS.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
              </select>
            </span>
            <span className="relative" {...tip.bind("fontSize")}>
              <input ref={fontSizeInput} key={fmt.size} defaultValue={fmt.size} className="wd-select w-[46px] pr-4" onMouseDown={saveSel} onFocus={(e) => e.currentTarget.select()} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setSize(parseFloat(e.currentTarget.value.replace(",", "."))); } }} aria-label="Font Size" />
              <button className="absolute right-0 top-0 h-[22px] w-4 text-[#555]" onMouseDown={openMenu("size")} aria-label="Ölçülər"><WIcon name="caret" size={10} /></button>
            </span>
            <Btn k="grow" icon="grow" onClick={() => stepSize(1)} />
            <Btn k="shrink" icon="shrink" onClick={() => stepSize(-1)} />
            <Btn k="case" icon="case" menuId="case" />
            <Btn k="clear" icon="clear" onClick={clearFormat} />
          </div>
          <div className="flex items-center gap-0.5">
            <Btn k="bold" icon="bold" on={fmt.bold} onClick={() => exec("bold")} />
            <Btn k="italic" icon="italic" on={fmt.italic} onClick={() => exec("italic")} />
            <Btn k="underline" icon="underline" on={fmt.underline} onClick={() => exec("underline")} menuId="underline" />
            <Btn k="strike" icon="strike" on={fmt.strike} onClick={() => exec("strikeThrough")} />
            <Btn k="sub" icon="sub" on={fmt.sub} onClick={() => exec("subscript")} />
            <Btn k="sup" icon="sup" on={fmt.sup} onClick={() => exec("superscript")} />
            <Btn k="effects" icon="effects" menuId="effects" />
            <span className="wd-split" {...tip.bind("highlight")}>
              <button className="wd-rbtn flex-col !gap-0" onMouseDown={md} onClick={() => exec("hiliteColor", hiColor)} aria-label="Highlight"><WIcon name="highlight" size={16} /><span className="block h-[4px] w-4" style={{ background: hiColor }} /></button>
              <button className="wd-rbtn" onMouseDown={openMenu("hilite")} aria-label="Rənglər"><WIcon name="caret" size={10} /></button>
            </span>
            <span className="wd-split" {...tip.bind("fontcolor")}>
              <button className="wd-rbtn flex-col !gap-0" onMouseDown={md} onClick={() => exec("foreColor", fontColor)} aria-label="Font Color"><WIcon name="fontcolor" size={16} /><span className="block h-[4px] w-4" style={{ background: fontColor }} /></button>
              <button className="wd-rbtn" onMouseDown={openMenu("color")} aria-label="Rənglər"><WIcon name="caret" size={10} /></button>
            </span>
          </div>
        </div>
      </Group>
      <Group label="Paragraph" launch={() => setDlg("paradlg")}>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-0.5">
            <Btn k="bullets" icon="bullets" on={fmt.ul} onClick={() => exec("insertUnorderedList")} menuId="bullets" />
            <Btn k="numbering" icon="numbering" on={fmt.ol} onClick={() => exec("insertOrderedList")} menuId="numbering" />
            <Btn k="multilevel" icon="multilevel" onClick={() => { if (!fmt.ol && !fmt.ul) exec("insertOrderedList"); else exec("indent"); }} />
            <Btn k="outdent" icon="outdent" onClick={() => exec("outdent")} />
            <Btn k="indent" icon="indent" onClick={() => exec("indent")} />
            <Btn k="sort" icon="sort" onClick={() => { saveSel(); setDlg("sort"); }} />
            <Btn k="pilcrow" icon="pilcrow" on={marks} onClick={() => setMarks((v) => !v)} />
          </div>
          <div className="flex items-center gap-0.5">
            <Btn k="left" icon="left" on={fmt.align === "left"} onClick={() => exec("justifyLeft")} />
            <Btn k="center" icon="center" on={fmt.align === "center"} onClick={() => exec("justifyCenter")} />
            <Btn k="right" icon="right" on={fmt.align === "right"} onClick={() => exec("justifyRight")} />
            <Btn k="justify" icon="justify" on={fmt.align === "justify"} onClick={() => exec("justifyFull")} />
            <Btn k="spacing" icon="spacing" menuId="spacing" />
            <Btn k="shading" icon="shading" menuId="shading" />
            <Btn k="borders" icon="borders" menuId="borders" />
          </div>
        </div>
      </Group>
      <Group label="Styles">
        <div className="wd-noscroll flex min-w-[180px] max-w-[calc(100vw-900px)] items-stretch gap-0.5 overflow-x-auto" {...tip.bind("styles")}>
          {([
            ["normal", "Normal", "AaBbCcDd", {}],
            ["nospace", "No Spacing", "AaBbCcDd", {}],
            ["h1", "Heading 1", "AaBbCc", { color: "#2f5496", fontSize: 15, fontFamily: "Calibri Light, Calibri, Carlito" }],
            ["h2", "Heading 2", "AaBbCcD", { color: "#2f5496", fontSize: 13, fontFamily: "Calibri Light, Calibri, Carlito" }],
            ["title", "Title", "AaB", { fontSize: 20, fontFamily: "Calibri Light, Calibri, Carlito" }],
            ["subtitle", "Subtitle", "AaBbCcD", { color: "#5a5a5a" }],
            ["subtle", "Subtle Em…", "AaBbCcDd", { fontStyle: "italic", color: "#404040" }],
            ["emph", "Emphasis", "AaBbCcDd", { fontStyle: "italic" }],
            ["intense", "Intense E…", "AaBbCcDd", { fontStyle: "italic", color: "#4472c4" }],
            ["strong", "Strong", "AaBbCcDd", { fontWeight: 700 }],
            ["quote", "Quote", "AaBbCcDd", { fontStyle: "italic", color: "#404040" }],
          ] as [string, string, string, React.CSSProperties][]).map(([id, nm, sample, st]) => (
            <button key={id} className={"wd-style" + (fmt.block === id ? " on" : "")} onMouseDown={md} onClick={() => setStyle(id)} aria-label={nm}>
              <span style={{ fontFamily: "Calibri, Carlito, sans-serif", fontSize: 12, lineHeight: 1.1, ...st }}>{sample}</span>
              <small>{nm}</small>
            </button>
          ))}
        </div>
      </Group>
      <Group label="Editing">
        <div className="flex flex-col items-start">
          <Btn k="find" icon="find" label="Find" onClick={() => setNav(true)} />
          <Btn k="replace" icon="replace" label="Replace" onClick={() => { saveSel(); setDlg("replace"); }} />
          <Btn k="select" icon="select" label="Select" onClick={() => { ed.current!.focus(); document.execCommand("selectAll"); saveSel(); }} />
        </div>
      </Group>
      <Group label="Voice"><Btn k="dictate" icon="mic" label={listening ? "Stop" : "Dictate"} big on={listening} onClick={dictate} /></Group>
      <Group label="Editor"><Btn k="editor" icon="editor" label="Editor" big onClick={() => { setSpell(true); setDlg("wordcount"); }} /></Group>
      <Group label="Add-ins"><Btn k="addins" icon="addins" label="Add-ins" big onClick={soon("Add-ins")} /></Group>
    </>
  );

  const insertRibbon = (
    <>
      <Group label="Pages">
        <div className="flex flex-col items-start">
          <Btn k="coverpage" icon="blankpage" label="Cover Page" onClick={() => { const el = ed.current!; el.insertAdjacentHTML("afterbegin", `<p class="wd-title" style="text-align:center;margin-top:180pt">Sənədin adı</p><p class="wd-subtitle" style="text-align:center">Müəllif · ${new Date().getFullYear()}</p><div class="wd-pb" contenteditable="false"></div>`); changed(); }} />
          <Btn k="blankpage" icon="blankpage" label="Blank Page" onClick={() => insertHTML('<div class="wd-pb" contenteditable="false"></div><p><br></p><div class="wd-pb" contenteditable="false"></div><p><br></p>')} />
          <Btn k="pagebreak" icon="pagebreak" label="Page Break" onClick={() => insertHTML('<div class="wd-pb" contenteditable="false"></div><p><br></p>')} />
        </div>
      </Group>
      <Group label="Tables"><Btn k="table" icon="table" label="Table" big menuId="table" /></Group>
      <Group label="Illustrations">
        <Btn k="picture" icon="picture" label="Pictures" big onClick={() => { saveSel(); fileInput.current?.click(); }} />
        <Btn k="shapes" icon="shapes" label="Shapes" big menuId="shapes" />
        <div className="flex flex-col items-start">
          <Btn k="icons" icon="addins" label="Icons" onClick={soon("Icons")} />
          <Btn k="smartart" icon="mailmerge" label="SmartArt" onClick={soon("SmartArt")} />
          <Btn k="chart" icon="columns" label="Chart" onClick={soon("Chart")} />
        </div>
      </Group>
      <Group label="Links"><Btn k="link" icon="link" label="Link" big onClick={() => { saveSel(); setDlg("link"); }} /></Group>
      <Group label="Comments"><Btn k="comment" icon="comment" label="Comment" big onClick={soon("Comment")} /></Group>
      <Group label="Header & Footer">
        <div className="flex flex-col items-start">
          <Btn k="header" icon="header" label="Header" onClick={() => { const el = ed.current!; el.insertAdjacentHTML("afterbegin", `<p style="text-align:center;color:#7f7f7f;border-bottom:1px solid #bfbfbf">${name}</p>`); changed(); }} />
          <Btn k="footer" icon="footer" label="Footer" onClick={() => { ed.current!.insertAdjacentHTML("beforeend", `<p style="text-align:center;color:#7f7f7f;border-top:1px solid #bfbfbf">${name}</p>`); changed(); }} />
          <Btn k="pagenum" icon="pagenum" label="Page Number" onClick={() => { ed.current!.insertAdjacentHTML("beforeend", `<p style="text-align:right">1</p>`); changed(); }} />
        </div>
      </Group>
      <Group label="Text">
        <Btn k="textbox" icon="textbox" label="Text Box" big onClick={() => insertHTML('<div class="wd-tb">Mətn qutusu</div><p><br></p>')} />
        <div className="flex flex-col items-start">
          <Btn k="wordart" icon="wordart" label="WordArt" onClick={() => insertHTML('<p><span style="font-size:36pt;font-weight:700;color:#4472c4;text-shadow:2px 2px 3px rgba(0,0,0,.35)">Mətniniz</span></p>')} />
          <Btn k="dropcap" icon="bold" label="Drop Cap" onClick={() => forBlocks((b) => { const t = b.firstChild; if (t && t.nodeType === 3 && (t as Text).data) { const s = document.createElement("span"); s.style.cssText = "float:left;font-size:3.1em;line-height:.85;margin:4px 4px 0 0"; s.textContent = (t as Text).data[0]; (t as Text).data = (t as Text).data.slice(1); b.insertBefore(s, t); } })} />
          <Btn k="date" icon="date" label="Date & Time" onClick={() => insertHTML(new Date().toLocaleDateString("az-AZ"))} />
        </div>
      </Group>
      <Group label="Symbols">
        <Btn k="equation" icon="equation" label="Equation" big onClick={() => insertHTML('<span style="font-family:Cambria Math,Cambria,serif;font-style:italic">x = (−b ± √(b² − 4ac)) / 2a</span>')} />
        <Btn k="symbol" icon="symbol" label="Symbol" big menuId="symbol" />
      </Group>
    </>
  );

  const drawRibbon = (
    <>
      <Group label="Tools"><Btn k="select" icon="select" label="Select" big onClick={() => ed.current?.focus()} /><Btn k="eraser" icon="eraser" label="Eraser" big onClick={soon("Eraser")} /></Group>
      <Group label="Pens">{["#000000", "#c00000", "#0070c0", "#ffc000"].map((c) => (<button key={c} className="wd-rbtn big" onMouseDown={md} onClick={soon("Pen")} {...tip.bind("drawpen")}><svg width="28" height="32" viewBox="0 0 20 24"><path d="M6 22l1-14 3-6 3 6 1 14z" fill={c} stroke="#333" strokeWidth=".6" /></svg></button>))}</Group>
      <Group label="Convert"><Btn k="shapes" icon="shapes" label="Ink to Shape" big onClick={soon("Ink to Shape")} /></Group>
    </>
  );

  const designRibbon = (
    <>
      <Group label="Document Formatting">
        <Btn k="themes" icon="themes" label="Themes" big onClick={soon("Themes")} />
        <div className="flex gap-1">{["Office", "Basic", "Lines", "Shaded"].map((t, i) => (<button key={t} className="wd-style" onMouseDown={md} onClick={() => { const c = ["#2f5496", "#000000", "#c55a11", "#538135"][i]; ed.current!.querySelectorAll("h1,h2,.wd-title").forEach((h) => ((h as HTMLElement).style.color = c)); changed(); }} {...tip.bind("dfmt-" + t, ["Style Set — " + t, "Bütün başlıqların rəngini və görünüşünü birdən dəyişir."])}><span style={{ color: ["#2f5496", "#000", "#c55a11", "#538135"][i], fontSize: 13 }}>Title</span><small>{t}</small></button>))}</div>
      </Group>
      <Group label="Page Background">
        <Btn k="watermark" icon="watermark" label="Watermark" big menuId="watermark" />
        <Btn k="pagecolor" icon="pagecolor" label="Page Color" big menuId="pagecolor" />
        <Btn k="pageborders" icon="pageborders" label="Page Borders" big on={setup.border} onClick={() => setSetup((s) => ({ ...s, border: !s.border }))} />
      </Group>
    </>
  );

  const layoutRibbon = (
    <>
      <Group label="Page Setup">
        <Btn k="margins" icon="margins" label="Margins" big menuId="margins" />
        <Btn k="orientation" icon="orientation" label="Orientation" big menuId="orient" />
        <Btn k="size" icon="size" label="Size" big menuId="psize" />
        <Btn k="columns" icon="columns" label="Columns" big menuId="cols" />
        <div className="flex flex-col items-start">
          <Btn k="breaks" icon="breaks" label="Breaks" onClick={() => insertHTML('<div class="wd-pb" contenteditable="false"></div><p><br></p>')} />
          <Btn k="pagenum" icon="pagenum" label="Line Numbers" onClick={soon("Line Numbers")} />
          <Btn k="hyphen" icon="strike" label="Hyphenation" onClick={() => { ed.current!.style.hyphens = ed.current!.style.hyphens === "auto" ? "" : "auto"; say(ed.current!.style.hyphens ? "Sözkeçirmə açıldı" : "Sözkeçirmə bağlandı"); }} />
        </div>
      </Group>
      <Group label="Paragraph">
        <div className="flex flex-col gap-1 text-[12px]">
          <span className="text-[11px] text-[#555]">Spacing</span>
          <button className="wd-rbtn !justify-start" onMouseDown={md} onClick={() => spaceAround("before", true)} {...tip.bind("sp-b", ["Spacing Before — Abzasdan əvvəl", "Seçilmiş abzasın yuxarısına 12 pt boşluq qoyur."])}>Before: 12 pt</button>
          <button className="wd-rbtn !justify-start" onMouseDown={md} onClick={() => spaceAround("after", true)} {...tip.bind("sp-a", ["Spacing After — Abzasdan sonra", "Seçilmiş abzasın aşağısına 12 pt boşluq qoyur."])}>After: 12 pt</button>
        </div>
        <div className="flex flex-col items-start"><Btn k="indent" icon="indent" label="Indent" onClick={() => exec("indent")} /><Btn k="outdent" icon="outdent" label="Outdent" onClick={() => exec("outdent")} /></div>
      </Group>
    </>
  );

  const refsRibbon = (
    <>
      <Group label="Table of Contents">
        <Btn k="toc" icon="toc" label="Table of Contents" big onClick={() => {
          const hs = Array.from(ed.current!.querySelectorAll("h1,h2")); if (!hs.length) { say("Mündəricat üçün əvvəlcə başlıqlara Heading 1 / Heading 2 üslubu verin"); return; }
          const items = hs.map((h) => `<p style="margin:0 0 4pt ${h.tagName === "H2" ? 22 : 0}px">${h.textContent}</p>`).join("");
          ed.current!.insertAdjacentHTML("afterbegin", `<p style="color:#2f5496;font-size:16pt">Mündəricat</p>${items}<div class="wd-pb" contenteditable="false"></div>`); changed();
        }} />
      </Group>
      <Group label="Footnotes"><Btn k="footnote" icon="footnote" label="Insert Footnote" big onClick={() => { insertHTML("<sup>1</sup>"); ed.current!.insertAdjacentHTML("beforeend", '<p style="font-size:9pt;border-top:1px solid #000;width:40%;padding-top:2px"><sup>1</sup> Qeyd mətni</p>'); changed(); }} /></Group>
      <Group label="Citations & Bibliography"><Btn k="citation" icon="citation" label="Insert Citation" big onClick={soon("Insert Citation")} /></Group>
      <Group label="Captions"><Btn k="caption" icon="picture" label="Insert Caption" big onClick={() => insertHTML('<p style="font-size:9pt;font-style:italic;color:#44546a">Şəkil 1. </p>')} /></Group>
    </>
  );

  const mailRibbon = (
    <>
      <Group label="Create"><Btn k="envelopes" icon="envelope" label="Envelopes" big onClick={soon("Envelopes")} /><Btn k="labels" icon="labels" label="Labels" big onClick={soon("Labels")} /></Group>
      <Group label="Start Mail Merge"><Btn k="mailmerge" icon="mailmerge" label="Start Mail Merge" big onClick={soon("Start Mail Merge")} /></Group>
    </>
  );

  const reviewRibbon = (
    <>
      <Group label="Proofing">
        <Btn k="spelling" icon="spelling" label="Spelling & Grammar" big on={spell} onClick={() => { setSpell((v) => !v); say(spell ? "Orfoqrafiya yoxlaması bağlandı" : "Orfoqrafiya yoxlaması açıldı"); }} />
        <Btn k="wordcount" icon="wordcount" label="Word Count" onClick={() => setDlg("wordcount")} />
      </Group>
      <Group label="Language"><Btn k="translate" icon="translate" label="Translate" big onClick={soon("Translate")} /></Group>
      <Group label="Comments"><Btn k="comment" icon="comment" label="New Comment" big onClick={soon("New Comment")} /></Group>
      <Group label="Tracking"><Btn k="track" icon="track" label="Track Changes" big onClick={soon("Track Changes")} /></Group>
    </>
  );

  const viewRibbon = (
    <>
      <Group label="Views">
        <Btn k="readmode" icon="readmode" label="Read Mode" big on={view === "read"} onClick={() => setView("read")} />
        <Btn k="printlayout" icon="printlayout" label="Print Layout" big on={view === "print"} onClick={() => setView("print")} />
        <Btn k="weblayout" icon="weblayout" label="Web Layout" big on={view === "web"} onClick={() => setView("web")} />
      </Group>
      <Group label="Show">
        <div className="flex flex-col gap-1 py-1">
          <label className="flex items-center gap-1.5" {...tip.bind("ruler")}><input type="checkbox" checked={ruler} onChange={(e) => setRuler(e.target.checked)} /> Ruler</label>
          <label className="flex items-center gap-1.5" {...tip.bind("navpane")}><input type="checkbox" checked={nav} onChange={(e) => setNav(e.target.checked)} /> Navigation Pane</label>
        </div>
      </Group>
      <Group label="Zoom">
        <Btn k="zoom" icon="zoom" label="Zoom" big onClick={() => setDlg("zoom")} />
        <Btn k="hundred" icon="hundred" label="100%" big onClick={() => setZoom(100)} />
        <div className="flex flex-col items-start">
          <Btn k="onepage" icon="onepage" label="One Page" onClick={() => fitPage("page")} />
          <Btn k="pagewidth" icon="pagewidth" label="Page Width" onClick={() => fitPage("width")} />
        </div>
      </Group>
    </>
  );

  const helpRibbon = (
    <>
      <Group label="Help"><Btn k="help" icon="help" label="Help" big onClick={() => say("İpucu: istənilən düymənin üzərinə gəlin — nə iş gördüyü yazılacaq")} /><Btn k="feedback" icon="feedback" label="Feedback" big onClick={soon("Feedback")} /></Group>
    </>
  );

  const canvas = useRef<HTMLDivElement>(null);
  const fitPage = (k: "page" | "width") => {
    const c = canvas.current; if (!c) return;
    setZoom(Math.max(10, Math.min(500, Math.floor(k === "width" ? ((c.clientWidth - 40) / pw) * 100 : ((c.clientHeight - 40) / ph) * 100))));
  };

  const RIBBONS: Record<string, ReactNode> = { home: homeRibbon, insert: insertRibbon, draw: drawRibbon, design: designRibbon, layout: layoutRibbon, references: refsRibbon, mailings: mailRibbon, review: reviewRibbon, view: viewRibbon, help: helpRibbon };
  const TABS: [string, string][] = [["home", "Home"], ["insert", "Insert"], ["draw", "Draw"], ["design", "Design"], ["layout", "Layout"], ["references", "References"], ["mailings", "Mailings"], ["review", "Review"], ["view", "View"], ["help", "Help"]];
  const TAB_TIPS: Record<string, string> = {
    home: "Ən çox istifadə olunan əmrlər: şrift, abzas, üslublar, kopyalama, axtarış.", insert: "Sənədə cədvəl, şəkil, fiqur, keçid, simvol və səhifə əlavə etmək.", draw: "Əl ilə çəkmək üçün qələmlər.",
    design: "Sənədin ümumi görünüşü: üslub dəsti, su nişanı, səhifə rəngi və haşiyəsi.", layout: "Səhifə quruluşu: kənar boşluqlar, istiqamət, ölçü, sütunlar.", references: "Mündəricat, haşiyə qeydləri, istinadlar.",
    mailings: "Zərf, etiket və kütləvi məktublar.", review: "Orfoqrafiya, söz sayı, şərhlər, dəyişikliklərin izlənməsi.", view: "Görünüş rejimləri, xətkeş, naviqasiya paneli, miqyas.", help: "Kömək və rəy.",
  };

  const chrome = view !== "read" && !focusMode;

  return (
    <RibCtx.Provider value={{ tip: tip.bind, openMenu }}>
    <div className={"wd flex h-full min-h-0 flex-col" + (painter ? " wd-painting" : "")}>
      {/* CSS Custom Highlight API: CSS faylının parser-i ::highlight-ı tanımır, ona görə burada */}
      <style>{"::highlight(wd-find){background:#ffeb3b}"}</style>
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { onPicture(e.target.files?.[0]); e.target.value = ""; }} />

      {/* ───── başlıq zolağı ───── */}
      {!focusMode && (
        <div className="flex h-[34px] shrink-0 items-center gap-1 bg-[#2b579a] px-1 text-white">
          <span className="ml-1 mr-1 hidden sm:block"><WordLogo size={18} /></span>
          <label className="mr-1 hidden items-center gap-1.5 text-[11.5px] md:flex" {...tip.bind("autosave")}>
            AutoSave
            <button role="switch" aria-checked={autosave} onClick={() => setAutosave((v) => !v)} className={"relative h-[14px] w-[28px] rounded-full border border-white " + (autosave ? "bg-white" : "")}>
              <span className={"absolute top-[2px] h-[8px] w-[8px] rounded-full transition-all " + (autosave ? "left-[16px] bg-[#2b579a]" : "left-[2px] bg-white")} />
            </button>
            <span>{autosave ? "On" : "Off"}</span>
          </label>
          <button className="wd-qat" onMouseDown={md} onClick={() => doSave()} {...tip.bind("save")} aria-label="Save"><WIcon name="save" size={16} /></button>
          <button className="wd-qat" onMouseDown={md} onClick={undo} {...tip.bind("undo")} aria-label="Undo"><WIcon name="undo" size={16} /></button>
          <button className="wd-qat" onMouseDown={md} onClick={redo} {...tip.bind("redo")} aria-label="Redo"><WIcon name="redo" size={16} /></button>
          <button className="mx-auto max-w-[40%] truncate rounded px-2 py-0.5 text-[12px] hover:bg-white/15" onClick={() => setDlg("rename")} {...tip.bind("rename", ["Sənədin adı", "Klikləyib sənədin adını dəyişin."])}>
            {name} - Word{dirty && !autosave ? " •" : ""}
          </button>
          <button className="mr-1 hidden h-[24px] w-[min(300px,28vw)] items-center gap-2 rounded bg-white/20 px-2 text-left text-[12px] text-white/90 hover:bg-white/30 lg:flex" onClick={() => setNav(true)} {...tip.bind("search")}>
            <WIcon name="search" size={14} /> Search (Alt+Q)
          </button>
          <span className="ml-1 grid h-[24px] w-[24px] place-items-center rounded-full bg-[#e3ecf7] text-[10px] font-semibold text-[#2b579a]" title="Hesab">T</span>
          <button className="wd-qat hidden sm:inline-grid" onClick={() => setTab("home")} {...tip.bind("min", ["Minimize", "Lenti kiçildir (Home səhifəsinə qayıdır)."])} aria-label="Minimize"><WIcon name="minimize" size={14} /></button>
          <button className="wd-qat hidden sm:inline-grid" onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); else ed.current?.closest(".wd")?.requestFullscreen?.(); }} {...tip.bind("max", ["Maximize — Tam ekran", "Word pəncərəsini bütün ekrana açır (yenidən basanda qayıdır)."])} aria-label="Maximize"><WIcon name="maximize" size={14} /></button>
          <button className="wd-qat hover:!bg-[#e81123]" onClick={close} {...tip.bind("closew", ["Close — Bağla", "Sənədi yadda saxlayıb başlanğıc pəncərəyə qayıdır."])} aria-label="Close"><WIcon name="closex" size={14} /></button>
        </div>
      )}

      {/* ───── tablar + lent ───── */}
      {chrome && (
        <>
          <div className="wd-noscroll flex shrink-0 overflow-x-auto bg-[#2b579a] px-1">
            <button className="wd-tab file" onClick={() => setBackstage(true)} {...tip.bind("filetab", ["File — Fayl", "Yeni, Aç, Yadda saxla, Yüklə, Çap et və Bağla əmrləri."])}>File</button>
            {TABS.map(([id, label]) => (
              <button key={id} className={"wd-tab" + (tab === id ? " on" : "")} onClick={() => setTab(id)} {...tip.bind("tab-" + id, [label, TAB_TIPS[id]])}>{label}</button>
            ))}
            <span className="ml-auto hidden items-center pr-2 sm:flex">
              <button className="flex items-center gap-1 rounded px-2 py-1 text-[12px] text-white hover:bg-white/15" onClick={soon("Share")} {...tip.bind("share", ["Share — Paylaş", "Sənədi başqaları ilə paylaşmaq üçündür."])}><WIcon name="share" size={14} /> Share</button>
            </span>
          </div>
          <div className="wd-noscroll flex shrink-0 overflow-x-auto border-b border-[#d4d4d4] bg-[#f3f3f3] py-1">{RIBBONS[tab]}</div>
        </>
      )}

      {/* ───── iş sahəsi ───── */}
      <div className="flex min-h-0 flex-1">
        {nav && chrome && (
          <aside className="flex w-[250px] shrink-0 flex-col border-r border-[#d4d4d4] bg-white max-sm:hidden">
            <div className="flex items-center justify-between px-3 py-2 text-[14px]">Navigation <button className="wd-rbtn" onClick={() => setNav(false)} aria-label="Bağla"><WIcon name="closex" size={14} /></button></div>
            <div className="px-3"><input autoFocus value={findQ} onChange={(e) => setFindQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && findHits[0]) goHit(findHits[0].range); }} placeholder="Search document" className="w-full border border-[#adadad] px-2 py-1 text-[12px] outline-none focus:border-[#2b579a]" /></div>
            <p className="px-3 pb-1 pt-2 text-[11.5px] text-[#555]">{findQ ? `${findHits.length} nəticə` : "Başlıqlar"}</p>
            <div className="wd-scroll min-h-0 flex-1 overflow-auto px-1 pb-2">
              {findQ ? findHits.map((h, i) => (
                <button key={i} className="block w-full border-b border-[#eee] px-2 py-1.5 text-left text-[12px] hover:bg-[#e5f1fb]" onClick={() => goHit(h.range)}>…{h.snip}…</button>
              )) : <Headings root={ed} tick={counts.words} />}
            </div>
          </aside>
        )}
        <div ref={canvas} className={"wd-canvas wd-scroll min-w-0 flex-1 overflow-auto " + (view === "web" ? "!bg-white" : "")} onMouseDown={(e) => { if (e.target === e.currentTarget) { ed.current?.focus(); } }}>
          {ruler && chrome && view === "print" && (
            <div className="sticky top-0 z-10 bg-[#e6e6e6] pt-1" style={{ width: Math.max(pw * zoom / 100 + 40, 0), minWidth: "100%" }}>
              <div className="wd-ruler" style={{ width: pw * zoom / 100 }}>
                <div className="absolute inset-y-0 left-0 bg-[#e8e8e8]" style={{ width: mg.s * zoom / 100 }} />
                <div className="absolute inset-y-0 right-0 bg-[#e8e8e8]" style={{ width: mg.s * zoom / 100 }} />
                {Array.from({ length: Math.floor(pw / 37.8) }, (_, i) => (
                  <span key={i} className="absolute bottom-0 text-[8px] leading-none text-[#555]" style={{ left: (mg.s + i * 37.8) * zoom / 100 }}>
                    {i > 0 && i * 37.8 < pw - 2 * mg.s ? <><span className="absolute bottom-[9px] -translate-x-1/2">{i}</span><span className="absolute bottom-0 h-[5px] border-l border-[#777]" /></> : null}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className={view === "read" ? "px-4 py-8" : "px-5 py-5"} style={{ minWidth: view === "web" ? undefined : pw * zoom / 100 + 40 }}>
            <div style={view === "web" ? undefined : { width: pw * zoom / 100, margin: "0 auto" }}>
              <div
                className={"wd-page" + (view === "web" ? " web" : "")}
                style={{
                  width: view === "web" ? "auto" : pw, minHeight: view === "web" ? "60vh" : ph,
                  padding: view === "web" ? "24px 32px" : `${mg.t}px ${mg.s}px`,
                  transform: view === "web" ? undefined : `scale(${zoom / 100})`, transformOrigin: "top left",
                  marginBottom: view === "web" ? 0 : (zoom / 100 - 1) * ph,
                  background: setup.color, outline: setup.border ? "3px double #2f5496" : undefined, outlineOffset: setup.border ? -36 : undefined,
                  fontSize: view === "read" ? "1.15em" : undefined,
                }}
              >
                {setup.watermark && <div className="pointer-events-none absolute inset-0 grid select-none place-items-center overflow-hidden"><span className="-rotate-45 text-[96px] font-bold tracking-widest text-black/[.07]">{setup.watermark}</span></div>}
                <div
                  ref={ed}
                  className={"wd-doc relative" + (marks ? " wd-marks" : "")}
                  contentEditable={view !== "read"}
                  suppressContentEditableWarning
                  spellCheck={spell}
                  lang="az"
                  role="textbox"
                  aria-multiline="true"
                  aria-label="Sənəd"
                  style={{ columnCount: setup.cols > 1 ? setup.cols : undefined, columnGap: 36, minHeight: view === "web" ? 200 : ph - 2 * mg.t }}
                  onInput={onInput}
                  onKeyDown={onKey}
                  onMouseUp={() => { saveSel(); applyPainter(); }}
                  onPaste={() => setTimeout(changed, 0)}
                  onDrop={() => setTimeout(changed, 0)}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ───── status zolağı ───── */}
      {!focusMode && (
        <div className="wd-status flex h-[22px] shrink-0 items-center gap-1 px-1">
          <button onClick={() => setNav((v) => !v)} {...tip.bind("st-page", ["Səhifə sayı", "Sənəddə neçə səhifə olduğunu göstərir. Klikləyəndə Navigation paneli açılır."])}>Page 1 of {counts.pages}</button>
          <button onClick={() => setDlg("wordcount")} {...tip.bind("wordcount")}>{counts.words} words</button>
          <span className="hidden px-2 md:inline" {...tip.bind("st-lang", ["Dil", "Sənədin dili. Orfoqrafiya yoxlaması bu dilə görə aparılır."])}>Azerbaijani (Latin)</span>
          <span className="ml-auto" />
          <button className="max-sm:hidden" onClick={() => setFocusMode(true)} {...tip.bind("focus")}><span className="flex items-center gap-1 whitespace-nowrap"><WIcon name="focus" size={13} /> Focus</span></button>
          <button onClick={() => setView("read")} className={view === "read" ? "!bg-white/25" : ""} {...tip.bind("readmode")} aria-label="Read Mode"><WIcon name="readmode" size={14} /></button>
          <button onClick={() => setView("print")} className={view === "print" ? "!bg-white/25" : ""} {...tip.bind("printlayout")} aria-label="Print Layout"><WIcon name="printlayout" size={14} /></button>
          <button onClick={() => setView("web")} className={view === "web" ? "!bg-white/25" : ""} {...tip.bind("weblayout")} aria-label="Web Layout"><WIcon name="weblayout" size={14} /></button>
          <button onClick={() => setZoom((z) => Math.max(10, z - 10))} aria-label="Kiçilt">−</button>
          <input type="range" min={10} max={300} value={zoom} onChange={(e) => setZoom(+e.target.value)} className="w-[90px] accent-white max-sm:w-[60px]" aria-label="Zoom" {...tip.bind("zoomslider")} />
          <button onClick={() => setZoom((z) => Math.min(500, z + 10))} aria-label="Böyüt">+</button>
          <button onClick={() => setDlg("zoom")} className="w-[44px]" {...tip.bind("zoom")}>{zoom}%</button>
        </div>
      )}
      {(focusMode || view === "read") && (
        <button className="fixed right-4 top-3 z-50 rounded bg-[#2b579a] px-3 py-1 text-[12px] text-white shadow" onClick={() => { setFocusMode(false); setView("print"); }}>Çıx (Esc)</button>
      )}

      {/* ───── File (backstage) ───── */}
      {backstage && (
        <div className="fixed inset-0 z-[1600] flex bg-white">
          <aside className="wd-start-side flex w-[64px] shrink-0 flex-col bg-[#2b579a] py-2 sm:w-[200px]">
            <button onClick={() => setBackstage(false)}><WIcon name="back" /> <span className="hidden sm:inline">Geri</span></button>
            <button onClick={() => { setBackstage(false); doSave(true); onNew(); }} {...tip.bind("b-new", ["New — Yeni", "Yeni sənəd yaradır."])}><WIcon name="newdoc" /> <span className="hidden sm:inline">New</span></button>
            <button onClick={() => { setBackstage(false); close(); }} {...tip.bind("b-open", ["Open — Aç", "Başqa sənədi açmaq üçün siyahıya qayıdır."])}><WIcon name="open" /> <span className="hidden sm:inline">Open</span></button>
            <button onClick={() => { doSave(); setBackstage(false); }} {...tip.bind("save")}><WIcon name="save" /> <span className="hidden sm:inline">Save</span></button>
            <button onClick={() => { download(); setBackstage(false); }} {...tip.bind("b-dl", ["Save a Copy — Kompüterə yüklə", "Sənədin surətini .doc faylı kimi kompüterə yükləyir; Microsoft Word-də açmaq olar."])}><WIcon name="download" /> <span className="hidden sm:inline">Save a Copy</span></button>
            <button onClick={() => { setBackstage(false); setTimeout(() => window.print(), 50); }} {...tip.bind("b-print", ["Print (Ctrl+P) — Çap et", "Sənədi printerdə çap edir və ya PDF kimi saxlayır."])}><WIcon name="print" /> <span className="hidden sm:inline">Print</span></button>
            <button onClick={() => { setBackstage(false); close(); }} {...tip.bind("closew", ["Close — Bağla", "Sənədi bağlayır."])}><WIcon name="closex" /> <span className="hidden sm:inline">Close</span></button>
          </aside>
          <main className="flex-1 overflow-auto px-6 py-6 sm:px-10">
            <h1 className="mb-4 text-[26px] font-light">Info</h1>
            <p className="text-[18px]">{name}</p>
            <dl className="mt-6 grid max-w-md grid-cols-2 gap-y-2 text-[12.5px]">
              <dt className="text-[#666]">Pages</dt><dd>{counts.pages}</dd>
              <dt className="text-[#666]">Words</dt><dd>{counts.words}</dd>
              <dt className="text-[#666]">Characters</dt><dd>{counts.chars}</dd>
              <dt className="text-[#666]">Size</dt><dd>{setup.size} · {setup.orient === "portrait" ? "Portrait" : "Landscape"}</dd>
              <dt className="text-[#666]">Last saved</dt><dd>{fmtDate(doc.updatedAt)}</dd>
            </dl>
          </main>
          {tip.node}
        </div>
      )}

      {/* ───── açılan menyular ───── */}
      {menu && (
        <>
          <div className="fixed inset-0 z-[1400]" onMouseDown={() => setMenu(null)} />
          <div className="wd-menu" style={{ left: menu.x, top: menu.y }} onMouseDown={md}>
            {MenuBody({ id: menu.id, close: () => setMenu(null) })}
          </div>
        </>
      )}

      {/* ───── dialoqlar ───── */}
      {dlg && Dialogs()}

      {toast && <div className="fixed bottom-8 left-1/2 z-[2100] -translate-x-1/2 rounded bg-[#323130] px-4 py-2 text-[12.5px] text-white shadow-lg">{toast}</div>}
      {tip.node}
    </div>
    </RibCtx.Provider>
  );

  /* ───── menyu məzmunları ───── */
  function MenuBody({ id, close }: { id: string; close: () => void }) {
    const item = (label: ReactNode, f: () => void, key?: string, hint?: [string, string]) => (
      <button key={key ?? String(label)} className="wd-mi" onClick={() => { f(); close(); }} {...(hint ? tip.bind("m-" + (key ?? String(label)), hint) : {})}>{label}</button>
    );
    const palette = (pick: (c: string) => void, auto?: string) => (
      <div className="p-2">
        {auto && <button className="wd-mi !px-1" onClick={() => { pick(auto); close(); }}><span className="wd-swatch" style={{ background: auto }} /> Automatic</button>}
        <p className="wd-mh !bg-transparent !px-0">Theme Colors</p>
        <div className="grid grid-cols-10 gap-[3px]">{THEME.map((c) => <button key={c} className="wd-swatch" style={{ background: c }} title={c} onClick={() => { pick(c); close(); }} />)}</div>
        <div className="mt-1 grid grid-cols-10 gap-[2px]">{[0.8, 0.6, 0.4, -0.25, -0.5].flatMap((f) => THEME.map((c) => <button key={c + f} className="wd-swatch !h-[14px]" style={{ background: shade(c, c === "#ffffff" && f > 0 ? -f / 3 : f) }} onClick={() => { pick(shade(c, c === "#ffffff" && f > 0 ? -f / 3 : f)); close(); }} />))}</div>
        <p className="wd-mh !bg-transparent !px-0">Standard Colors</p>
        <div className="grid grid-cols-10 gap-[3px]">{STANDARD.map((c) => <button key={c} className="wd-swatch" style={{ background: c }} title={c} onClick={() => { pick(c); close(); }} />)}</div>
      </div>
    );
    switch (id) {
      case "paste": return <>{item(<><WIcon name="paste" size={16} /> Keep Source Formatting</>, () => doPaste(false), "pk", TIPS.pasteKeep)}{item(<><WIcon name="doc" size={16} /> Keep Text Only</>, () => doPaste(true), "pt", TIPS.pasteText)}</>;
      case "size": return <>{SIZES.map((s) => item(s, () => setSize(s), "s" + s))}</>;
      case "case": return <>
        {item("Sentence case.", () => changeCase("sentence"), "c1", ["Sentence case — Cümlə üslubu", "Hər cümlənin yalnız ilk hərfini böyük edir."])}
        {item("lowercase", () => changeCase("lower"), "c2", ["lowercase — Hamısı kiçik", "Bütün hərfləri kiçik edir."])}
        {item("UPPERCASE", () => changeCase("upper"), "c3", ["UPPERCASE — Hamısı böyük", "Bütün hərfləri böyük edir."])}
        {item("Capitalize Each Word", () => changeCase("title"), "c4", ["Capitalize Each Word — Hər sözün ilk hərfi böyük", "Hər sözün birinci hərfini böyük edir."])}
        {item("tOGGLE cASE", () => changeCase("toggle"), "c5", ["tOGGLE cASE — Tərsinə çevir", "Böyük hərfləri kiçik, kiçikləri böyük edir."])}
      </>;
      case "underline": return <>
        {item(<span className="underline">Single</span>, () => exec("underline"), "u1")}
        {item(<span style={{ textDecoration: "underline double" }}>Double</span>, () => wrapEach((s) => { s.style.textDecoration = "underline double"; }), "u2")}
        {item(<span style={{ textDecoration: "underline dotted" }}>Dotted</span>, () => wrapEach((s) => { s.style.textDecoration = "underline dotted"; }), "u3")}
        {item(<span style={{ textDecoration: "underline wavy" }}>Wave</span>, () => wrapEach((s) => { s.style.textDecoration = "underline wavy"; }), "u4")}
      </>;
      case "effects": return <>
        <p className="wd-mh">Text Effects</p>
        {item(<span style={{ textShadow: "2px 2px 3px rgba(0,0,0,.45)" }}>Shadow — Kölgə</span>, () => effect("shadow"), "e1")}
        {item(<span style={{ color: "#fff", WebkitTextStroke: "1px #2f5496", fontWeight: 700 }}>Outline — Kontur</span>, () => effect("outline"), "e2")}
        {item(<span style={{ textShadow: "0 0 6px #5b9bd5" }}>Glow — Parıltı</span>, () => effect("glow"), "e3")}
        {item(<span style={{ color: "#4472c4", textShadow: "1px 1px 2px rgba(0,0,0,.3)" }}>Blue Fill — Göy</span>, () => effect("blue"), "e4")}
        {item("Effekti sil", () => effect("none"), "e5")}
      </>;
      case "hilite": return <div className="p-2"><div className="grid grid-cols-5 gap-[4px]">{HIGHLIGHTS.map((c) => <button key={c} className="wd-swatch !h-5 !w-7" style={{ background: c }} onClick={() => { setHiColor(c); exec("hiliteColor", c); close(); }} />)}</div><button className="wd-mi mt-1 !px-1" onClick={() => { exec("hiliteColor", "transparent"); close(); }}>No Color</button></div>;
      case "color": return palette((c) => { setFontColor(c); exec("foreColor", c); }, "#000000");
      case "shading": return <>{palette((c) => setShade(c))}<button className="wd-mi" onClick={() => { setShade("none"); close(); }}>No Color</button></>;
      case "bullets": return <>{[["disc", "●"], ["circle", "○"], ["square", "■"]].map(([s, g]) => item(<><span className="w-5 text-center">{g}</span> Bullet</>, () => { exec("insertUnorderedList"); const r = range(); (r?.startContainer.parentElement?.closest("ul") as HTMLElement | null)?.style.setProperty("list-style-type", s); }, "b" + s))}</>;
      case "numbering": return <>{[["decimal", "1. 2. 3."], ["lower-alpha", "a) b) c)"], ["upper-alpha", "A. B. C."], ["upper-roman", "I. II. III."]].map(([s, g]) => item(g, () => { exec("insertOrderedList"); const r = range(); (r?.startContainer.parentElement?.closest("ol") as HTMLElement | null)?.style.setProperty("list-style-type", s); }, "n" + s))}</>;
      case "spacing": return <>{["1.0", "1.15", "1.5", "2.0", "2.5", "3.0"].map((v) => item(v, () => setLine(v), "l" + v))}<div className="my-1 border-t" />{item("Add Space Before Paragraph", () => spaceAround("before", true), "sb")}{item("Remove Space After Paragraph", () => spaceAround("after", false), "sa")}</>;
      case "borders": return <>{[["bottom", "Bottom Border"], ["top", "Top Border"], ["left", "Left Border"], ["right", "Right Border"], ["none", "No Border"], ["all", "All Borders"], ["outside", "Outside Borders"]].map(([k, l]) => item(l, () => setBorder(k), "bd" + k))}</>;
      case "table": return <TableGrid onPick={insertTable} />;
      case "shapes": return <div className="flex gap-1 p-2">{[["rect", "▭"], ["circle", "◯"], ["arrow", "➜"], ["star", "★"]].map(([k, g]) => <button key={k} className="wd-rbtn big !text-[22px] text-[#4472c4]" onClick={() => insertShape(k)}>{g}</button>)}</div>;
      case "symbol": return <div className="grid w-[260px] grid-cols-10 gap-[2px] p-2">{SYMBOLS.map((s) => <button key={s} className="h-6 border border-[#ddd] text-[14px] hover:bg-[#e5f1fb]" onClick={() => { insertHTML(s); close(); }}>{s}</button>)}</div>;
      case "margins": return <>{Object.entries(MARGINS).map(([k, m]) => item(<span className="flex flex-col"><b className="font-semibold">{m.label}</b><span className="text-[11px] text-[#666]">{m.desc}</span></span>, () => setSetup((s) => ({ ...s, margin: k })), "mg" + k))}</>;
      case "orient": return <>{item("Portrait — Şaquli", () => setSetup((s) => ({ ...s, orient: "portrait" })), "op")}{item("Landscape — Üfüqi", () => setSetup((s) => ({ ...s, orient: "landscape" })), "ol")}</>;
      case "psize": return <>{[["A4", "21 sm × 29,7 sm"], ["A5", "14,8 sm × 21 sm"], ["Letter", "21,59 sm × 27,94 sm"]].map(([k, d]) => item(<span className="flex flex-col"><b className="font-semibold">{k}</b><span className="text-[11px] text-[#666]">{d}</span></span>, () => setSetup((s) => ({ ...s, size: k })), "ps" + k))}</>;
      case "cols": return <>{[1, 2, 3].map((n) => item(n === 1 ? "One" : n === 2 ? "Two" : "Three", () => setSetup((s) => ({ ...s, cols: n })), "co" + n))}</>;
      case "watermark": return <>{["DRAFT", "NÜMUNƏ", "CONFIDENTIAL", "ASAP"].map((w) => item(w, () => setSetup((s) => ({ ...s, watermark: w })), "w" + w))}{item("Remove Watermark", () => setSetup((s) => ({ ...s, watermark: "" })), "wn")}</>;
      case "pagecolor": return <>{palette((c) => setSetup((s) => ({ ...s, color: c })))}<button className="wd-mi" onClick={() => { setSetup((s) => ({ ...s, color: "#ffffff" })); close(); }}>No Color</button></>;
      default: return null;
    }
  }

  /* ───── dialoq pəncərələri ───── */
  function Dialogs() {
    const { a, b, desc, num, z } = dv;
    const setA = (v: string) => setDv((d) => ({ ...d, a: v }));
    const setB = (v: string) => setDv((d) => ({ ...d, b: v }));
    const setDesc = (v: boolean) => setDv((d) => ({ ...d, desc: v }));
    const setNum = (v: boolean) => setDv((d) => ({ ...d, num: v }));
    const setZ = (v: number) => setDv((d) => ({ ...d, z: v }));
    const shell = (title: string, body: ReactNode, w = 380) => (
      <div className="wd-dlg" onMouseDown={(e) => { if (e.target === e.currentTarget) setDlg(null); }}>
        <div style={{ width: w }} role="dialog" aria-label={title}>
          <h4>{title}<button className="wd-rbtn" onClick={() => setDlg(null)} aria-label="Bağla"><WIcon name="closex" size={14} /></button></h4>
          <div className="p-4 text-[12px]">{body}</div>
        </div>
      </div>
    );
    switch (dlg) {
      case "replace": return shell("Find and Replace", <>
        <label className="mb-2 flex items-center gap-2"><span className="w-[84px]">Find what:</span><input autoFocus value={a} onChange={(e) => setA(e.target.value)} /></label>
        <label className="mb-4 flex items-center gap-2"><span className="w-[84px]">Replace with:</span><input value={b} onChange={(e) => setB(e.target.value)} /></label>
        <div className="flex flex-wrap justify-end gap-2">
          <button className="wd-pbtn" onClick={() => replaceNext(a, b)} {...tip.bind("r1", ["Replace — Əvəz et", "Seçilmiş tapıntını əvəz edib növbətini tapır."])}>Replace</button>
          <button className="wd-pbtn" onClick={() => { const n = replaceAll(a, b); say(`${n} əvəzləmə edildi`); }} {...tip.bind("r2", ["Replace All — Hamısını əvəz et", "Sənəddəki bütün uyğun sözləri birdən əvəz edir."])}>Replace All</button>
          <button className="wd-pbtn pri" onClick={() => findNext(a)} {...tip.bind("r3", ["Find Next — Növbətini tap", "Növbəti uyğun sözü seçir."])}>Find Next</button>
          <button className="wd-pbtn" onClick={() => setDlg(null)}>Cancel</button>
        </div>
      </>, 440);
      case "sort": return shell("Sort Text", <>
        <p className="mb-2">Sort by: <b>Paragraphs</b></p>
        <label className="mb-1 flex items-center gap-2">Type: <select className="wd-select" value={num ? "n" : "t"} onChange={(e) => setNum(e.target.value === "n")}><option value="t">Text</option><option value="n">Number</option></select></label>
        <label className="flex items-center gap-2"><input type="radio" checked={!desc} onChange={() => setDesc(false)} /> Ascending (A→Z)</label>
        <label className="mb-4 flex items-center gap-2"><input type="radio" checked={desc} onChange={() => setDesc(true)} /> Descending (Z→A)</label>
        <div className="flex justify-end gap-2"><button className="wd-pbtn pri" onClick={() => doSort(desc, num)}>OK</button><button className="wd-pbtn" onClick={() => setDlg(null)}>Cancel</button></div>
      </>);
      case "wordcount": return shell("Word Count", <>
        <table className="mb-4 w-full"><tbody>
          {([["Pages", counts.pages], ["Words", counts.words], ["Characters (no spaces)", counts.charsNs], ["Characters (with spaces)", counts.chars], ["Paragraphs", counts.paras]] as [string, number][]).map(([k, v]) => <tr key={k}><td className="py-0.5">{k}</td><td className="text-right">{v}</td></tr>)}
        </tbody></table>
        <div className="flex justify-end"><button className="wd-pbtn pri" onClick={() => setDlg(null)}>Close</button></div>
      </>, 300);
      case "link": return shell("Insert Hyperlink", <>
        <label className="mb-4 flex items-center gap-2"><span className="w-[60px]">Address:</span><input autoFocus value={a} onChange={(e) => setA(e.target.value)} /></label>
        <div className="flex justify-end gap-2"><button className="wd-pbtn pri" onClick={() => { const u = a.trim(); if (!/^https?:\/\/\S+$/.test(u)) { say("Ünvan https:// ilə başlamalıdır"); return; } setDlg(null); restore(); const r = range(); if (r && !r.collapsed) exec("createLink", u); else insertHTML(`<a href="${u.replace(/"/g, "&quot;")}" target="_blank" rel="noopener">${u.replace(/</g, "&lt;")}</a>&nbsp;`); }}>OK</button><button className="wd-pbtn" onClick={() => setDlg(null)}>Cancel</button></div>
      </>);
      case "zoom": return shell("Zoom", <>
        <div className="mb-3 grid grid-cols-2 gap-1">{[200, 100, 75, 50].map((v) => <label key={v} className="flex items-center gap-2"><input type="radio" checked={z === v} onChange={() => setZ(v)} /> {v}%</label>)}</div>
        <label className="mb-4 flex items-center gap-2">Percent: <input type="number" min={10} max={500} value={z} onChange={(e) => setZ(+e.target.value)} className="w-20 border border-[#7a7a7a] px-1" />%</label>
        <div className="flex justify-end gap-2"><button className="wd-pbtn pri" onClick={() => { setZoom(Math.max(10, Math.min(500, z || 100))); setDlg(null); }}>OK</button><button className="wd-pbtn" onClick={() => setDlg(null)}>Cancel</button></div>
      </>, 300);
      case "rename": return shell("Sənədin adı", <>
        <input autoFocus value={a} onChange={(e) => setA(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { setName(a.trim() || name); setDirty(true); setDlg(null); } }} />
        <div className="mt-4 flex justify-end gap-2"><button className="wd-pbtn pri" onClick={() => { setName(a.trim() || name); setDirty(true); setDlg(null); }}>OK</button><button className="wd-pbtn" onClick={() => setDlg(null)}>Cancel</button></div>
      </>);
      case "fontdlg": return shell("Font", <>
        <p className="mb-3 text-[#555]">Bu pəncərədə Word-də şrift, ölçü, rəng, alt xətt və effektlər birlikdə seçilir. Bu nümunədə həmin əmrlər lentdəki Font qrupundadır.</p>
        <div className="mb-3 rounded border border-[#ddd] p-3 text-center" style={{ fontFamily: fmt.font, fontSize: `${fmt.size}pt` }}>AaBbCcƏəĞğ</div>
        <div className="flex justify-end"><button className="wd-pbtn pri" onClick={() => setDlg(null)}>OK</button></div>
      </>);
      case "paradlg": return shell("Paragraph", <>
        <p className="mb-3 text-[#555]">Abzasın düzləndirilməsi, sol/sağ boşluq, abzasdan əvvəl/sonra məsafə və sətirlərarası interval bu pəncərədə birlikdə seçilir.</p>
        <div className="mb-3 flex flex-wrap gap-2">{["1.0", "1.15", "1.5", "2.0"].map((v) => <button key={v} className="wd-pbtn" onClick={() => { setDlg(null); setLine(v); }}>Line {v}</button>)}</div>
        <div className="flex justify-end"><button className="wd-pbtn pri" onClick={() => setDlg(null)}>OK</button></div>
      </>);
      default: return null;
    }
  }
}

/* cədvəl seçimi: kvadratların üzərinə gələrək ölçü seçilir */
function TableGrid({ onPick }: { onPick: (r: number, c: number) => void }) {
  const [h, setH] = useState<[number, number]>([0, 0]);
  return (
    <div className="p-2">
      <p className="mb-1 text-[12px]">{h[0] ? `${h[1]}x${h[0]} Table` : "Insert Table"}</p>
      <div className="grid grid-cols-10 gap-[2px]" onMouseLeave={() => setH([0, 0])}>
        {Array.from({ length: 80 }, (_, i) => { const r = Math.floor(i / 10) + 1, c = (i % 10) + 1; return (
          <button key={i} aria-label={`${c}x${r}`} className={"h-[14px] w-[14px] border " + (r <= h[0] && c <= h[1] ? "border-[#f29436] bg-[#fce4c4]" : "border-[#bdbdbd] bg-white")} onMouseEnter={() => setH([r, c])} onClick={() => onPick(r, c)} />
        ); })}
      </div>
    </div>
  );
}

/* Navigation paneli: başlıqlar */
function Headings({ root, tick }: { root: React.RefObject<HTMLDivElement | null>; tick: number }) {
  const [list, setList] = useState<{ el: HTMLElement; lvl: number; t: string }[]>([]);
  useEffect(() => { const el = root.current; if (!el) return; setList(Array.from(el.querySelectorAll("h1,h2,h3")).map((h) => ({ el: h as HTMLElement, lvl: +h.tagName[1], t: h.textContent || "" }))); }, [root, tick]);
  if (!list.length) return <p className="px-2 text-[12px] leading-relaxed text-[#666]">Başlıq yoxdur. Mətni seçib Home → Styles bölməsindən <b>Heading 1</b> verin — burada görünəcək.</p>;
  return <>{list.map((h, i) => <button key={i} className="block w-full truncate px-2 py-1 text-left text-[12.5px] hover:bg-[#e5f1fb]" style={{ paddingLeft: 8 + (h.lvl - 1) * 14 }} onClick={() => h.el.scrollIntoView({ behavior: "smooth", block: "center" })}>{h.t || "(boş başlıq)"}</button>)}</>;
}

interface SpeechRec {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: (e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
  onend: () => void; onerror: () => void; start: () => void; stop: () => void;
}
