import { useState, useMemo, useRef, useCallback, useEffect } from "react";
import { AreaChart, Area, LineChart, Line, BarChart, Bar, ComposedChart, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { mergeAppData, reconcileOnLogin } from "./syncMerge";
import { saveBackup, listBackups, clearBackups } from "./backup";
import { getBulkQuotes } from "./bulkQuotes";
import { firebaseEnabled, loginWithGoogle, loginWithApple, loginAnonymously, logoutFirebase, watchAuth, checkRedirectResult, loadCloudData, saveCloudData, saveCloudDataIfUnchanged, watchCloudData, deleteCloudData, updateCloudProfile, aiEnabled, aiGroundedEnabled, askAdvisor, registerWithEmail, loginWithEmail, resetPassword } from "./firebase";
import { LANGUAGES, makeT } from "./i18n";
import { setRuntimeLang, translateText } from "./i18nRuntime";

/* ── 引入所有分拆出去的子頁面與彈窗 ── */
import OverviewPage  from "./pages/Overview";
import WalletPage    from "./pages/Wallet";
import ChartsPage    from "./pages/Charts";
import NotesPage     from "./pages/Notes";
import InvestPage    from "./pages/Invest";
import SettingsPage  from "./pages/Settings";
import GoalsPage     from "./pages/Goals";
import SubsBillsPage from "./pages/SubsBills";
import TxnModals     from "./modals/TxnModals";
import WalletModals  from "./modals/WalletModals";
import StockModals   from "./modals/StockModals";
import DebtModals    from "./modals/DebtModals";
import OtherModals   from "./modals/OtherModals";
import AdvisorPage   from "./pages/AdvisorPage";
import UserGuidePage from "./pages/UserGuidePage";
import AccountPage   from "./pages/AccountPage";
import LanguagePage  from "./pages/LanguagePage";
import ThemePage     from "./pages/ThemePage";
import StrategiesPage from "./pages/StrategiesPage";

/* ── Tokens：6 套主題色票，2026-09 全面重構——每套主題只用一組明確指定的色號，
   彼此之間刻意拉開色相差異，不再共用同一種曖昧的紫／靛藍，也不會看起來大同小異 ── */
const THEMES = {
  dark: {
    // Dark Tech（深色）：極黑灰 + 科技藍
    bg:"#121214", surface:"#18181b", card:"#1e1e22",
    border:"#2a2a2f", borderL:"#3a3a40",
    income:"#ef4444", expense:"#22c55e",
    accent:"#3b82f6", accentL:"#60a5fa", accentD:"#2563eb",
    warn:"#fb923c", teal:"#2dd4bf",
    text:"#f4f4f5", textSub:"#8b8d94", muted:"#64748b", danger:"#ef4444",
    name:"深色", icon:"🌙",
  },
  nordic: {
    // Nordic Minimal（北歐風）：燕麥白 + 冷石灰 + 冰川藍
    bg:"#f8fafc", surface:"#f1f5f9", card:"#ffffff",
    border:"#cbd5e1", borderL:"#94a3b8",
    income:"#c85a4a", expense:"#6b9e64",
    accent:"#475569", accentL:"#64748b", accentD:"#334155",
    warn:"#c9982f", teal:"#0ea5e9",
    text:"#334155", textSub:"#64748b", muted:"#94a3b8", danger:"#c1442e",
    name:"北歐風", icon:"🌲",
  },
  mediterranean: {
    // Mediterranean（地中海風）：陽光米白 + 海洋藍 + 青綠 + 暖黃
    bg:"#fdfbf7", surface:"#fff8ee", card:"#ffffff",
    border:"#e2e8f0", borderL:"#cbd5e1",
    income:"#d8542f", expense:"#7a9a3e",
    accent:"#0284c7", accentL:"#38bdf8", accentD:"#075985",
    warn:"#f59e0b", teal:"#0d9488",
    text:"#402c14", textSub:"#7a5a30", muted:"#c9a568", danger:"#c1442e",
    name:"地中海風", icon:"🌊",
  },
  korean: {
    // Korean Clean（韓式）：奶油白 + 奶茶金 + 柔粉 + 霧灰
    bg:"#fffaf0", surface:"#fff5e6", card:"#ffffff",
    border:"#e7e5e4", borderL:"#a8a29e",
    income:"#f472b6", expense:"#4aa88c",
    accent:"#d97706", accentL:"#f59e0b", accentD:"#b45309",
    warn:"#ca8a04", teal:"#4a9d92",
    text:"#44403c", textSub:"#78716c", muted:"#a8a29e", danger:"#d1476a",
    name:"韓式", icon:"🌸",
  },
  japanese: {
    // Zen Wabi-sabi（日式）：沉穩墨黑 + 抹茶綠 + 枯茶棕
    bg:"#1c1917", surface:"#211d1a", card:"#292420",
    border:"#3a332c", borderL:"#78716c",
    income:"#a02e2e", expense:"#4a6e42",
    accent:"#15803d", accentL:"#22c55e", accentD:"#166534",
    warn:"#b45309", teal:"#356b60",
    text:"#e7e5e4", textSub:"#a8a29e", muted:"#78716c", danger:"#a3372f",
    name:"日式", icon:"🍃",
  },
  american: {
    // American Modern（美式）：率性深藍 + 美式紅 + 藍
    bg:"#0f172a", surface:"#16213b", card:"#1c2841",
    border:"#243352", borderL:"#334155",
    income:"#3b82f6", expense:"#1e7a44",
    accent:"#ef4444", accentL:"#f87171", accentD:"#b91c1c",
    warn:"#c07716", teal:"#3b82f6",
    text:"#ffffff", textSub:"#94a3b8", muted:"#64748b", danger:"#ef4444",
    name:"美式", icon:"🦅",
  },
};
let C = THEMES.dark;
function getC(theme) { return THEMES[theme] || THEMES.dark; }
// 圖表分類色票：拿掉原本混在裡面的紫／靛藍色系，換成彼此色相差異夠大、不撞色的顏色
const PIE = ["#f43f5e","#3b82f6","#4ade80","#fb923c","#06b6d4","#ec4899","#eab308","#14b8a6"];
const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const TODAY = new Date(new Date().getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
/* TODAY 是 App 開啟那一刻算的；手機上 App 常常放在背景好幾天，切回來時日期已經過了，
   「今天」「這個月」、自動記帳、AI 顧問都會停在舊的那天。切回前景發現換日了就重新載入一次 */
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    const now = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (now !== TODAY) window.location.reload();
  });
}
/* 用本地時區組出 YYYY-MM-DD，不要用 toISOString()（那個會轉成 UTC，正時區會把日期往前推一天） */
function toYmd(dt) { return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,"0")}-${String(dt.getDate()).padStart(2,"0")}`; }
/* 生活費預算：2026年先固定用預設值（比較準），從2027年開始才改用近3個月自動學習平均 */
const USE_ADAPTIVE_LIVING_FROM = "2027-01-01";
const useAdaptiveLiving = TODAY >= USE_ADAPTIVE_LIVING_FROM;

/* ── Currency ── */
const DEF_RATES = { TWD:1,USD:32.5,EUR:35.2,JPY:0.22,GBP:41.0,HKD:4.17,SGD:24.1,CNY:4.48,KRW:0.024,AUD:21.0,CAD:23.8,CHF:36.5,MYR:7.3,THB:0.93,VND:0.0013 };
const CUR_SYM = { TWD:"NT$",USD:"$",EUR:"€",JPY:"¥",GBP:"£",HKD:"HK$",SGD:"S$",CNY:"¥",KRW:"₩",AUD:"A$",CAD:"C$",CHF:"CHF",MYR:"RM",THB:"฿",VND:"₫" };
const CUR_NAME = { TWD:"新台幣",USD:"美金",EUR:"歐元",JPY:"日圓",GBP:"英鎊",HKD:"港幣",SGD:"新加坡幣",CNY:"人民幣",KRW:"韓元",AUD:"澳幣",CAD:"加幣",CHF:"瑞士法郎",MYR:"馬幣",THB:"泰銖",VND:"越南盾" };
const ALL_CURS = Object.keys(DEF_RATES);
function toTWD(n, cur, rates) { return n * (rates[cur] || 1); }
/* ── 股票幣別與匯率：美股用美元計價，每筆買賣記下當時的匯率 fxRate（1 美元＝幾台幣），
   台幣成本用買進當時的匯率算，市值用現在的匯率算，兩者的差就是匯率損益。
   舊交易沒記 fxRate 的就用現在的匯率（等於看不到那幾筆的匯率損益，但數字不會錯亂） ── */
function stockCur(s) { return s?.market === "US" ? "USD" : "TWD"; }
function tradeFx(t, s, rates) { return stockCur(s) === "TWD" ? 1 : (+t?.fxRate > 0 ? +t.fxRate : (rates.USD || 1)); }
/* 股票幣別的金額 amt（匯率 fx）換成帳戶 acc 的幣別：台幣帳戶買美股要扣 美元×匯率，美元交割戶就直接扣美元 */
function stockAmtInAcc(amt, cur, fx, acc, rates) {
  const accCur = acc?.cur || "TWD";
  if (accCur === cur) return amt;
  return Math.round(amt * fx / (rates[accCur] || 1) * 100) / 100;
}
/* 賣出損益：美股新紀錄存台幣（pnlCur:"TWD"，含匯率影響），舊紀錄是美元 */
function tradePnlTWD(t, s, rates) { return t.pnlCur === "TWD" ? (t.pnl || 0) : toTWD(t.pnl || 0, stockCur(s), rates); }
function fmt(n, cur = "TWD") {
  const s = CUR_SYM[cur] || cur;
  if (cur === "TWD") return `NT$${Math.round(n).toLocaleString()}`;
  if (["JPY","KRW","VND"].includes(cur)) return `${s}${Math.round(n).toLocaleString()}`;
  return `${s}${Number(n).toLocaleString("en", { maximumFractionDigits: 2 })}`;
}
/* ── 個股每股單價專用格式化：固定顯示到小數點第二位（市價/均成本/成交價都適用）；
   cur 預設 TWD，美股要記得傳 "USD" 進來，不然會一直顯示 NT$ 誤導成台幣 ── */
function fmtPrice(n, cur = "TWD") {
  if (n == null || isNaN(n)) return "—";
  const s = CUR_SYM[cur] || cur;
  return `${s}${Number(n).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/* ── Constants ── */
const CE = { 食物:"🍔",交通:"🚌",家居:"🏠",娛樂:"🎬",訂閱:"📱",薪資:"💰",家教:"📖",零用錢:"🏮",利息:"🏦",股息:"📈",紅包:"🧧",投資收益:"📈",教育:"🎓",醫療:"💊",美容:"💄",帳戶調整:"✨",其他:"📦",其他收入:"💴",往來帳:"🤝",股票:"📈" };
const AT = { cash:"💰",debit:"🏦",investment:"📊",credit:"💳" };
const EMOTIONS = [
  { key:"plan", label:"計畫內", icon:"📋", color:"#4ade80" },
  { key:"fomo", label:"追高/貪婪", icon:"🔥", color:"#f43f5e" },
  { key:"panic", label:"恐慌/殺低", icon:"😰", color:"#f43f5e" },
  { key:"herd", label:"聽消息/從眾", icon:"👥", color:"#f59e0b" },
  { key:"bored", label:"手癢/衝動", icon:"🎲", color:"#f59e0b" },
];
const PASSIVE = ["利息","股息","紅包","投資收益"];
const APP_VER = "2.2";
const LEARN_DATA = [];
const MANUAL_DATA = [];
const DATA_KEY = "finzen_v3";
const VER_KEY = "finzen_ver";

/* ── Default State ── */
const DEF = {
  accs: [
    { id:"a1",name:"現金",   type:"cash",   cur:"TWD",bal:0,vis:true,order:0 },
    { id:"a2",name:"銀行帳戶",type:"debit",  cur:"TWD",bal:0,vis:true,order:1 },
    { id:"c1",name:"信用卡", type:"credit",  cur:"TWD",bal:0,payable:0,limit:100000,vis:true,order:2 },
  ],
  txns:[], debts:[], subs:[], bills:[], stocks:[], pools:[],
  customCE: {}, goals: [], policies: [],
  cats: {
    expense: ["食物","交通","家居","娛樂","訂閱","教育","醫療","美容","保費","其他","往來帳"],
    income:  ["薪資","家教","零用錢","利息","股息","紅包","投資收益","其他收入","往來帳"],
  },
  rates: DEF_RATES,
};

/* ── Storage ── */
function loadData() {
  try {
    const s = localStorage.getItem(DATA_KEY);
    if (!s) return DEF;
    const saved = JSON.parse(s);
    const expCats = saved.cats?.expense || DEF.cats.expense;
    const incCats = saved.cats?.income  || DEF.cats.income;
    if (!expCats.includes("往來帳")) expCats.push("往來帳");
    if (!incCats.includes("往來帳"))  incCats.push("往來帳");
    return { ...DEF, ...saved, rates: { ...DEF_RATES, ...(saved.rates || {}) }, cats: { expense: expCats, income: incCats } };
  } catch { return DEF; }
}
/* 花目標存下來的錢（旅費、買相機…）：舊資料用 #願望兌現 標記，新的會帶 goalId（並標 #目標支出）。
   這些是事先存好的錢，不算進生活費平均、安全水位、50/30/20 等日常開銷統計 */
const isStockPnlTxn = (t) => t.tags === "#股票" && /賣出損益$/.test(t.desc || "");
const isGoalSpendTxn = (t) => !!t.goalId || t.tags === "#願望兌現" || t.tags === "#目標支出";
function saveData(d) { try { localStorage.setItem(DATA_KEY, JSON.stringify(d)); } catch {} }
/* 雲端同步用：有還沒成功上傳的修改時記下帳號 uid；以及這台裝置最後一次跟雲端對齊時，雲端那份的時間戳 */
const CLOUD_DIRTY_KEY = "finzen_cloudDirty";
/* 上次跟雲端對齊時的那一版資料＋雲端時間戳（三方合併的基準），每個帳號各存一份 */
const cloudBaseKey = (uid) => `finzen_cloudBase_${uid}`;
function loadCloudBase(uid) { try { const v = JSON.parse(localStorage.getItem(cloudBaseKey(uid)) || "null"); return v && v.data ? v : { data:null, at:0 }; } catch { return { data:null, at:0 }; } }
function saveCloudBase(uid, data, at) { try { localStorage.setItem(cloudBaseKey(uid), JSON.stringify({ data, at })); } catch {} }
/* 這台裝置上的資料屬於哪個帳號：登入時用來判斷能不能跟雲端合併（別的帳號的資料不能混進來） */
const DATA_OWNER_KEY = "finzen_dataOwner";
/* 同步失敗的原因翻成看得懂的話，不要只顯示「同步失敗」 */
function describeSyncError(e) {
  const code = (e?.code || "").replace(/^firestore\//, "");
  const msg = e?.message || String(e || "");
  if (code === "invalid-argument" && /size|exceed|too large|bytes/i.test(msg)) return "資料太大，超過雲端一份資料 1MB 的上限，存不上去";
  if (code === "invalid-argument") return `資料格式有問題，雲端不接受（${msg}）`;
  if (code === "permission-denied" || code === "unauthenticated") return "沒有寫入權限，可能是登入過期了，登出再登入一次試試";
  if (code === "resource-exhausted") return "超過 Firebase 免費額度，晚一點會自動再試";
  if (code === "unavailable" || code === "deadline-exceeded" || /network|offline|failed to fetch|load failed/i.test(msg)) return "網路連不上，連上後會自動重試";
  return msg || "不明原因";
}
function checkVer() {
  const prev = localStorage.getItem(VER_KEY);
  if (prev !== APP_VER) { localStorage.setItem(VER_KEY, APP_VER); return prev ? "✨ 新功能：計算機 🧮、底部導航改中文、現有持股登錄功能！" : null; }
  return null;
}

/* ── UI Atoms ── */
const getISt = () => ({ background:C.card, border:`1px solid ${C.border}`, color:C.text, borderRadius:10, padding:"9px 12px", fontSize:14, outline:"none", width:"100%", boxSizing:"border-box" });
let iSt = getISt();
let themeMode = "dark";
function Card({ children, style = {} }) { return <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:16,...style }}>{children}</div>; }
function SH({ title, right }) {
  return <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"0 4px",marginBottom:8 }}>
    <span style={{ fontSize:11,fontWeight:900,letterSpacing:"0.1em",textTransform:"uppercase",color:C.muted }}>{title}</span>
    {right && <span style={{ fontSize:12,fontWeight:700,color:C.accentL }}>{right}</span>}
  </div>;
}
function Bdg({ children, color = C.accent }) { return <span style={{ fontSize:11,padding:"2px 7px",borderRadius:999,fontWeight:700,background:`${color}22`,color,border:`1px solid ${color}44` }}>{children}</span>; }
function Sheet({ title, onClose, children }) {
  return <div style={{ position:"fixed",inset:0,zIndex:50,display:"flex",alignItems:"flex-end",justifyContent:"center",background:"rgba(0,0,0,0.85)",backdropFilter:"blur(12px)" }}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div style={{ width:"100%",maxWidth:420,background:C.surface,border:`1px solid ${C.borderL}`,borderRadius:"24px 24px 0 0",padding:"24px 20px 40px",maxHeight:"92dvh",overflowY:"auto" }}>
      <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20 }}>
        <h3 style={{ fontWeight:900,fontSize:16,color:C.text,margin:0 }}>{title}</h3>
        <button onClick={onClose} style={{ width:32,height:32,borderRadius:10,background:C.card,border:"none",cursor:"pointer",color:C.textSub,fontSize:18 }}>✕</button>
      </div>
      {children}
    </div>
  </div>;
}
function Fld({ label, children }) { return <div style={{ marginBottom:12 }}><label style={{ display:"block",fontSize:11,fontWeight:700,color:C.textSub,marginBottom:6 }}>{label}</label>{children}</div>; }
function Inp({ label, ...p }) { return <Fld label={label}><input {...p} style={iSt} /></Fld>; }
function Sl({ label, children, ...p }) { return <Fld label={label}><select {...p} style={iSt}>{children}</select></Fld>; }
function Btn({ children, onClick, v = "primary", sz = "md", style = {}, disabled = false }) {
  const bg = v === "primary" ? C.accent : v === "danger" ? "#ef444428" : v === "warn" ? `${C.warn}28` : v === "teal" ? `${C.teal}28` : C.card;
  const col = v === "primary" ? "#fff" : v === "danger" ? C.danger : v === "warn" ? C.warn : v === "teal" ? C.teal : C.text;
  const br = v === "primary" ? "transparent" : v === "danger" ? `${C.danger}66` : v === "warn" ? `${C.warn}66` : v === "teal" ? `${C.teal}66` : C.border;
  return <button onClick={disabled ? undefined : onClick} disabled={disabled} style={{ padding:sz === "sm" ? "6px 14px" : "10px 16px",fontSize:sz === "sm" ? 12 : 14,background:bg,border:`1px solid ${br}`,color:col,borderRadius:12,fontWeight:700,cursor:disabled?"default":"pointer",opacity:disabled?0.45:1,...style }}>{children}</button>;
}
function TP({ active, color, onClick, children }) {
  return <button onClick={onClick} style={{ flex:1,padding:"10px 4px",borderRadius:12,fontSize:14,fontWeight:700,background:active ? `${color}28` : C.card,color:active ? color : C.muted,border:`1px solid ${active ? color : C.border}`,cursor:"pointer" }}>{children}</button>;
}
/* ── 資訊提示按鈕 ── */
function InfoBtn({ msg }) {
  const [show, setShow] = useState(false);
  return (
    <span style={{ position:"relative", display:"inline-block" }}>
      <button onClick={e => { e.stopPropagation(); setShow(p=>!p); }} style={{ width:18, height:18, borderRadius:"50%", background:`${C.accent}33`, border:`1px solid ${C.accent}66`, color:C.accentL, fontSize:11, fontWeight:900, cursor:"pointer", display:"inline-flex", alignItems:"center", justifyContent:"center", lineHeight:1, marginLeft:4, flexShrink:0 }}>i</button>
      {show && <>
        <div style={{ position:"fixed", inset:0, zIndex:199 }} onClick={() => setShow(false)} />
        <div style={{ position:"absolute", left:"50%", transform:"translateX(-50%)", top:"calc(100% + 6px)", zIndex:200, background:C.card, border:`1px solid ${C.borderL}`, borderRadius:12, padding:"12px 14px", fontSize:12, color:C.text, lineHeight:1.7, width:240, boxShadow:`0 8px 32px rgba(0,0,0,0.5)` }}>
          {msg}
          <div style={{ position:"absolute", top:-6, left:"50%", width:10, height:10, background:C.card, border:`1px solid ${C.borderL}`, borderBottom:"none", borderRight:"none", transform:"translateX(-50%) rotate(45deg)" }} />
        </div>
      </>}
    </span >
  );
}

function ConfirmDialog({ msg, onOk, onCancel, okLabel }) {
  const label = okLabel || "確認刪除";
  const isDanger = !okLabel || /刪除|清除|清空|移除/.test(label);
  return (
    <div style={{ position:"fixed",inset:0,zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",background:"rgba(0,0,0,0.7)",backdropFilter:"blur(8px)" }}>
      <div style={{ background:C.surface,border:`1px solid ${C.borderL}`,borderRadius:20,padding:"28px 24px",maxWidth:320,width:"90%",textAlign:"center" }}>
        <div style={{ fontSize:15,fontWeight:700,color:C.text,marginBottom:24,lineHeight:1.5 }}>{msg}</div>
        <div style={{ display:"flex",gap:10 }}>
          <button onClick={onCancel} style={{ flex:1,padding:"11px",borderRadius:12,background:C.card,border:`1px solid ${C.border}`,color:C.text,fontWeight:700,fontSize:14,cursor:"pointer" }}>取消</button>
          <button onClick={onOk} style={{ flex:1,padding:"11px",borderRadius:12,background:isDanger?C.danger:C.accent,border:"none",color:"#fff",fontWeight:900,fontSize:14,cursor:"pointer" }}>{label}</button>
        </div>
      </div>
    </div>
  );
}

/* ── CalcInp：支援 + - * / 快速心算的金額輸入框 ── */
function CalcInp({ label, value, onChange }) {
  const [raw, setRaw] = useState(value || "");
  useEffect(() => { setRaw(value || ""); }, [value]);
  const evaluate = (expr) => {
    if (!/^[0-9+\-*/.\s]+$/.test(expr)) return null;
    try { const r = Function(`"use strict";return (${expr})`)(); return isFinite(r) ? r : null; } catch { return null; }
  };
  const commit = () => {
    const r = evaluate(raw);
    if (r != null) { setRaw(String(r)); onChange(String(r)); } else onChange(raw);
  };
  return <Fld label={label}>
    <input value={raw} inputMode="decimal" placeholder="0 或 100+50"
      onChange={e => setRaw(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === "Enter") { commit(); e.target.blur(); } }}
      style={iSt} />
  </Fld>;
}

/* ── AutoInput：帶歷史紀錄下拉建議的輸入框 ── */
function AutoInput({ label, value, onChange, placeholder, history = [] }) {
  const [focus, setFocus] = useState(false);
  const filtered = (history || []).filter(h => !value || h.toLowerCase().includes(String(value).toLowerCase())).slice(0, 6);
  return <Fld label={label}>
    <div style={{ position:"relative" }}>
      <input value={value || ""} placeholder={placeholder} style={iSt}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocus(true)}
        onBlur={() => setTimeout(() => setFocus(false), 150)} />
      {focus && filtered.length > 0 && <div style={{ position:"absolute", top:"100%", left:0, right:0, zIndex:60, marginTop:4, background:C.card, border:`1px solid ${C.borderL}`, borderRadius:10, overflow:"hidden", boxShadow:"0 8px 24px rgba(0,0,0,0.4)" }}>
        {filtered.map((h,i) => <div key={i} onMouseDown={() => { onChange(h); setFocus(false); }} style={{ padding:"9px 12px", fontSize:13, color:C.text, cursor:"pointer", borderTop:i>0?`1px solid ${C.border}`:"none" }}>{h}</div>)}
      </div>}
    </div>
  </Fld>;
}

/* ── DatePicker：簡易日期區間選擇（月份快捷 + 自訂區間）── */
function DatePicker({ value, onChange, onClose }) {
  const [s, setS] = useState(value?.s || TODAY);
  const [e, setE] = useState(value?.e || TODAY);
  const quick = (months) => {
    const end = new Date(TODAY + "T00:00:00"), start = new Date(end);
    start.setMonth(start.getMonth() - months + 1); start.setDate(1);
    const ns = toYmd(start), ne = toYmd(end);
    setS(ns); setE(ne);
    onChange({ s:ns, e:ne });
    onClose();
  };
  const pickDate = (which, val) => {
    if (which === "s") { setS(val); if (val && e && val <= e) onChange({ s:val, e }); }
    else { setE(val); if (s && val && s <= val) onChange({ s, e:val }); }
  };
  return <div style={{ position:"fixed", inset:0, zIndex:120, display:"flex", alignItems:"flex-end", justifyContent:"center", background:"rgba(0,0,0,0.75)" }} onClick={ev => { if (ev.target === ev.currentTarget) onClose(); }}>
    <div style={{ width:"100%", maxWidth:420, maxHeight:"85dvh", overflowY:"auto", background:C.surface, borderRadius:"20px 20px 0 0", padding:20, paddingBottom:"calc(20px + env(safe-area-inset-bottom,0px))" }}>
      <div style={{ fontWeight:900, fontSize:15, color:C.text, marginBottom:14 }}>選擇區間</div>
      <div style={{ display:"flex", gap:6, marginBottom:14, flexWrap:"wrap" }}>
        {[{l:"本月",m:1},{l:"近3月",m:3},{l:"近6月",m:6},{l:"近12月",m:12}].map(o => <button key={o.l} onClick={() => quick(o.m)} style={{ padding:"6px 12px", borderRadius:10, background:C.card, border:`1px solid ${C.border}`, color:C.textSub, fontSize:12, fontWeight:700, cursor:"pointer" }}>{o.l}</button>)}
      </div>
      <div style={{ fontSize:11, color:C.muted, marginBottom:8 }}>手動選日期，兩邊都選好就會直接套用</div>
      <div style={{ display:"flex", gap:8, marginBottom:16 }}>
        <div style={{ flex:1 }}><label style={{ fontSize:11, color:C.textSub, display:"block", marginBottom:4 }}>起</label><input type="date" value={s} onChange={ev => pickDate("s", ev.target.value)} style={{ ...iSt, colorScheme:themeMode==="dark"?"dark":"light" }} /></div>
        <div style={{ flex:1 }}><label style={{ fontSize:11, color:C.textSub, display:"block", marginBottom:4 }}>迄</label><input type="date" value={e} onChange={ev => pickDate("e", ev.target.value)} style={{ ...iSt, colorScheme:themeMode==="dark"?"dark":"light" }} /></div>
      </div>
      <div style={{ display:"flex", gap:8 }}>
        <button onClick={() => { onChange({ s, e }); onClose(); }} style={{ flex:1, padding:12, borderRadius:12, background:C.accent, color:"#fff", border:"none", fontWeight:900, cursor:"pointer" }}>確定</button>
        <button onClick={onClose} style={{ padding:"12px 20px", borderRadius:12, background:C.card, color:C.text, border:`1px solid ${C.border}`, fontWeight:700, cursor:"pointer" }}>取消</button>
      </div>
    </div>
  </div>;
}

/* ── CatPicker：分類選擇（含新增分類）── */
function CatPicker({ value, onChange, cats, ce, onAddCat }) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState("📦");
  const [showEP, setShowEP] = useState(false);
  return <Fld label="分類">
    <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:6 }}>
      {cats.map(cat => <button key={cat} type="button" onClick={() => onChange(cat)} style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:2, padding:8, borderRadius:10, background:value===cat?`${C.accent}30`:C.card, border:`1px solid ${value===cat?C.accent:C.border}`, cursor:"pointer" }}>
        <span style={{ fontSize:20 }}>{ce[cat]||"📦"}</span>
        <span style={{ fontSize:11, color:value===cat?C.accentL:C.textSub }}>{cat.length>3?cat.slice(0,3)+"…":cat}</span>
      </button>)}
      <button type="button" onClick={() => setAdding(p=>!p)} style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:2, padding:8, borderRadius:10, background:C.card, border:`1px dashed ${C.accent}`, cursor:"pointer" }}>
        <span style={{ fontSize:20 }}>➕</span><span style={{ fontSize:11, color:C.accentL }}>新增</span>
      </button>
    </div>
    {adding && <div style={{ marginTop:8, padding:10, borderRadius:10, background:`${C.accent}10`, border:`1px solid ${C.accent}33`, display:"flex", gap:8, alignItems:"center" }}>
      <button type="button" onClick={() => setShowEP(true)} style={{ width:36, height:36, borderRadius:10, background:C.card, border:`2px solid ${C.accent}`, fontSize:18, cursor:"pointer", flexShrink:0 }}>{newEmoji}</button>
      <input value={newName} onChange={ev => setNewName(ev.target.value)} placeholder="新分類名稱" style={{ ...iSt, flex:1 }} />
      <button type="button" onClick={() => { if (!newName.trim()) return; onAddCat(newName.trim(), newEmoji); onChange(newName.trim()); setNewName(""); setNewEmoji("📦"); setAdding(false); }} style={{ padding:"8px 12px", borderRadius:10, background:C.accent, color:"#fff", border:"none", fontWeight:700, cursor:"pointer", flexShrink:0 }}>加入</button>
      {showEP && <EmojiPicker onSelect={em => { setNewEmoji(em); setShowEP(false); }} onClose={() => setShowEP(false)} />}
    </div>}
  </Fld>;
}

/* ── EmojiPicker：簡易表情符號選擇面板 ── */
const EMOJI_SET = [
  "🍔","🍜","🍕","🍣","🍱","🍰","🍩","🍞","🥗","🍺","🍷","☕","🧋","🍳",
  "🚌","🚗","🚕","🚲","🛵","🚄","🚇","✈️","⛽","🅿️",
  "🏠","🏡","🛋️","🛏️","🚿","🔌","💡","🧹","🔧","🪑",
  "🎬","🎮","🎵","🎤","🎨","🎭","🎳","🎲","📺","🎸",
  "📱","💻","⌚","📷","🎧","🖨️","🔋","💾",
  "🎓","📖","✏️","📚","🧮","🖊️",
  "💊","🏥","🩺","💉","🦷","🧴",
  "💄","💅","💇","🧖","👗","🕶️",
  "🏦","💰","💳","📈","📉","🧧","💸","🪙",
  "🛡️","🎯","🧧","🏮","✨","📦","🎁",
  "🐶","🐱","🐾","🐟",
  "⚽","🏀","🎾","🏊","🚴","🏋️",
  "👕","👖","👟","🧥","👜","🧢",
  "✈️","🧳","🗺️","⛱️","🏕️","🚢",
  "👶","🧸","🍼","🎀",
  "🐾","🌱","🎄","🎉","💍","⚕️",
];
function EmojiPicker({ onSelect, onClose }) {
  return <div style={{ position:"fixed", inset:0, zIndex:210, display:"flex", alignItems:"flex-end", justifyContent:"center", background:"rgba(0,0,0,0.7)" }} onClick={ev => { if (ev.target === ev.currentTarget) onClose(); }}>
    <div style={{ width:"100%", maxWidth:420, background:C.surface, borderRadius:"20px 20px 0 0", padding:20, maxHeight:"60dvh", overflowY:"auto" }}>
      <div style={{ fontWeight:900, fontSize:14, color:C.text, marginBottom:12 }}>選擇圖示</div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:8 }}>
        {EMOJI_SET.map(em => <button key={em} onClick={() => onSelect(em)} style={{ fontSize:22, padding:8, borderRadius:10, background:C.card, border:`1px solid ${C.border}`, cursor:"pointer" }}>{em}</button>)}
      </div>
    </div>
  </div>;
}
/* ── guessEmoji：依名稱關鍵字猜測合適的表情符號 ── */
function guessEmoji(name) {
  const s = (name || "").toLowerCase();
  const table = [
    [["food","餐","飯","食","吃"], "🍔"], [["coffee","咖啡"], "☕"], [["car","車","交通","捷運","公車"], "🚌"],
    [["house","房","租","水電"], "🏠"], [["movie","電影","娛樂","遊戲"], "🎬"], [["sub","訂閱"], "📱"],
    [["health","醫","藥"], "💊"], [["beauty","美","妝"], "💄"], [["edu","學","課"], "🎓"],
    [["salary","薪"], "💰"], [["gift","紅包","禮"], "🧧"], [["stock","股","投資"], "📈"],
  ];
  for (const [keys, emoji] of table) if (keys.some(k => s.includes(k))) return emoji;
  return "📦";
}

/* ── SwipeRow：左滑顯示編輯/刪除按鈕，點擊內容觸發 onClick ── */
function SwipeRow({ children, onDelete, onEdit, onClick }) {
  const [dx, setDx] = useState(0);
  const startX = useRef(0);
  const dragging = useRef(false);
  const ACT_W = (onEdit ? 56 : 0) + (onDelete ? 56 : 0);
  const onStart = (clientX) => { startX.current = clientX; dragging.current = true; };
  const onMove = (clientX) => {
    if (!dragging.current) return;
    const diff = clientX - startX.current;
    setDx(Math.max(-ACT_W, Math.min(0, diff)));
  };
  const onEnd = () => {
    dragging.current = false;
    setDx(prev => (prev < -ACT_W / 2 ? -ACT_W : 0));
  };
  return (
    <div style={{ position:"relative", overflow:"hidden" }}>
      {ACT_W > 0 && <div style={{ position:"absolute", top:0, right:0, bottom:0, display:"flex" }}>
        {onEdit && <button onClick={() => { setDx(0); onEdit(); }} style={{ width:56, background:C.warn, border:"none", color:"#fff", fontSize:18, cursor:"pointer" }}>✏️</button>}
        {onDelete && <button onClick={() => { setDx(0); onDelete(); }} style={{ width:56, background:C.danger, border:"none", color:"#fff", fontSize:18, cursor:"pointer" }}>🗑</button>}
      </div>}
      <div
        onClick={() => { if (dx === 0 && onClick) onClick(); }}
        onTouchStart={e => onStart(e.touches[0].clientX)}
        onTouchMove={e => onMove(e.touches[0].clientX)}
        onTouchEnd={onEnd}
        onMouseDown={e => onStart(e.clientX)}
        onMouseMove={e => { if (dragging.current) onMove(e.clientX); }}
        onMouseUp={onEnd}
        onMouseLeave={() => { if (dragging.current) onEnd(); }}
        style={{ position:"relative", background:C.bg, transform:`translateX(${dx}px)`, transition: dragging.current ? "none" : "transform .2s", cursor:onClick?"pointer":"default", touchAction: ACT_W > 0 ? "pan-y" : "auto" }}>
        {children}
      </div>
    </div>
  );
}

/* ── StockPriceChart：股價區間走勢圖，附 1日/5日/1月/3月/6月/1年 切換 ── */
/* ── 股價走勢圖：直接嵌入 TradingView 官方免費小工具，不用再自己抓資料、不用再靠不穩定的代理伺服器——
   人家自己的即時資料、自己的圖表引擎，功能（技術指標、畫線工具、多種圖表型態）比我們自己刻的完整非常多 ── */
/* ── 股價走勢圖：美股用 TradingView 官方免費小工具（資料完整、功能豐富）；
   台股改回讀我們自己後端排程產生的 stock_history.json 自己畫——
   查證過，TradingView 的「免費嵌入式小工具」不支援台灣證交所資料（即使該股票在 tradingview.com 網站本身查得到），
   這是他們資料授權的限制，不是代號打錯，所以台股沒辦法用同一招 ── */
function StockPriceChart({ ticker, market, theme = "dark" }) {
  if (market !== "TW") {
    const tvSymbol = ticker.toUpperCase();
    const tvTheme = theme === "dark" ? "dark" : "light";
    const src = `https://www.tradingview.com/widgetembed/?symbol=${encodeURIComponent(tvSymbol)}` +
      `&interval=D&hidesidetoolbar=1&hidetoptoolbar=0&symboledit=0&saveimage=0` +
      `&toolbarbg=f1f3f6&studies=%5B%22MASimple%40tv-basicstudies%22%5D&theme=${tvTheme}&style=1&timezone=Asia%2FTaipei` +
      `&withdateranges=1&hideideas=1&locale=zh_TW`;
    return (
      <div style={{ borderRadius:12, overflow:"hidden", border:`1px solid ${C.border}` }}>
        <iframe key={tvSymbol} src={src} title={`${tvSymbol} 走勢圖`} style={{ width:"100%", height:360, border:"none", display:"block" }} loading="lazy" />
      </div>
    );
  }
  return <TWStockChart ticker={ticker} />;
}

/* ── K線蠟燭圖自訂繪製：Recharts 沒有內建 K 線，用 Bar 的 shape 屬性手動畫（影線 + 實體），
   dataKey 給 [low, high] 這個範圍，Recharts 會算好對應的 y/height，我們再用 payload 裡的開高低收畫出精確位置 ── */
function CandleShape(props) {
  const { x, y, width, height, payload } = props;
  const { o, h, l, c } = payload;
  if (o == null || h == null || l == null || c == null || h === l) return null;
  const isUp = c >= o;
  const color = isUp ? C.income : C.expense;
  const scale = height / (h - l);
  const yFor = (val) => y + (h - val) * scale;
  const bodyTop = yFor(Math.max(o, c));
  const bodyBottom = yFor(Math.min(o, c));
  const bodyHeight = Math.max(1, bodyBottom - bodyTop);
  const cx = x + width / 2;
  const bodyWidth = Math.max(2, width * 0.6);
  return (
    <g>
      <line x1={cx} y1={y} x2={cx} y2={y + height} stroke={color} strokeWidth={1} />
      <rect x={cx - bodyWidth / 2} y={bodyTop} width={bodyWidth} height={bodyHeight} fill={color} />
    </g>
  );
}

function TWStockChart({ ticker }) {
  const [range, setRange] = useState("3mo");
  const [kline, setKline] = useState(false);
  const [raw, setRaw] = useState(null); // null=讀取中；{daily:[], intraday:[]}=已載入
  useEffect(() => {
    let cancelled = false;
    setRaw(null);
    (async () => {
      try {
        const base = window.location.origin + window.location.pathname.replace(/\/[^/]*$/, "/");
        const res = await fetch(`${base}stock_history.json?t=${Date.now()}`, { signal:AbortSignal.timeout(4000) });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!cancelled) setRaw(data[ticker] || { daily:[], intraday:[] });
      } catch { if (!cancelled) setRaw({ daily:[], intraday:[] }); }
    })();
    return () => { cancelled = true; };
  }, [ticker]);

  const opts = [
    { key:"1d", label:"1日" }, { key:"5d", label:"5日" },
    { key:"1mo", label:"1月", days:31 }, { key:"3mo", label:"3月", days:93 },
    { key:"6mo", label:"6月", days:186 }, { key:"1y", label:"1年", days:366 },
    { key:"2y", label:"2年", days:731 }, { key:"5y", label:"5年", days:1827 },
  ];
  const isIntraday = range === "1d" || range === "5d";

  // 均線只算一次、快取起來——用滑動窗口加總（每筆只加一次、減一次），不是每個點都重新整段加總，
  // 這樣 5 年資料（上千筆）也是瞬間算完，不會因為切換週期/K線就整個重算一輪、卡在那裡
  const dailyWithMa = useMemo(() => {
    const src = raw?.daily || [];
    let sum5 = 0, sum20 = 0, sum60 = 0;
    return src.map((x, i) => {
      sum5 += x.c; if (i >= 5) sum5 -= src[i-5].c;
      sum20 += x.c; if (i >= 20) sum20 -= src[i-20].c;
      sum60 += x.c; if (i >= 60) sum60 -= src[i-60].c;
      const ma5 = i >= 4 ? sum5 / 5 : null;
      const ma20 = i >= 19 ? sum20 / 20 : null;
      const ma60 = i >= 59 ? sum60 / 60 : null;
      return { t:x.t, o:x.o??x.c, h:x.h??x.c, l:x.l??x.c, c:x.c, v:x.v||0, ma5, ma20, ma60 };
    });
  }, [raw]);
  const intradayPlain = useMemo(() => (raw?.intraday || []).map(x => ({ t:x.t, o:x.o??x.c, h:x.h??x.c, l:x.l??x.c, c:x.c, v:x.v||0, ma5:null, ma20:null, ma60:null })), [raw]);

  const sliced = useMemo(() => {
    const source = isIntraday ? intradayPlain : dailyWithMa;
    let windowed = source;
    if (range === "1d") {
      // intraday 存了近5天分鐘線，1日只取最後一個交易日那天的部分
      const lastDay = source.length ? new Date(source[source.length-1].t * 1000).toDateString() : null;
      windowed = source.filter(x => new Date(x.t * 1000).toDateString() === lastDay);
    } else if (range !== "5d") {
      const days = opts.find(o => o.key === range)?.days || 93;
      const cutoff = Date.now()/1000 - days*86400;
      windowed = source.filter(x => x.t >= cutoff);
    }
    const first = windowed[0]?.c;
    return windowed.map(x => ({
      label: isIntraday ? new Date(x.t*1000).toLocaleTimeString("zh-TW", { hour:"2-digit", minute:"2-digit" }) : new Date(x.t*1000).toISOString().slice(5,10),
      o:x.o, h:x.h, l:x.l, c:x.c,
      close: x.c,
      range: [x.l, x.h],
      pct: first ? Number((((x.c - first) / first) * 100).toFixed(2)) : 0,
      vol: x.v,
      ma5: x.ma5 != null ? Number(x.ma5.toFixed(2)) : null,
      ma20: x.ma20 != null ? Number(x.ma20.toFixed(2)) : null,
      ma60: x.ma60 != null ? Number(x.ma60.toFixed(2)) : null,
    }));
  }, [dailyWithMa, intradayPlain, isIntraday, range]);
  const first = sliced[0]?.close;
  const last = sliced[sliced.length-1]?.close;
  const chgPct = (first && last) ? ((last-first)/first*100) : null;
  const color = chgPct == null ? C.muted : chgPct >= 0 ? C.income : C.expense;
  const hasMa = sliced.some(x => x.ma60 != null);
  const hasVol = sliced.some(x => x.vol > 0);
  const gradId = `twGrad_${ticker}_${range}`;

  return (
    <div>
      <div style={{ display:"flex", gap:4, marginBottom:10, overflowX:"auto" }}>
        {opts.map(o => <button key={o.key} onClick={() => setRange(o.key)} style={{ flex:"0 0 auto", padding:"5px 10px", borderRadius:8, fontSize:11, fontWeight:700, background:range===o.key?C.accent:C.card, color:range===o.key?"#fff":C.muted, border:"none", cursor:"pointer" }}>{o.label}</button>)}
        <button onClick={() => setKline(p => !p)} style={{ flex:"0 0 auto", padding:"5px 10px", borderRadius:8, fontSize:11, fontWeight:700, background:kline?C.warn:C.card, color:kline?"#fff":C.muted, border:"none", cursor:"pointer" }}>K線</button>
      </div>
      {raw === null ? (
        <div style={{ height:150, display:"flex", alignItems:"center", justifyContent:"center", color:C.muted, fontSize:12 }}>讀取中…</div>
      ) : sliced.length > 1 ? (
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:6, flexWrap:"wrap" }}>
            <div style={{ fontWeight:900, fontSize:16, color }}>{chgPct != null ? `${chgPct>=0?"+":""}${chgPct.toFixed(2)}%` : "—"}</div>
            {hasMa && <>
              <div style={{ display:"flex", alignItems:"center", gap:4, fontSize:10, color:C.accentL }}><span style={{ width:10, height:2, background:C.accentL, display:"inline-block" }} />MA5</div>
              <div style={{ display:"flex", alignItems:"center", gap:4, fontSize:10, color:C.teal }}><span style={{ width:10, height:2, background:C.teal, display:"inline-block" }} />MA20</div>
              <div style={{ display:"flex", alignItems:"center", gap:4, fontSize:10, color:C.warn }}><span style={{ width:10, height:2, background:C.warn, display:"inline-block" }} />MA60</div>
            </>}
          </div>
          <ResponsiveContainer width="100%" height={150}>
            <ComposedChart data={sliced} margin={{ top:5, right:0, bottom:4, left:0 }}>
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={color} stopOpacity={0.45} />
                  <stop offset="95%" stopColor={color} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis dataKey="label" tick={{ fill:C.muted, fontSize:9 }} axisLine={false} tickLine={false} interval={Math.ceil(sliced.length/5)} dy={4} />
              <YAxis yAxisId="price" hide domain={["auto","auto"]} />
              <YAxis yAxisId="pct" orientation="right" tick={{ fill:C.muted, fontSize:9 }} axisLine={false} tickLine={false} tickFormatter={v=>`${v>0?"+":""}${v}%`} width={40} />
              <Tooltip contentStyle={{ background:C.card, border:`1px solid ${C.border}`, borderRadius:8, fontSize:11 }} formatter={(v,name,entry)=>{
                if (name==="close") return [Number(v).toFixed(2), translateText("價格")];
                if (name==="ma5") return [Number(v).toFixed(2), "MA5"];
                if (name==="ma20") return [Number(v).toFixed(2), "MA20"];
                if (name==="ma60") return [Number(v).toFixed(2), "MA60"];
                if (name==="range") { const p = entry?.payload; return [p ? translateText(`開${p.o} 高${p.h} 低${p.l} 收${p.c}`) : "", translateText("K線")]; }
                return [v, name];
              }} />
              {kline ? (
                <Bar yAxisId="price" dataKey="range" shape={CandleShape} />
              ) : (
                <Area yAxisId="price" type="monotone" dataKey="close" stroke={color} strokeWidth={2} fill={`url(#${gradId})`} dot={false} />
              )}
              {hasMa && <Line yAxisId="price" type="linear" dataKey="ma5" stroke={C.accentL} strokeWidth={1.2} dot={false} connectNulls />}
              {hasMa && <Line yAxisId="price" type="linear" dataKey="ma20" stroke={C.teal} strokeWidth={1.2} dot={false} connectNulls />}
              {hasMa && <Line yAxisId="price" type="linear" dataKey="ma60" stroke={C.warn} strokeWidth={1.5} strokeDasharray="4 3" dot={false} connectNulls />}
              <Line yAxisId="pct" type="monotone" dataKey="pct" stroke="transparent" dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
          {hasVol && (
            <ResponsiveContainer width="100%" height={40}>
              <BarChart data={sliced} margin={{ top:0, right:0, bottom:0, left:0 }}>
                <Bar dataKey="vol" fill={C.textSub} opacity={0.5} />
              </BarChart>
            </ResponsiveContainer>
          )}
          <div style={{ fontSize:10, color:C.muted, marginTop:6, textAlign:"right" }}>資料來源：後端排程（非即時）</div>
        </div>
      ) : (
        <div style={{ height:150, display:"flex", alignItems:"center", justifyContent:"center", color:C.muted, fontSize:12 }}>這支股票目前沒有走勢圖資料（可能不在追蹤清單裡）</div>
      )}
    </div>
  );
}
const RANGE_OPTS_STATIC = [
  { key:"1d", label:"1日" }, { key:"5d", label:"5日" }, { key:"1mo", label:"1月" },
  { key:"3mo", label:"3月" }, { key:"6mo", label:"6月" }, { key:"1y", label:"1年" },
];

const pnlColor = (val, C) => val > 0 ? C.income : val < 0 ? C.expense : C.textSub;

/* ══════════════════════════════════════════════════════
   MAIN APP
══════════════════════════════════════════════════════ */
export default function App() {
  const [d, setD] = useState(loadData);
  const [updateMsg, setUpdateMsg] = useState(() => checkVer());

  /* ── 雲端同步（Firebase，選用）：本機 localStorage 永遠是主要儲存，登入後額外把資料備份/同步到雲端 ── */
  const [cloudUser, setCloudUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(firebaseEnabled);
  const [syncStatus, setSyncStatus] = useState("idle"); // idle | pending | synced | error | offline
  const [syncError, setSyncError] = useState(""); // 最近一次同步失敗的原因（看得懂的版本）
  /* 打開 App 時雲端資料還沒讀完，先不讓人記帳（不然記的會被讀回來的雲端資料蓋掉）；
     但網路很差時不能一直卡著，等超過 10 秒就放行，之後讀到雲端時會合併，不會蓋掉 */
  const [loadSlow, setLoadSlow] = useState(false);
  useEffect(() => {
    if (!authLoading) return;
    const t = setTimeout(() => setLoadSlow(true), 10000);
    return () => clearTimeout(t);
  }, [authLoading]);
  /* 本機資料要被雲端換掉或合併之前，先存一份到 IndexedDB 備份；
     別台裝置同步過來這種常常發生的情況，10 分鐘最多備份一次，不然 3 份很快就被洗掉 */
  const lastBackupRef = useRef(0);
  const backupLocal = (reason, throttle) => {
    if (throttle && Date.now() - lastBackupRef.current < 10 * 60 * 1000) return;
    lastBackupRef.current = Date.now();
    saveBackup(dRef.current, reason);
  };
  const uidRef = useRef(null);
  const dRef = useRef(d);
  useEffect(() => { dRef.current = d; }, [d]);
  /* 雲端同步。曾經掉資料的兩個原因與對應做法：
     A. 改完要等一段時間才上傳，期間關掉 App 就沒傳上去，下次打開又被雲端舊資料蓋掉
        → 有沒傳的修改就記「髒」標記；切背景／關頁面／登出時立刻上傳；下次登入看到髒標記就合併，不直接蓋掉
     B. 兩台裝置都開著時，資料比較舊的那台一有變動（連自動更新股價都算），就把整包舊資料傳上去，蓋掉另一台剛記的
        → 上傳時用 transaction 確認雲端還是上次同步那一版，被別台改過就先「三方合併」（syncMerge.js）再上傳；
          另外即時監聽雲端，別台一存檔，開著的這台馬上更新 */
  const syncTimerRef = useRef(null);
  const pendingSyncRef = useRef(false); // 有沒有還沒成功上傳的修改（要傳的永遠是最新的 dRef.current）
  const syncingRef = useRef(false);
  const baseRef = useRef({ data:null, at:0 });
  const cloudUnsubRef = useRef(null);
  const flushCloudSyncRef = useRef(null);
  const setBase = (uid, data, at) => { baseRef.current = { data, at }; saveCloudBase(uid, data, at); };
  const applyLocal = (data) => { dRef.current = data; setD(data); saveData(data); };
  const flushCloudSync = useCallback(async () => {
    if (syncTimerRef.current) { clearTimeout(syncTimerRef.current); syncTimerRef.current = null; }
    const uid = uidRef.current;
    if (!uid || !pendingSyncRef.current) return;
    if (syncingRef.current) { syncTimerRef.current = setTimeout(() => flushCloudSyncRef.current(), 500); return; } // 上一次還在傳，等它傳完再傳
    syncingRef.current = true;
    pendingSyncRef.current = false;
    try {
      for (let attempt = 0; ; attempt++) {
        const toSave = dRef.current;
        const res = await saveCloudDataIfUnchanged(uid, toSave, baseRef.current.at);
        if (res.ok) { setBase(uid, toSave, res.updatedAt); break; }
        // 雲端被別台裝置改過：拿上次同步的版本當基準，把兩邊的修改合併後再傳
        const merged = mergeAppData(baseRef.current.data, dRef.current, res.remote.data);
        backupLocal("合併其他裝置的修改前", true);
        setBase(uid, res.remote.data, res.remote.updatedAt);
        applyLocal(merged);
        if (attempt >= 4) throw new Error("一直跟其他裝置同時寫入，稍後再試");
      }
      setSyncError("");
      if (!pendingSyncRef.current) { localStorage.removeItem(CLOUD_DIRTY_KEY); setSyncStatus("synced"); }
      else syncTimerRef.current = setTimeout(() => flushCloudSyncRef.current(), 300); // 傳的期間又有新修改
    } catch (e) {
      console.error("寫入雲端資料失敗，10 秒後重試", e);
      pendingSyncRef.current = true;
      setSyncStatus("error");
      setSyncError(describeSyncError(e));
      if (!syncTimerRef.current) syncTimerRef.current = setTimeout(() => flushCloudSyncRef.current(), 10000);
    } finally {
      syncingRef.current = false;
    }
  }, []);
  flushCloudSyncRef.current = flushCloudSync;
  const queueCloudSync = useCallback((data) => {
    if (!uidRef.current) return;
    dRef.current = data;
    localStorage.setItem(CLOUD_DIRTY_KEY, uidRef.current);
    pendingSyncRef.current = true;
    setSyncStatus("pending");
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    // 記完就馬上傳（只留一點點時間把連續幾個修改湊成一次）：iPhone 把 App 往上滑掉會直接被關，等太久就來不及傳
    syncTimerRef.current = setTimeout(() => flushCloudSyncRef.current(), 300);
  }, []);
  /* 手機切到別的 App、關分頁、鎖螢幕時，立刻把還沒傳的資料送出去 */
  useEffect(() => {
    const flushNow = () => { if (pendingSyncRef.current) flushCloudSyncRef.current(); };
    const onVis = () => { if (document.visibilityState === "hidden") flushNow(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flushNow);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pagehide", flushNow); };
  }, []);
  /* 別台裝置存檔時，這台馬上收到：沒有自己的未上傳修改就直接換成雲端的；有的話先合併，之後再上傳合併結果 */
  const onRemoteChange = useCallback((uid, remote) => {
    if (uidRef.current !== uid || remote.updatedAt <= baseRef.current.at) return; // 比較舊的，不用理
    if (JSON.stringify(remote.data) === JSON.stringify(dRef.current)) { setBase(uid, remote.data, remote.updatedAt); return; } // 自己剛傳上去的那一版
    backupLocal("其他裝置同步過來前", true);
    if (pendingSyncRef.current || syncingRef.current) {
      const merged = mergeAppData(baseRef.current.data, dRef.current, remote.data);
      setBase(uid, remote.data, remote.updatedAt);
      applyLocal(merged);
      pendingSyncRef.current = true;
      if (!syncTimerRef.current) syncTimerRef.current = setTimeout(() => flushCloudSyncRef.current(), 300);
    } else {
      setBase(uid, remote.data, remote.updatedAt);
      applyLocal(remote.data);
      setSyncStatus("synced");
    }
  }, []);
  useEffect(() => {
    // 從 Google/Apple 登入頁導回來時，先把導回結果撈一次；如果失敗，直接把原因秀出來，不要默默吞掉
    checkRedirectResult().catch(e => {
      console.error("登入導回失敗", e);
      let msg = e.message || String(e);
      if (e.code === "auth/unauthorized-domain") msg = "這個網域還沒被加進 Firebase 的「已授權網域」清單，登入頁面設定 → Authentication → Settings → Authorized domains，把網站網址加進去";
      else if (e.code === "auth/operation-not-allowed") msg = "這個登入方式還沒在 Firebase 後台開啟，去 Authentication → Sign-in method 確認有沒有啟用";
      else if (e.code === "auth/account-exists-with-different-credential") msg = "這個信箱已經用別的方式（例如 Email/密碼）註冊過了，請改用原本的方式登入";
      alert(`登入失敗：${msg}`);
    });
    const unsub = watchAuth(async (u) => {
      if (cloudUnsubRef.current) { cloudUnsubRef.current(); cloudUnsubRef.current = null; }
      if (u) {
        // 讀雲端資料，失敗的話重試幾次（剛打開 App 時網路常常還沒準備好）
        let cloud = null;
        for (let i = 0; i < 3 && !cloud; i++) {
          try { cloud = await loadCloudData(u.uid); }
          catch (e) { console.error("讀取雲端資料失敗", e); if (i < 2) await new Promise(r => setTimeout(r, 1500 * (i + 1))); }
        }
        if (!cloud) {
          // 一直讀不到：千萬不能把本機資料傳上去（可能是舊的，會蓋掉雲端），這次先只用本機、暫停同步
          uidRef.current = null;
          setSyncStatus("offline");
          alert("讀取雲端資料失敗，這次先用這台裝置上的資料，暫時不會同步。網路恢復後重新整理頁面就會再試一次。");
        } else {
          uidRef.current = u.uid;
          baseRef.current = loadCloudBase(u.uid);
          const owner = localStorage.getItem(DATA_OWNER_KEY);
          const hasLocal = localStorage.getItem(DATA_KEY) != null;
          if (!cloud.data) {
            // 第一次登入、雲端還沒有資料：把這台裝置的資料當作雲端起始版本
            baseRef.current = { data:null, at:0 };
            queueCloudSync(dRef.current);
            await flushCloudSyncRef.current();
          } else {
            const r = reconcileOnLogin({ local:dRef.current, hasLocal, owner, uid:u.uid, base:baseRef.current.data, cloud:cloud.data });
            if (r.backupReason) backupLocal(r.backupReason);
            setBase(u.uid, cloud.data, cloud.updatedAt);
            applyLocal(r.data);
            if (r.upload) { queueCloudSync(r.data); await flushCloudSyncRef.current(); }
            else setSyncStatus("synced");
          }
          localStorage.setItem(DATA_OWNER_KEY, u.uid);
          cloudUnsubRef.current = watchCloudData(u.uid, (remote) => onRemoteChange(u.uid, remote));
        }
        setCloudUser(u);
      } else {
        uidRef.current = null;
        setCloudUser(null);
      }
      setAuthLoading(false);
    });
    return () => { unsub(); if (cloudUnsubRef.current) cloudUnsubRef.current(); };
  }, []);
  const doCloudLogin = useCallback(() => loginWithGoogle().catch(e => alert("登入失敗：" + e.message)), []);
  const doAppleLogin = useCallback(() => loginWithApple().catch(e => alert("登入失敗：" + e.message)), []);
  const doAnonLogin = useCallback(() => loginAnonymously().catch(e => alert("登入失敗：" + e.message)), []);
  const doCloudLogout = useCallback(async () => {
    await flushCloudSyncRef.current(); // 登出前先把還沒傳的資料送出去
    return logoutFirebase();
  }, []);
  /* Email／密碼登入：回傳 {ok, error} 而不是直接 alert，讓畫面上可以顯示訊息 */
  const doEmailRegister = useCallback(async (email, password) => {
    try { await registerWithEmail(email, password); return { ok:true }; }
    catch (e) { return { ok:false, error:e.message }; }
  }, []);
  const doEmailLogin = useCallback(async (email, password) => {
    try { await loginWithEmail(email, password); return { ok:true }; }
    catch (e) { return { ok:false, error:e.message }; }
  }, []);
  const doPasswordReset = useCallback(async (email) => {
    try { await resetPassword(email); return { ok:true }; }
    catch (e) { return { ok:false, error:e.message }; }
  }, []);
  const doUpdateNickname = useCallback(async (name) => {
    await updateCloudProfile({ displayName: name });
    setCloudUser(u => u ? { ...u, displayName: name } : u);
  }, []);
  const doDeleteCloudData = useCallback(async () => {
    if (!uidRef.current) return;
    await deleteCloudData(uidRef.current);
    const at = await saveCloudData(uidRef.current, dRef.current); // 刪除後立刻用本機現況重新當作雲端起始版本，避免下次登入變成空的
    setBase(uidRef.current, dRef.current, at);
  }, []);
  /* 從本機備份還原：還原前先把現在的資料也備份一份（還原錯了還能再換回來）；有登入的話還原結果也傳到雲端 */
  const restoreBackup = useCallback(async (snap) => {
    await saveBackup(dRef.current, "還原前");
    const data = { ...DEF, ...snap.data }; // 補上預設欄位，舊版備份少了哪個清單也不會讓畫面壞掉
    applyLocal(data);
    queueCloudSync(data);
  }, [queueCloudSync]);
  /* 「清空所有資料」專用：只砍掉雲端那份，不要像上面那個一樣又把（還沒清空的）本機資料重新傳回去，不然清空等於沒清 */
  const wipeAllData = useCallback(async () => {
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    pendingSyncRef.current = false; // 清空前把排隊中的上傳取消，不然清完又被傳回去
    if (cloudUnsubRef.current) { cloudUnsubRef.current(); cloudUnsubRef.current = null; }
    localStorage.removeItem(CLOUD_DIRTY_KEY);
    if (uidRef.current) localStorage.removeItem(cloudBaseKey(uidRef.current));
    if (uidRef.current) await deleteCloudData(uidRef.current);
    localStorage.removeItem(DATA_KEY);
    localStorage.removeItem(DATA_OWNER_KEY);
    await clearBackups();
    alert("資料已完全清除");
    window.location.reload();
  }, []);

  /* ── 隱私：隱藏金額（總覽/錢包的敏感數字先模糊起來，點一下才顯示，適合在別人看得到螢幕的地方用）── */
  const [hideAmounts, setHideAmounts] = useState(() => localStorage.getItem("finzen_hideAmounts") === "true");
  const toggleHideAmounts = useCallback(() => {
    setHideAmounts(v => { const nv = !v; localStorage.setItem("finzen_hideAmounts", String(nv)); return nv; });
  }, []);

  const upd = useCallback((key, fn) => {
    setD(prev => {
      const next = { ...prev, [key]: typeof fn === "function" ? fn(prev[key]) : fn };
      saveData(next);
      queueCloudSync(next);
      return next;
    });
  }, [queueCloudSync]);
  /* ── 帳戶餘額 + 交易紀錄 同時寫入的原子化工具（避免 React 非同步 state 批次問題）── */
  const updMulti = useCallback((patch) => {
    setD(prev => {
      const next = { ...prev };
      Object.keys(patch).forEach(key => {
        next[key] = typeof patch[key] === "function" ? patch[key](prev[key]) : patch[key];
      });
      saveData(next);
      queueCloudSync(next);
      return next;
    });
  }, [queueCloudSync]);
  const { accs, txns, debts, subs, bills, stocks, pools, cats, rates, goals, policies } = d;
  /* 分類預算：{ 食物: 8000, 交通: 2000 … }，每個月固定套用同一組，總覽頁顯示當月各類別花了多少 */
  const catBudgets = d.catBudgets || {};
  const catBudgetsByMonth = d.catBudgetsByMonth || {};
  /* 分類預算暫時不用時可以關掉（總覽不顯示卡片、AI 摘要也不帶），設定都還留著，到「帳戶」頁打開就恢復 */
  const catBudgetOff = !!d.catBudgetOff;
  const toggleCatBudget = useCallback(() => upd("catBudgetOff", v => !v), [upd]);
  const expensePools = d.expensePools || [];
  const buckets = d.buckets || [];
  /* ── 判斷一筆交易「花的帳戶」是不是被標成「不算生活費」（例如父母給的錢那個戶頭、臨時借用的帳戶）。
     t.acc 可能是子帳戶欄位格式 "bucket:<id>"，要先解析回母帳戶才能查得到 excludeFromLiving 設定。 ── */
  const isLivingExcludedAcc = useCallback((accField) => {
    if (!accField) return false;
    let acc;
    if (accField.startsWith("bucket:")) {
      const bucket = buckets.find(b => b.id === accField.slice(7));
      acc = bucket ? accs.find(a => a.id === bucket.accId) : null;
    } else {
      acc = accs.find(a => a.name === accField);
    }
    return !!acc?.excludeFromLiving;
  }, [accs, buckets]);
  /* ── 疊加在既有「生活費」相關篩選條件後面用：排除手動標記「不列入生活費」的交易、以及來自「不算生活費」帳戶的花費，
     不動原本每個地方各自的邏輯（例如有些地方本來就排除願望兌現、有些沒有），單純多加這一層排除 ── */
  /* 股票賣出虧損（賣股時自動產生的「XXXX 賣出損益」支出）是投資的錢，不是生活開銷，一律不算進生活費 */
  const notLivingExcluded = useCallback((t) => t.tags !== "#不列入生活費" && !isGoalSpendTxn(t) && !isStockPnlTxn(t) && !isLivingExcludedAcc(t.acc), [isLivingExcludedAcc]);
  const addBucket = useCallback((accId, name, emoji, allocated) => {
    upd("buckets", p => {
      const siblings = (p||[]).filter(b => b.accId === accId);
      const amt = +allocated||0;
      return [...(p||[]), { id:"bk"+Date.now(), accId, name, emoji:emoji||"🎯", allocated:amt, vis:true, order:siblings.length, history:[{ date:TODAY, allocated:amt }] }];
    });
  }, [upd]);
  const updateBucket = useCallback((id, patch) => {
    upd("buckets", p => (p||[]).map(b => {
      if (b.id !== id) return b;
      const next = { ...b, ...patch };
      if (patch.allocated !== undefined && patch.allocated !== b.allocated) {
        const hist = (b.history || []).filter(h => h.date !== TODAY);
        next.history = [...hist, { date: TODAY, allocated: patch.allocated }];
      }
      return next;
    }));
  }, [upd]);
  const deleteBucket = useCallback((id) => {
    upd("buckets", p => (p||[]).filter(b => b.id!==id));
  }, [upd]);
  const moveBucket = useCallback((accId, id, dir) => {
    upd("buckets", p => {
      const sibs = (p||[]).filter(b => b.accId === accId).sort((a,b) => (a.order||0)-(b.order||0));
      const idx = sibs.findIndex(b => b.id === id), swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= sibs.length) return p;
      const reordered = [...sibs];
      [reordered[idx], reordered[swapIdx]] = [reordered[swapIdx], reordered[idx]];
      const orderMap = {};
      reordered.forEach((b, i) => { orderMap[b.id] = i; });
      return (p||[]).map(b => orderMap[b.id] !== undefined ? { ...b, order:orderMap[b.id] } : b);
    });
  }, [upd]);
  const doAccountTransfer = useCallback((fromId, toId, amount, desc) => {
    const amt = +amount || 0;
    if (amt <= 0 || fromId === toId) return;
    const fromAcc = accs.find(a => a.id === fromId), toAcc = accs.find(a => a.id === toId);
    if (!fromAcc || !toAcc) return;
    updMulti({
      accs: p => p.map(a => a.id===fromId ? { ...a, bal:a.bal-amt } : a.id===toId ? (a.type==="credit" ? {...a, payable:Math.max(0,(a.payable||0)-amt)} : {...a, bal:a.bal+amt}) : a),
      txns: p => [...p, { id:Date.now(), type:"transfer", cat:"帳戶調整", amt, desc:desc||`轉帳：${fromAcc.name} → ${toAcc.name}`, acc:fromAcc.name, toAcc:toAcc.name, date:TODAY, tags:"#分流引擎" }],
    });
  }, [accs, updMulti]);
  const transferBucket = useCallback((fromId, toId, amount) => {
    const amt = +amount || 0;
    if (amt <= 0 || fromId === toId) return;
    const from = buckets.find(b => b.id === fromId), to = buckets.find(b => b.id === toId);
    if (!from || !to) return;
    upd("buckets", p => (p||[]).map(b => {
      if (b.id === fromId) {
        const newAmt = b.allocated-amt;
        const hist = (b.history||[]).filter(h=>h.date!==TODAY);
        return { ...b, allocated:newAmt, history:[...hist, { date:TODAY, allocated:newAmt }] };
      }
      if (b.id === toId) {
        const newAmt = b.allocated+amt;
        const hist = (b.history||[]).filter(h=>h.date!==TODAY);
        return { ...b, allocated:newAmt, history:[...hist, { date:TODAY, allocated:newAmt }] };
      }
      return b;
    }));
    if (from.accId !== to.accId) {
      const fromAcc = accs.find(a => a.id === from.accId), toAcc = accs.find(a => a.id === to.accId);
      if (fromAcc && toAcc) {
        updMulti({
          accs: p => p.map(a => a.id===fromAcc.id ? { ...a, bal:a.bal-amt } : a.id===toAcc.id ? { ...a, bal:a.bal+amt } : a),
          txns: p => [...p, { id:Date.now(), type:"transfer", cat:"帳戶調整", amt, desc:`子帳戶轉帳：${from.name} → ${to.name}`, acc:fromAcc.name, toAcc:toAcc.name, date:TODAY, tags:"#子帳戶轉帳" }],
        });
      }
    }
  }, [buckets, accs, upd, updMulti]);

  /* ── 統一轉帳：帳戶↔帳戶、子帳戶↔子帳戶、帳戶↔子帳戶，任意組合都走這一個函式 ── */
  /* key 格式："acc:<id>" 或 "bucket:<id>" */
  const doTransfer = useCallback((fromKey, toKey, amount) => {
    const amt = +amount || 0;
    if (amt <= 0 || fromKey === toKey) return;
    const [fromType, fromId] = fromKey.split(":");
    const [toType, toId] = toKey.split(":");

    if (fromType === "acc" && toType === "acc") {
      doAccountTransfer(fromId, toId, amt);
      return;
    }
    if (fromType === "bucket" && toType === "bucket") {
      transferBucket(fromId, toId, amt);
      return;
    }
    // 帳戶 → 子帳戶：如果子帳戶就在這個帳戶底下，只是重新標記分類；不同帳戶才需要真的搬錢
    if (fromType === "acc" && toType === "bucket") {
      const toBucket = buckets.find(b => b.id === toId);
      if (!toBucket) return;
      if (toBucket.accId !== fromId) doAccountTransfer(fromId, toBucket.accId, amt, `轉入子帳戶：${toBucket.name}`);
      updateBucket(toId, { allocated: toBucket.allocated + amt });
      return;
    }
    // 子帳戶 → 帳戶：如果目標帳戶就是子帳戶所屬的帳戶，只是把錢從子帳戶「取消標記」；不同帳戶才需要真的搬錢
    if (fromType === "bucket" && toType === "acc") {
      const fromBucket = buckets.find(b => b.id === fromId);
      if (!fromBucket) return;
      updateBucket(fromId, { allocated: Math.max(0, fromBucket.allocated - amt) });
      if (fromBucket.accId !== toId) doAccountTransfer(fromBucket.accId, toId, amt, `子帳戶轉出：${fromBucket.name}`);
      return;
    }
  }, [doAccountTransfer, transferBucket, updateBucket, buckets]);

  const watchlist = d.watchlist || [];
  const COOLDOWN_MS = 4 * 60 * 60 * 1000; // 冷靜清單：4 小時緩衝期
  const addToWatchlist = useCallback((item) => {
    upd("watchlist", p => [...(p || []), { id:"w" + Date.now(), ...item, addedAt: Date.now() }]);
  }, [upd]);
  const removeFromWatchlist = useCallback((id) => {
    upd("watchlist", p => (p || []).filter(x => x.id !== id));
  }, [upd]);

  /* ── 交易頻率追蹤：近 7 天買賣次數，過於頻繁時提醒 ── */
  const recentTradeCount = useMemo(() => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let count = 0;
    stocks.forEach(s => (s.trades || []).forEach(t => { if (new Date(t.date).getTime() >= cutoff) count++; }));
    return count;
  }, [stocks]);
  const TRADE_FREQ_WARN = 5;


  /* ── tabs / modal ── */
  const [tab, setTab] = useState("overview");
  /* 從哪一頁點進子頁面的（例如從圖表頁點進理財策略），子頁面的 ← 就回到那一頁 */
  const [pageBack, setPageBack] = useState("settings");
  const openPage = useCallback((t, from) => { setPageBack(from || "settings"); setTab(t); }, []);
  const [theme, setTheme] = useState(() => localStorage.getItem("finzen_theme") || "dark");
  C = getC(theme);
  themeMode = theme;
  iSt = getISt();
  const changeTheme = (t) => { localStorage.setItem("finzen_theme", t); setTheme(t); };
  /* ── 語言：目前涵蓋底部導覽/常用按鈕/設定頁主要標題，還沒涵蓋每一頁的細節文字，沒翻到的地方會自動顯示繁體中文 ── */
  const [lang, setLang] = useState(() => localStorage.getItem("finzen_lang") || "zh");
  const changeLang = (l) => { localStorage.setItem("finzen_lang", l); setLang(l); };
  setRuntimeLang(lang); // 畫面文字翻譯層（i18nRuntime.js）用的語言，要在畫子元件之前設好
  const tr = makeT(lang);
  const [modal, setModal] = useState(null);
  const [confirmDlg, setConfirmDlg] = useState(null);
  const confirm = (msg, onOk, okLabel, skipUndo) => setConfirmDlg({ msg, onOk, okLabel, skipUndo });
  const closeConfirm = () => setConfirmDlg(null);
  const close = () => setModal(null);

  /* ── 全域復原機制：任何經過 confirm() 確認的動作，執行前先存一份完整快照 ── */
  const [undoInfo, setUndoInfo] = useState(null);
  const undoTimerRef = useRef(null);
  const undoDelete = useCallback(() => {
    if (!undoInfo) return;
    setD(undoInfo.snapshot);
    saveData(undoInfo.snapshot);
    setUndoInfo(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
  }, [undoInfo]);

  /* ── selected items ── */
  const [selTxn, setSelTxn] = useState(null);
  const [selAcc, setSelAcc] = useState(null);
  const [selStock, setSelStock] = useState(null);
  const [selSub, setSelSub] = useState(null);
  const [selBill, setSelBill] = useState(null);
  const [selPool, setSelPool] = useState(null);

  /* ── wallet mode ── */
  const [wMode, setWMode] = useState("normal");
  const [collapsed, setCollapsed] = useState({});
  const toggleSection = key => setCollapsed(p => ({ ...p, [key]: !p[key] }));
  const [useMvForAssets, setUseMvForAssets] = useState(() => localStorage.getItem("finzen_useMv") === "true");
  const toggleMv = () => { const v = !useMvForAssets; setUseMvForAssets(v); localStorage.setItem("finzen_useMv", String(v)); };

  /* ── month / date ── */
  const [month, setMonth] = useState(() => { const d = new Date(); return { y:d.getFullYear(), m:d.getMonth() + 1 }; });
  const [chartRange, setChartRange] = useState(() => { const now = TODAY.slice(0,7); return { s:`${now}-01`, e:TODAY }; });
  const [healthRange, setHealthRange] = useState(() => { const d = new Date(); return { s:`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`, e:TODAY }; });
  const [showDP, setShowDP] = useState(false);
  const [showHDP, setShowHDP] = useState(false);

  /* ── invest state ── */
  const [invTab, setInvTab] = useState("dashboard");
  useEffect(() => { if (tab !== "invest") setInvTab("holdings"); }, [tab]);
  const [invPie, setInvPie] = useState("alloc");
  const [mkt, setMkt] = useState("ALL");

  /* ── search ── */
  const [sq, setSq] = useState(""), [showSq, setShowSq] = useState(false);
  const [chartView, setChartView] = useState("expense");
  const [newBal, setNewBal] = useState("");
  const [adjDesc, setAdjDesc] = useState("");
  const [showGoalEP, setShowGoalEP] = useState(false);
  const [recAmt, setRecAmt] = useState("");
  const [settleDebt, setSettleDebt] = useState(null);
  const [editDebt, setEditDebt] = useState(null);
  const [editGoal, setEditGoal] = useState(null);
  const [settleAcc, setSettleAcc] = useState("");
  const [settleCustomAmt, setSettleCustomAmt] = useState(null);

  /* ── forms ── */
  const T0 = { type:"expense",cat:"食物",amt:"",desc:"",acc:"",date:TODAY,tags:"",proxy:false,proxyList:[{ person:"",amt:"" }],deferred:false,deferMonths:"4",deferMoAmt:"",installExp:false,installMonths:"3" };
  const [nT, setNT] = useState(T0);
  const D0 = { type:"receivable",person:"",amt:"",desc:"",date:TODAY,note:"",installTotal:0,installAmt:"",installPaid:0,installPaidAmt:0 };
  const [nD, setND] = useState(D0);
  const S0 = { name:"",amt:"",acc:"",day:"1",weekday:"1",freq:"month",cat:"訂閱",period:"month",periodN:"1",deferExpense:false };
  const [nS, setNS] = useState(S0);
  const B0 = { name:"",amt:"",acc:"",day:"1",weekday:"1",freq:"month",cat:"家居",active:false,period:"month",periodN:"1" };
  const [nB, setNB] = useState(B0);
  const NA0 = { name:"",type:"debit",cur:"TWD",limit:"100000" };
  const [nAcc, setNAcc] = useState(NA0);
  const BF0 = { acc:"",ticker:"",name:"",market:"TW",shares:"",avgCost:"",totalCost:"",fee:"0",curPrice:"",fromAcc:"",emotion:"",buyReason:"" };
  const [buyF, setBuyF] = useState(BF0);
  const [sellF, setSellF] = useState({ stockId:"",shares:"",price:"",totalProceeds:"",fee:"",pnl:"",pnlType:"income",returnAcc:"",emotion:"" });
  const [payF, setPayF] = useState({ creditId:"",fromId:"",amt:"",date:TODAY,note:"" });
  const [initF, setInitF] = useState({});
  const G0 = { name:"", target:"", deadline:"", emoji:"🎯", accIds:[], bucketIds:[], useMv:null, includeDebts:false, priority:5, goalType:"sinking" };
  const [nG, setNG] = useState(G0);
  const PL0 = { name:"", insurer:"", premium:"", premiumFreq:"year", startDate:TODAY, maturityDate:"", surrenderVal:"", totalPaid:"", cur:"TWD", emoji:"🛡️" };
  const [nPL, setNPL] = useState(PL0);
  const [selPolicy, setSelPolicy] = useState(null);
  const [premAmt, setPremAmt] = useState("");
  const [premAcc, setPremAcc] = useState("");
  const [surrenderAmt, setSurrenderAmt] = useState("");
  const [surrenderAcc, setSurrenderAcc] = useState("");
  const [moDate, setMoDate] = useState(TODAY);
  const [searchQ, setSearchQ] = useState("");

  /* ══════════════════════════════════════════════════════
     核心商業邏輯與資料處理函式
  ══════════════════════════════════════════════════════ */

  /* ── 類別自訂表情符號（讀取 + 寫入）── */
  const ceMap = useMemo(() => ({ ...CE, ...(d.customCE || {}) }), [d.customCE]);
  const addCustomCE = useCallback((name, emoji) => {
    upd("customCE", prev => ({ ...(prev || {}), [name]: emoji }));
  }, [upd]);

  /* ── 說明 / 標籤 自動完成歷史（依類別分組，最新在前，去重）── */
  const descHistory = useMemo(() => {
    const seen = new Set(); const out = [];
    for (let i = txns.length - 1; i >= 0; i--) {
      const v = (txns[i].desc || "").trim();
      if (v && !seen.has(v)) { seen.add(v); out.push(v); }
      if (out.length >= 20) break;
    }
    return out;
  }, [txns]);
  const descHistoryByCat = useMemo(() => {
    const map = {};
    for (let i = txns.length - 1; i >= 0; i--) {
      const t = txns[i]; const v = (t.desc || "").trim();
      if (!v) continue;
      if (!map[t.cat]) map[t.cat] = [];
      if (map[t.cat].length < 8 && !map[t.cat].includes(v)) map[t.cat].push(v);
    }
    return map;
  }, [txns]);
  const tagsHistory = useMemo(() => {
    const seen = new Set(); const out = [];
    for (let i = txns.length - 1; i >= 0; i--) {
      const v = (txns[i].tags || "").trim();
      if (v && !seen.has(v)) { seen.add(v); out.push(v); }
      if (out.length >= 15) break;
    }
    return out;
  }, [txns]);

  /* ── 編輯既有交易：先還原舊帳戶餘額影響，再套用新的（單次 updMulti 原子完成）── */
  const saveTxn = useCallback((edited) => {
    if (!edited) return;
    const old = txns.find(t => t.id === edited.id);
    if (old?.poolId && +edited.amt !== old.amt) {
      const diff = +edited.amt - old.amt;
      const poolKey = old.poolType === "income" ? "pools" : "expensePools";
      upd(poolKey, p => (p||[]).map(x => x.id === old.poolId ? { ...x, recognized: Math.max(0, x.recognized + diff) } : x));
    }
    /* acc/toAcc 可能是子帳戶（"bucket:<id>"），要拆成「真正要動的母帳戶名稱」＋「要動的子帳戶id」兩條線分別處理 */
    const resolveField = (field) => {
      if (field && field.startsWith("bucket:")) {
        const bucketId = field.slice(7);
        const bucket = buckets.find(b => b.id === bucketId);
        const parentName = bucket ? accs.find(a => a.id === bucket.accId)?.name : null;
        return { bucketId, parentName };
      }
      return { bucketId:null, parentName:field };
    };
    const oldFrom = resolveField(old?.acc), oldTo = resolveField(old?.toAcc);
    const editedFrom = resolveField(edited.acc), editedTo = resolveField(edited.toAcc);
    updMulti({
      txns: prevTxns => prevTxns.map(t => t.id === edited.id ? { ...edited, amt:+edited.amt, poolId:old?.poolId, poolType:old?.poolType, noBalanceEffect:old?.noBalanceEffect } : t),
      accs: prevAccs => prevAccs.map(a => {
        let bal = a.bal, payable = a.payable;
        if (old && !old.noBalanceEffect) {
          if (oldFrom.parentName === a.name) {
            if (old.type === "income") bal -= old.amt;
            else if (old.type === "expense") { if (a.type === "credit") payable = (payable||0) - old.amt; else bal += old.amt; }
            else if (old.type === "adjust") bal -= (old.adjDiff || 0);
            else if (old.type === "transfer") { if (a.type === "credit") payable = Math.max(0,(payable||0)-old.amt); else bal += old.amt; }
          }
          if (old.type === "transfer" && oldTo.parentName === a.name) { if (a.type === "credit") payable = Math.max(0,(payable||0)+old.amt); else bal -= old.amt; }
        }
        if (editedFrom.parentName === a.name && !edited.noBalanceEffect) {
          const amt = +edited.amt;
          if (edited.type === "income") bal += amt;
          else if (edited.type === "expense") { if (a.type === "credit") payable = (payable||0) + amt; else bal -= amt; }
          else if (edited.type === "adjust") bal += (edited.adjDiff || 0);
          else if (edited.type === "transfer") { if (a.type === "credit") payable = (payable||0) + amt; else bal -= amt; }
        }
        if (edited.type === "transfer" && editedTo.parentName === a.name && !edited.noBalanceEffect) { if (a.type === "credit") payable = Math.max(0,(payable||0)-(+edited.amt)); else bal += +edited.amt; }
        return (bal !== a.bal || payable !== a.payable) ? { ...a, bal, payable } : a;
      }),
      buckets: prevBuckets => (prevBuckets||[]).map(bk => {
        let allocated = bk.allocated;
        if (old && !old.noBalanceEffect) {
          if (oldFrom.bucketId === bk.id) {
            if (old.type === "income") allocated -= old.amt;
            else if (old.type === "expense") allocated += old.amt;
            else if (old.type === "adjust") allocated -= (old.adjDiff || 0);
            else if (old.type === "transfer") allocated += old.amt;
          }
          if (old.type === "transfer" && oldTo.bucketId === bk.id) allocated -= old.amt;
        }
        if (!edited.noBalanceEffect) {
          const amt = +edited.amt;
          if (editedFrom.bucketId === bk.id) {
            if (edited.type === "income") allocated += amt;
            else if (edited.type === "expense") allocated -= amt;
            else if (edited.type === "adjust") allocated += (edited.adjDiff || 0);
            else if (edited.type === "transfer") allocated -= amt;
          }
          if (edited.type === "transfer" && editedTo.bucketId === bk.id) allocated += amt;
        }
        return allocated !== bk.allocated ? { ...bk, allocated:Math.max(0,allocated) } : bk;
      }),
    });
    close();
  }, [txns, updMulti, upd, accs, buckets]);

  /* ── 刪除交易：還原對帳戶的影響 ── */
  const delTxn = useCallback((id) => {
    const t = txns.find(x => x.id === id);
    if (t?.poolId) {
      const poolKey = t.poolType === "income" ? "pools" : "expensePools";
      const revertBy = t.recognizedDiff != null ? t.recognizedDiff : t.amt;
      upd(poolKey, p => (p||[]).map(x => {
        if (x.id !== t.poolId) return x;
        const next = { ...x, recognized: Math.max(0, x.recognized - revertBy) };
        if (t.poolType === "expense" && t.date) {
          const ym = t.date.slice(0, 7);
          next.skippedMonths = [...new Set([...(x.skippedMonths || []), ym])];
        }
        return next;
      }));
    }
    // 如果刪的是分攤池的「起點交易」，整個池子跟它產生的所有認列子紀錄要一起清掉
    const originPoolIncome = pools.find(p => p.originTxnId === id);
    const originPoolExpense = expensePools.find(p => p.originTxnId === id);
    if (originPoolIncome) {
      upd("pools", p => (p||[]).filter(x => x.id !== originPoolIncome.id));
      upd("txns", p => p.filter(x => x.poolId !== originPoolIncome.id || x.id === id));
    }
    if (originPoolExpense) {
      upd("expensePools", p => (p||[]).filter(x => x.id !== originPoolExpense.id));
      upd("txns", p => p.filter(x => x.poolId !== originPoolExpense.id || x.id === id));
    }
    // 如果刪的是代墊產生的原始交易，把還沒結清的對應應收帳款一併清掉（已結清的保留，那是真實發生過的還款紀錄）
    upd("debts", p => (p||[]).filter(x => !(x.srcTxnId === id && !x.settled)));
    const resolveField = (field) => {
      if (field && field.startsWith("bucket:")) {
        const bucketId = field.slice(7);
        const bucket = buckets.find(b => b.id === bucketId);
        const parentName = bucket ? accs.find(a => a.id === bucket.accId)?.name : null;
        return { bucketId, parentName };
      }
      return { bucketId:null, parentName:field };
    };
    const tFrom = resolveField(t?.acc), tTo = resolveField(t?.toAcc);
    updMulti({
      txns: prevTxns => prevTxns.filter(x => x.id !== id),
      accs: prevAccs => {
        if (!t || t.noBalanceEffect) return prevAccs;
        return prevAccs.map(a => {
          let next = a;
          if (tFrom.parentName === a.name) {
            if (t.type === "income") next = { ...next, bal: next.bal - t.amt };
            else if (t.type === "expense") next = a.type === "credit" ? { ...next, payable:(next.payable||0)-t.amt } : { ...next, bal:next.bal+t.amt };
            else if (t.type === "adjust") next = { ...next, bal: next.bal - (t.adjDiff || 0) };
            else if (t.type === "transfer") next = a.type === "credit" ? { ...next, payable:Math.max(0,(next.payable||0)-t.amt) } : { ...next, bal:next.bal + t.amt };
          }
          if (t.type === "transfer" && tTo.parentName === a.name) {
            next = a.type === "credit" ? { ...next, payable:Math.max(0,(next.payable||0)+t.amt) } : { ...next, bal: next.bal - t.amt };
          }
          return next;
        });
      },
      buckets: prevBuckets => {
        if (!t || t.noBalanceEffect) return prevBuckets;
        return (prevBuckets||[]).map(bk => {
          let allocated = bk.allocated;
          if (tFrom.bucketId === bk.id) {
            if (t.type === "income") allocated -= t.amt;
            else if (t.type === "expense") allocated += t.amt;
            else if (t.type === "adjust") allocated -= (t.adjDiff || 0);
            else if (t.type === "transfer") allocated += t.amt;
          }
          if (t.type === "transfer" && tTo.bucketId === bk.id) allocated -= t.amt;
          return allocated !== bk.allocated ? { ...bk, allocated:Math.max(0,allocated) } : bk;
        });
      },
    });
    close();
  }, [txns, updMulti, upd, pools, expensePools, accs, buckets]);

  /* ── 帳戶餘額調整（初次設定 / 對帳差異，皆不計入收支）── */
  const adjBal = useCallback((acc, newBalStr, isFirst, desc) => {
    const newB = +newBalStr, diff = newB - acc.bal;
    updMulti({
      accs: prevAccs => prevAccs.map(a => a.id === acc.id ? { ...a, bal:newB } : a),
      txns: prevTxns => isFirst ? prevTxns : [...prevTxns, {
        id: Date.now(), type:"adjust", cat:"帳戶調整", amt:Math.abs(diff), adjDiff:diff,
        desc: desc || (diff > 0 ? "餘額調增" : "餘額調減"), acc:acc.name, date:TODAY, tags:"#調整",
      }]
    });
  }, [updMulti]);

  /* ── 待認列收入池：認列本次金額 ── */
  const doRecognize = useCallback(() => {
    if (!selPool || !recAmt) return;
    const amt = Math.min(+recAmt, selPool.totalAmt - selPool.recognized);
    if (amt <= 0) return;
    upd("pools", p => p.map(x => x.id === selPool.id ? { ...x, recognized: x.recognized + amt } : x));
    upd("txns", p => [...p, { id:Date.now(), type:"income", cat:selPool.cat||"其他收入", amt, desc:`認列：${selPool.desc}`, acc:selPool.acc||"", date:TODAY, tags:"#認列", noBalanceEffect:true, poolId:selPool.id, poolType:"income" }]);
    setRecAmt(""); setSelPool(null);
  }, [selPool, recAmt, upd]);

  /* ── 訂閱：編輯 / 新增 ── */
  /* ── 扣款帳戶欄位（訂閱/帳單的 acc）現在也能選子帳戶：存成 "bucket:<id>" 這種格式。
     子帳戶本身沒有真的現金，錢實際上在它所屬的母帳戶裡，所以扣款時要「連動」：
     子帳戶的 allocated 扣掉這筆錢（代表這筆預算被用掉了），同時母帳戶的真實餘額/應付也要扣掉這筆錢。
     一般帳戶（母帳戶）就維持原本邏輯，直接扣。回傳的物件可以直接丟進 updMulti。 ── */
  const chargeFromAccField = useCallback((accField, amt) => {
    if (accField && accField.startsWith("bucket:")) {
      const bucketId = accField.slice(7);
      const bucket = buckets.find(b => b.id === bucketId);
      const parentAcc = bucket ? accs.find(a => a.id === bucket.accId) : null;
      return {
        buckets: p => bucket ? (p||[]).map(b => b.id === bucketId ? { ...b, allocated: Math.max(0, b.allocated - amt) } : b) : (p||[]),
        accs: p => parentAcc ? p.map(a => a.id === parentAcc.id ? (a.type==="credit" ? {...a, payable:(a.payable||0)+amt} : {...a, bal:a.bal-amt}) : a) : p,
      };
    }
    return {
      accs: p => accField ? p.map(a => a.name===accField ? (a.type==="credit" ? {...a, payable:(a.payable||0)+amt} : {...a, bal:a.bal-amt}) : a) : p,
      buckets: p => p,
    };
  }, [accs, buckets]);
  /* 扣款帳戶欄位轉成好看的顯示名稱（給表單下拉選單、清單顯示用） */
  const accFieldLabel = useCallback((accField) => {
    if (!accField) return "";
    if (accField.startsWith("bucket:")) {
      const bucket = buckets.find(b => b.id === accField.slice(7));
      const parentAcc = bucket ? accs.find(a => a.id === bucket.accId) : null;
      return bucket ? `${parentAcc?.name||""}・${bucket.name}` : "";
    }
    return accField;
  }, [accs, buckets]);

  const saveSub = useCallback((sub) => { upd("subs", p => p.map(x => x.id === sub.id ? sub : x)); close(); }, [upd]);
  /* ── 刪除訂閱：連動清掉還沒認列完的「年繳分攤」池，避免留下孤兒紀錄污染分攤總額。已經發生過的分攤記錄（歷史支出）不動，只停止繼續追蹤 ── */
  const deleteSub = useCallback((subId) => {
    upd("expensePools", p => (p||[]).filter(x => x.subId !== subId));
    upd("subs", p => p.filter(x => x.id !== subId));
  }, [upd]);
  const deleteBill = useCallback((billId) => {
    upd("bills", p => p.filter(x => x.id !== billId));
  }, [upd]);
  const addSub = useCallback(() => {
    if (!nS.name || !nS.amt) return;
    const amt = +nS.amt;
    const newSub = { ...nS, id:"sub"+Date.now(), amt, active:true, lastBilled:TODAY };
    upd("subs", p => [...p, newSub]);
    const charge = chargeFromAccField(nS.acc, amt);
    if (nS.deferExpense && nS.freq === "year") {
      const originId = Date.now();
      const poolId = "ep" + originId;
      const monthlyAmt = Math.round(amt / 12);
      updMulti({
        txns: p => [...p,
          { id:originId, type:"transfer", cat:"帳戶調整", amt, desc:`年繳分攤：${nS.name}（共 ${amt}）`, acc:nS.acc||"", date:TODAY, tags:"#分攤認列", autoSrc:newSub.id },
          { id:originId+1, type:"expense", cat:nS.cat||"訂閱", amt:monthlyAmt, desc:`分攤：${nS.name}`, acc:nS.acc||"", date:TODAY, tags:"#分攤認列", autoSrc:newSub.id, noBalanceEffect:true, poolId, poolType:"expense" },
        ],
        accs: charge.accs, buckets: charge.buckets,
      });
      upd("expensePools", p => [...(p||[]), { id:poolId, desc:nS.name, cat:nS.cat||"訂閱", totalAmt:amt, monthlyAmt, recognized:monthlyAmt, startDate:TODAY, acc:nS.acc||"", subId:newSub.id, originTxnId:originId }]);
    } else {
      updMulti({
        txns: p => [...p, { id:Date.now(), type:"expense", cat:nS.cat||"訂閱", amt, desc:nS.name, acc:nS.acc||"", date:TODAY, tags:"#自動記帳", autoSrc:newSub.id }],
        accs: charge.accs, buckets: charge.buckets,
      });
    }
    setNS(S0); close();
  }, [nS, upd, updMulti, chargeFromAccField]);

  /* ── 訂閱/開銷 啟用停用：啟用當下立即記一筆本期帳，不用等重新整理頁面 ── */
  const toggleSub = useCallback((s) => {
    if (s.active) { upd("subs", p => p.map(x => x.id === s.id ? { ...x, active:false } : x)); return; }
    upd("subs", p => p.map(x => x.id === s.id ? { ...x, active:true, lastBilled:TODAY } : x));
    const amt = s.amt;
    const charge = chargeFromAccField(s.acc, amt);
    if (s.deferExpense && s.freq === "year") {
      const originId = Date.now();
      const poolId = "ep" + originId;
      const monthlyAmt = Math.round(amt / 12);
      updMulti({
        txns: p => [...p,
          { id:originId, type:"transfer", cat:"帳戶調整", amt, desc:`年繳分攤：${s.name}（共 ${amt}）`, acc:s.acc||"", date:TODAY, tags:"#分攤認列", autoSrc:s.id },
          { id:originId+1, type:"expense", cat:s.cat||"訂閱", amt:monthlyAmt, desc:`分攤：${s.name}`, acc:s.acc||"", date:TODAY, tags:"#分攤認列", autoSrc:s.id, noBalanceEffect:true, poolId, poolType:"expense" },
        ],
        accs: charge.accs, buckets: charge.buckets,
      });
      upd("expensePools", p => [...(p||[]), { id:poolId, desc:s.name, cat:s.cat||"訂閱", totalAmt:amt, monthlyAmt, recognized:monthlyAmt, startDate:TODAY, acc:s.acc||"", subId:s.id, originTxnId:originId }]);
    } else {
      updMulti({
        txns: p => [...p, { id:Date.now(), type:"expense", cat:s.cat||"訂閱", amt, desc:s.name, acc:s.acc||"", date:TODAY, tags:"#自動記帳", autoSrc:s.id }],
        accs: charge.accs, buckets: charge.buckets,
      });
    }
  }, [upd, updMulti, chargeFromAccField]);
  const toggleBill = useCallback((b) => {
    if (b.active) { upd("bills", p => p.map(x => x.id === b.id ? { ...x, active:false } : x)); return; }
    upd("bills", p => p.map(x => x.id === b.id ? { ...x, active:true, lastBilled:TODAY } : x));
    const charge = chargeFromAccField(b.acc, b.amt);
    updMulti({
      txns: p => [...p, { id:Date.now(), type:"expense", cat:b.cat||"家居", amt:b.amt, desc:b.name, acc:b.acc||"", date:TODAY, tags:"#自動記帳", autoSrc:b.id }],
      accs: charge.accs, buckets: charge.buckets,
    });
  }, [upd, updMulti, chargeFromAccField]);

  /* ── 基本開銷：編輯 / 新增 ── */
  const saveBill = useCallback(() => { if (!selBill) return; upd("bills", p => p.map(x => x.id === selBill.id ? selBill : x)); close(); }, [selBill, upd]);
  const addBill = useCallback(() => {
    if (!nB.name || !nB.amt) return;
    const amt = +nB.amt;
    const newBill = { ...nB, id:"bill"+Date.now(), amt, active:true, lastBilled:TODAY };
    upd("bills", p => [...(p||[]), newBill]);
    const charge = chargeFromAccField(nB.acc, amt);
    updMulti({
      txns: p => [...p, { id:Date.now(), type:"expense", cat:nB.cat||"家居", amt, desc:nB.name, acc:nB.acc||"", date:TODAY, tags:"#自動記帳", autoSrc:newBill.id }],
      accs: charge.accs, buckets: charge.buckets,
    });
    setNB(B0); close();
  }, [nB, upd, updMulti, chargeFromAccField]);

  /* ── 新增帳戶 ── */
  const addAcc = useCallback(() => {
    if (!nAcc.name) return;
    upd("accs", p => [...p, { id:"a"+Date.now(), name:nAcc.name, type:nAcc.type, cur:nAcc.cur||"TWD", bal:0, vis:true, order:p.length, ...(nAcc.type==="credit"?{ payable:0, limit:+nAcc.limit||0 }:{}) }]);
    setNAcc(NA0); close();
  }, [nAcc, upd]);

  /* ── 信用卡繳費（供其餘檔案共用，Wallet 內建同名邏輯優先）── */
  const doPayCred = useCallback(() => {
    const a = +payF.amt; if (!a || !payF.creditId || !payF.fromId) return;
    const creditAcc = accs.find(x=>x.id===payF.creditId), fromAcc = accs.find(x=>x.id===payF.fromId);
    updMulti({
      accs: p => p.map(ac => ac.id === payF.creditId ? { ...ac, payable:Math.max(0,(ac.payable||0)-a) } : ac.id === payF.fromId ? { ...ac, bal:ac.bal-a } : ac),
      txns: p => [...p, { id:Date.now(), type:"transfer", cat:"帳戶調整", amt:a, desc:payF.note||"信用卡繳費", acc:fromAcc?.name||"", toAcc:creditAcc?.name||"", date:payF.date, tags:"#繳費" }]
    });
    setPayF({ creditId:"", fromId:"", amt:"", date:TODAY, note:"" }); close();
  }, [payF, accs, updMulti]);

  /* ── 股票買入 ── */
  const doBuy = useCallback(() => {
    if (!buyF.ticker || !buyF.shares || !buyF.acc) return;
    const shares = +buyF.shares, totalCost = +buyF.totalCost || (shares * (+buyF.avgCost||0)) + (+buyF.fee||0);
    const linkedTxnId = buyF.fromAcc ? Date.now() : null;
    // 美股：記下這筆的匯率；從台幣帳戶扣款要扣「美元×匯率」，美元帳戶就直接扣美元
    const isUS = buyF.market === "US";
    const fx = isUS ? (+buyF.fxRate > 0 ? +buyF.fxRate : (rates.USD || 1)) : 1;
    const accAmt = stockAmtInAcc(totalCost, isUS ? "USD" : "TWD", fx, accs.find(a => a.name === buyF.fromAcc), rates);
    const trade = { id:"t"+Date.now(), type:"buy", shares, price:+buyF.avgCost||0, fee:+buyF.fee||0, totalCost, ...(isUS ? { fxRate:fx } : {}), accAmt, date:TODAY, emotion:buyF.emotion||"", linkedTxnId, linkedAcc: buyF.fromAcc||null, goalId: buyF.goalId||null };
    upd("stocks", p => {
      const ex = p.find(s => s.ticker === buyF.ticker && s.acc === buyF.acc);
      if (ex) return p.map(s => s.id === ex.id ? { ...s, name:buyF.name||s.name, trades:[...(s.trades||[]), trade] } : s);
      return [...p, { id:"s"+Date.now(), acc:buyF.acc, ticker:buyF.ticker, name:buyF.name||buyF.ticker, market:buyF.market, curPrice:0, trades:[trade] }];
    });
    if (buyF.fromAcc) {
      updMulti({
        accs: p => p.map(a => a.name === buyF.fromAcc ? { ...a, bal:a.bal - accAmt } : a),
        txns: p => [...p, { id:linkedTxnId, type:"transfer", cat:"股票", amt:accAmt, desc:`買進 ${buyF.name||buyF.ticker}`, acc:buyF.fromAcc, toAcc:buyF.acc, date:TODAY, tags:"#股票" }],
      });
    }
    setBuyF(BF0); close();
  }, [buyF, upd, updMulti, accs, rates]);

  /* ── 股票賣出 ── */
  /* 舊資料修正：之前賣出選「虧損」時，交易紀錄裡的 pnl 存成正數（少了負號），「已出清」就把虧損顯示成 +。
     對應的總覽損益記錄是支出的，就把那筆賣出的 pnl 改成負數；修過一次之後條件不成立，不會重複改 */
  useEffect(() => {
    const lossTxnIds = new Set(txns.filter(t => t.type === "expense" && t.tags === "#股票" && /賣出損益$/.test(t.desc || "")).map(t => String(t.id)));
    if (!lossTxnIds.size) return;
    const wrong = (t) => t.type === "sell" && t.pnl > 0 && t.linkedPnlTxnId != null && lossTxnIds.has(String(t.linkedPnlTxnId));
    if (!stocks.some(s => (s.trades || []).some(wrong))) return;
    upd("stocks", p => p.map(s => (s.trades || []).some(wrong) ? { ...s, trades: s.trades.map(t => wrong(t) ? { ...t, pnl: -t.pnl } : t) } : s));
  }, [stocks, txns, upd]);

  const doSell = useCallback(() => {
    if (!sellF.stockId || !sellF.shares) return;
    const shares = +sellF.shares, proceeds = +sellF.totalProceeds || 0, fee = +sellF.fee || 0;
    const st = stocks.find(s => s.id === sellF.stockId);
    const sellPrice = shares > 0 ? proceeds / shares : 0;
    const stSumEntry = st ? { avgCost: (() => {
      const buys = (st.trades||[]).filter(t=>t.type==="buy");
      const bSh = buys.reduce((s,t)=>s+t.shares,0);
      const cost = buys.reduce((s,t)=>s+t.shares*t.price+(t.fee||0),0);
      return bSh > 0 ? cost / bSh : 0;
    })() } : null;
    const entryPrice = stSumEntry?.avgCost || 0;
    const stopLoss = (st?.stopLossPct && entryPrice > 0) ? entryPrice * (1 - st.stopLossPct / 100) : null;
    const rValue = (stopLoss != null && entryPrice > 0 && entryPrice !== stopLoss) ? (sellPrice - entryPrice) / Math.abs(entryPrice - stopLoss) : null;
    const brokeDiscipline = stopLoss != null ? (entryPrice > stopLoss ? sellPrice < stopLoss : sellPrice > stopLoss) : false;
    const linkedTxnId = (sellF.returnAcc && proceeds) ? Date.now() : null;
    const linkedPnlTxnId = (sellF.pnl && +sellF.pnl !== 0) ? Date.now() + 1 : null;
    // 美股：記下賣出當時的匯率；錢回到台幣帳戶要換成台幣，損益（pnl）存台幣、含匯率影響
    const isUS = st?.market === "US";
    const fx = isUS ? (+sellF.fxRate > 0 ? +sellF.fxRate : (rates.USD || 1)) : 1;
    const accAmt = stockAmtInAcc(proceeds - fee, isUS ? "USD" : "TWD", fx, accs.find(a => a.name === sellF.returnAcc), rates);
    upd("stocks", p => p.map(s => s.id === sellF.stockId ? { ...s, trades:[...(s.trades||[]), { id:"t"+Date.now(), type:"sell", shares, price: sellPrice, fee, ...(isUS ? { fxRate:fx, pnlCur:"TWD" } : {}), accAmt, date:TODAY, emotion:sellF.emotion||"", pnl:(sellF.pnlType === "expense" ? -1 : 1) * (+sellF.pnl||0), entryPrice, stopLoss, rValue, brokeDiscipline, linkedTxnId, linkedAcc: sellF.returnAcc||null, linkedPnlTxnId }] } : s));
    if (sellF.returnAcc && proceeds) {
      updMulti({
        accs: p => p.map(a => a.name === sellF.returnAcc ? { ...a, bal:a.bal + accAmt } : a),
        txns: p => [...p, { id:linkedTxnId, type:"transfer", cat:"股票", amt:accAmt, desc:`賣出 ${st?.ticker||""}`, acc:st?.acc||"", toAcc:sellF.returnAcc, date:TODAY, tags:"#股票" }],
      });
    }
    if (sellF.pnl && +sellF.pnl !== 0) {
      upd("txns", p => [...p, { id:linkedPnlTxnId, type:sellF.pnlType, cat:sellF.pnlType==="income"?"投資收益":"其他", amt:+sellF.pnl, desc:`${st?.ticker||""} 賣出損益`, acc:sellF.returnAcc||"", date:TODAY, tags:"#股票", noBalanceEffect:true }]);
    }
    setSellF({ stockId:"",shares:"",price:"",totalProceeds:"",fee:"",pnl:"",pnlType:"income",returnAcc:"",emotion:"",fxRate:"" }); close();
  }, [sellF, stocks, upd, updMulti, accs, rates]);

  /* ── 刪除交易紀錄：連動退回帳戶餘額（買進退回成本、賣出扣掉收回的錢），並清掉對應的轉帳/損益紀錄 ── */
  const deleteTrade = useCallback((stockId, tradeId) => {
    const st = stocks.find(s => s.id === stockId);
    const t = st?.trades.find(x => x.id === tradeId);
    updMulti({
      stocks: p => p.map(s => s.id === stockId ? { ...s, trades: s.trades.filter(x => x.id !== tradeId) } : s),
      txns: p => p.filter(x => x.id !== t?.linkedTxnId && x.id !== t?.linkedPnlTxnId),
      accs: p => {
        if (!t || !t.linkedTxnId || !t.linkedAcc) return p;
        return p.map(a => {
          if (a.name !== t.linkedAcc) return a;
          // accAmt＝當初帳戶實際扣/入的金額（帳戶幣別，美股已換過匯率）；舊紀錄沒有就照原本的算法
          if (t.type === "buy") return { ...a, bal: a.bal + (t.accAmt != null ? t.accAmt : t.totalCost) }; // 買進時扣了多少，刪除要還回去
          if (t.type === "sell") return { ...a, bal: a.bal - (t.accAmt != null ? t.accAmt : t.totalCost != null ? t.totalCost : (t.price*t.shares - (t.fee||0))) }; // 賣出時加了多少，刪除要扣回去
          return a;
        });
      },
    });
  }, [stocks, updMulti]);

  /* ── 更新個股的停損價 / 產業別標記 ── */
  const updateStockMeta = useCallback((stockId, patch) => {
    upd("stocks", p => p.map(s => s.id === stockId ? { ...s, ...patch } : s));
  }, [upd]);

  /* ── 以下為介面完整性保留的安全空實作（各檔案內已用 upd() 就地處理，不會被實際呼叫）── */
  const doInit = useCallback(() => {}, []);
  const addDebt = useCallback(() => {}, []);

  /* ── 讀取股價 ── */
  const fetchPrice = useCallback(async (ticker, market) => {
    const sym = market === "TW" ? `${ticker}.TW` : ticker;
    // v7/quote 從 2024 年底起被 Yahoo 陸續封鎖，現在大多回 401，優先試 v8/chart（還在正常運作），v7 留著當最後備援
    const yahooV8 = `https://query2.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=2d`;
    const yahooV7 = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${sym}&fields=regularMarketPrice,shortName,longName`;
    // corsproxy.io 免費版現在只給 localhost 用，部署到真正網域基本上打不通，排到最後、優先試其他還能用的
    const proxies = [
      (url) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
      (url) => `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`,
      (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
    ];
    for (const makeProxy of proxies) {
      for (const apiUrl of [yahooV8, yahooV7]) {
        try {
          const r = await fetch(makeProxy(apiUrl), { signal:AbortSignal.timeout(7000) });
          if (!r.ok) continue;
          const raw = await r.text();
          let d; try { const j = JSON.parse(raw); d = j.contents ? JSON.parse(j.contents) : j; } catch { continue; }
          const v7result = d?.quoteResponse?.result?.[0];
          if (v7result?.regularMarketPrice) return { price: v7result.regularMarketPrice, name: v7result.shortName || v7result.longName || ticker, sym, chgPct: v7result.regularMarketChangePercent };
          const meta = d?.chart?.result?.[0]?.meta;
          if (meta?.regularMarketPrice) {
            // range=2d 時 chartPreviousClose 是「前兩天」的收盤，不能拿來算漲跌；改用日K裡倒數第二根的收盤（也就是昨收）
            const closes = (d.chart.result[0].indicators?.quote?.[0]?.close || []).filter(v => v != null);
            const prev = closes.length >= 2 ? closes[closes.length - 2] : null;
            return { price: meta.regularMarketPrice, name: meta.shortName || meta.longName || ticker, sym, chgPct: prev ? Math.round((meta.regularMarketPrice - prev) / prev * 10000) / 100 : undefined };
          }
        } catch { continue; }
      }
    }
    return null;
  }, []);

  /* live=true（手動按「更新報價」）：每一檔都即時查一次，不只靠後端排程那份 stock_prices.json——
     那份要等 GitHub 排程跑才會更新，實際上常常隔一兩個小時才跑一次，按了按鈕價格也不會變。
     即時查不到的才保留 stock_prices.json 的價格當備援。 */
  const fetchAllPrices = useCallback(async (stockList, { live = false } = {}) => {
    const list = stockList || stocks;
    if (!list || list.length === 0) return;
    // ① stock_prices.json：固定追蹤的幾檔，有盤中高低點、成交量、法人資料
    const jsonHit = new Map();
    try {
      const base = window.location.origin + window.location.pathname.replace(/\/[^/]*$/, "/");
      const res = await fetch(`${base}stock_prices.json?t=${Date.now()}`, { signal:AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = await res.json();
        list.forEach(s => {
          const keys = [`${s.ticker}.TW`, s.ticker, s.ticker.toUpperCase(), `${s.ticker}.US`];
          const item = keys.map(k => data[k]).find(v => v?.price);
          if (item) jsonHit.set(s.id, item);
        });
      }
    } catch {}
    // ② 全市場報價（quotes/）：所有台股、美股都有，只下載用得到的那幾份；不用再手動把持股加進追蹤清單
    const notInJson = list.filter(s => !jsonHit.has(s.id));
    // 固定追蹤的那幾檔也一起查：台股順便拿官方中文名（Yahoo 給的是英文），所有股票都順便拿產業別
    const bulk = await getBulkQuotes(list);
    const bulkTime = new Date().toLocaleTimeString("zh-TW");
    if (jsonHit.size || bulk.size) upd("stocks", p => p.map(s => {
      if (!list.some(x => x.id === s.id)) return s; // 不在這次要更新的範圍內，原樣保留
      const item = jsonHit.get(s.id);
      // 產業別自動判斷存在 autoSector，使用者自己填的 sector 永遠優先，不會被蓋掉
      const autoSector = bulk.get(`${s.market}:${s.ticker}`)?.sector;
      if (autoSector && autoSector !== s.autoSector) s = { ...s, autoSector };
      if (item) return { ...s, curPrice:item.price, name:(s.market !== "US" && bulk.get(`${s.market}:${s.ticker}`)?.name) || item.name || s.name, lastUpdated:item.updated||"", _extra: { high:item.high, low:item.low, vol:item.vol, chgPct:item.chgPct, institutional:item.institutional, institutional_date:item.institutional_date } };
      const q = bulk.get(`${s.market}:${s.ticker}`);
      // 台股用官方中文名；美股名稱很長，使用者自己取的名字優先
      if (q) return { ...s, curPrice:q.price, name: s.market === "US" ? (s.name || q.name) : (q.name || s.name), lastUpdated:bulkTime, _extra:{ ...(s._extra||{}), chgPct:q.chgPct } };
      return s;
    }));
    // ③ 兩邊都沒有的（剛上市、代號打錯…），或手動按「更新報價」要最即時的，才逐檔即時查
    const remaining = live ? list : notInJson.filter(s => !bulk.has(`${s.market}:${s.ticker}`));
    for (const st of remaining) {
      try {
        const res = await fetchPrice(st.ticker, st.market);
        if (res?.price) upd("stocks", p => p.map(s => s.id===st.id ? {...s, curPrice:res.price, name:res.name||s.name, lastUpdated:new Date().toLocaleTimeString("zh-TW"), ...(res.chgPct != null ? { _extra:{ ...(s._extra||{}), chgPct:res.chgPct } } : {})} : s));
      } catch (e) {
        console.error(`抓 ${st.ticker} 報價失敗`, e); // 單一檔股票抓失敗不該讓後面的股票都抓不到，所以這裡接住錯誤繼續跑下一檔
      }
      await new Promise(r => setTimeout(r, 200));
    }
  }, [stocks, fetchPrice, upd]);

  /* ── 自動記帳 ──
     一定要等雲端資料載入/合併完成（authLoading 變 false）才能跑，不然會有時間差 bug：
     App 一開就先用本機資料自動記一筆訂閱帳，但如果你有登入雲端同步，緊接著雲端資料非同步載入完成後
     會直接整包蓋掉本機資料（覆蓋成登入前、還沒記這筆帳的舊版本），剛記好的訂閱帳就會憑空消失。
     改成等 authLoading 確定結束（不管是有登入、雲端資料蓋完，還是根本沒登入）才開始跑自動記帳，
     這樣記的帳就是根據「最終底定」的資料，不會被蓋掉。 */
  useEffect(() => {
    if (!d || !d.subs || authLoading) return;
    /* 這台裝置綁定過雲端帳號、但這次沒成功跟雲端同步（離線讀不到、或登入被 iPhone 清掉）時先不自動記帳：
       手上的是舊資料，另一台裝置可能已經記過這期，在這裡再記一次就會重複，連錢包也被多扣一次。等成功同步後再跑 */
    const tiedToCloud = localStorage.getItem(DATA_OWNER_KEY) || Object.keys(localStorage).some(k => k.startsWith("finzen_cloudBase_"));
    if (tiedToCloud && !uidRef.current) return;
    const getDueDates = (item, lastDate) => {
      const dates = [];
      const today = new Date(TODAY + "T00:00:00");
      const start = lastDate ? new Date(lastDate + "T00:00:00") : new Date((item.date || TODAY) + "T00:00:00");
      if (item.freq === "week") {
        const wd = +(item.weekday || 1);
        let cur = new Date(start); cur.setDate(cur.getDate() + 1);
        while (cur.getDay() !== wd) cur.setDate(cur.getDate() + 1);
        while (cur <= today) { dates.push(toYmd(cur)); cur = new Date(cur); cur.setDate(cur.getDate() + 7); }
      } else if (item.freq === "year") {
        const mo = +(item.yearMonth || 1) - 1; const dy = +(item.day || 1);
        let cur = new Date(start); cur.setDate(cur.getDate() + 1);
        let yr = cur.getFullYear(); let candidate = new Date(yr, mo, dy);
        if (candidate <= cur) candidate = new Date(yr + 1, mo, dy);
        while (candidate <= today) { dates.push(toYmd(candidate)); candidate = new Date(candidate.getFullYear() + 1, mo, dy); }
      } else {
        const dy = +(item.day || 1);
        let cur = new Date(start); cur.setDate(cur.getDate() + 1);
        let yr = cur.getFullYear(), mo = cur.getMonth(); let candidate = new Date(yr, mo, dy);
        if (candidate <= cur) { mo++; if (mo > 11) { mo = 0; yr++; } candidate = new Date(yr, mo, dy); }
        while (candidate <= today) { dates.push(toYmd(candidate)); mo++; if (mo > 11) { mo = 0; yr++; } candidate = new Date(yr, mo, dy); }
      }
      return dates;
    };
    let newTxns = [];
    let newPools = [];
    (d.subs || []).filter(s => s.active).forEach(s => {
      const lastDate = s.lastBilled || null; const dues = getDueDates(s, lastDate);
      dues.forEach(date => {
        if (s.deferExpense && s.freq === "year") {
          // id 用「哪個訂閱＋哪一天」組成，兩台裝置記到同一期會是同一個 id，同步合併時當成同一筆，不會變兩筆
          const originId = `auto_${s.id}_${date}`;
          const poolId = "ep" + originId;
          newTxns.push({ id: originId, type: "transfer", cat: "帳戶調整", amt: s.amt, desc: `年繳分攤：${s.name}（共 ${s.amt}）`, acc: s.acc || "", date, tags: "#分攤認列", autoSrc: s.id });
          newPools.push({ id: poolId, desc: s.name, cat: s.cat || "訂閱", totalAmt: s.amt, monthlyAmt: Math.round(s.amt / 12), recognized: 0, startDate: date, acc: s.acc || "", subId: s.id, originTxnId: originId });
        } else {
          newTxns.push({ id: `auto_${s.id}_${date}`, type: "expense", cat: s.cat || "訂閱", amt: s.amt, desc: s.name, acc: s.acc || "", date, tags: "#自動記帳", autoSrc: s.id });
        }
      });
      if (dues.length > 0) upd("subs", p => p.map(x => x.id === s.id ? { ...x, lastBilled: dues[dues.length - 1] } : x));
    });
    (d.bills || []).filter(b => b.active).forEach(b => {
      const lastDate = b.lastBilled || null; const dues = getDueDates(b, lastDate);
      dues.forEach(date => { newTxns.push({ id: `auto_${b.id}_${date}`, type: "expense", cat: b.cat || "家居", amt: b.amt, desc: b.name, acc: b.acc || "", date, tags: "#自動記帳", autoSrc: b.id }); });
      if (dues.length > 0) upd("bills", p => p.map(x => x.id === b.id ? { ...x, lastBilled: dues[dues.length - 1] } : x));
    });
    if (newTxns.length > 0) {
      newTxns.forEach(t => {
        if (t.acc) {
          if (t.acc.startsWith("bucket:")) {
            const bucketId = t.acc.slice(7);
            const bucket = (d.buckets || []).find(bk => bk.id === bucketId);
            if (bucket) {
              upd("buckets", p => (p||[]).map(bk => bk.id === bucketId ? { ...bk, allocated: Math.max(0, bk.allocated - t.amt) } : bk));
              const parentAcc = (d.accs || []).find(a => a.id === bucket.accId);
              if (parentAcc) {
                if (parentAcc.type === "credit") upd("accs", p => p.map(a => a.id===parentAcc.id ? {...a, payable:(a.payable||0)+t.amt} : a));
                else upd("accs", p => p.map(a => a.id===parentAcc.id ? {...a, bal:a.bal-t.amt} : a));
              }
            }
          } else {
            const acc = (d.accs || []).find(a => a.name === t.acc);
            if (acc) {
              if (acc.type === "credit") upd("accs", p => p.map(a => a.name===t.acc ? {...a, payable:(a.payable||0)+t.amt} : a));
              else upd("accs", p => p.map(a => a.name===t.acc ? {...a, bal:a.bal-t.amt} : a));
            }
          }
        }
      });
      upd("txns", p => [...p, ...newTxns]);
    }
    if (newPools.length > 0) {
      upd("expensePools", p => [...(p || []), ...newPools]);
    }

    /* ── 每月自動認列費用分攤池（年繳訂閱分12個月認列）── */
    const allPools = [...(d.expensePools || []), ...newPools];
    const today = new Date(TODAY + "T00:00:00");
    const existingTxns = d.txns || [];
    const recogTxns = [];
    const poolUpdates = [];
    allPools.forEach(pool => {
      if (pool.recognized >= pool.totalAmt) return;
      const start = new Date(pool.startDate);
      const skipped = pool.skippedMonths || [];
      let recognized = 0;
      for (let m = 0; m < (pool.installments || 12); m++) {
        const cur = new Date(start.getFullYear(), start.getMonth() + m, start.getDate());
        if (cur > today) break;
        const ym = `${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,"0")}`;
        const amt = Math.min(pool.monthlyAmt, pool.totalAmt - recognized);
        if (skipped.includes(ym)) continue; // 使用者手動刪過這個月的認列，不要自動補回來
        const already = existingTxns.some(t => t.poolId === pool.id && t.date.slice(0, 7) === ym) || recogTxns.some(t => t.poolId === pool.id && t.date.slice(0, 7) === ym);
        if (already) { recognized += amt; continue; }
        recogTxns.push({ id: `rec_${pool.id}_${ym}`, type: "expense", cat: pool.cat, amt, desc: `分攤：${pool.desc}`, acc: pool.acc || "", date: ym + "-" + String(start.getDate()).padStart(2,"0"), tags: "#分攤認列", autoSrc: pool.subId, noBalanceEffect:true, poolId: pool.id, poolType:"expense" });
        recognized += amt;
      }
      if (recognized !== pool.recognized) poolUpdates.push({ id: pool.id, recognized });
    });
    if (recogTxns.length > 0) upd("txns", p => [...p, ...recogTxns]);
    if (poolUpdates.length > 0) upd("expensePools", p => (p || []).map(x => { const u = poolUpdates.find(y => y.id === x.id); return u ? { ...x, recognized:u.recognized } : x; }));
  }, [authLoading]);

  useEffect(() => { if (stocks.length > 0) fetchAllPrices(stocks); }, [stocks.length]);
  /* 每次切換到投資頁，都順手重新抓一次最新報價，不用每次都記得自己按更新報價按鈕 */
  useEffect(() => { if (tab === "invest") { if (stocks.length > 0) fetchAllPrices(stocks); if (watchStocks.length > 0) refreshWatchStocks(); } }, [tab]);

  /* ── 一次性遷移：把舊的認列/分攤紀錄回溯補上 poolId 等欄位，讓刪除時能正確退回分攤池 ── */
  useEffect(() => {
    if (authLoading) return; // 同樣的雲端同步時間差問題，要等資料底定才能動它
    const needsMigration = txns.some(t => (t.tags === "#認列" || t.tags === "#分攤認列" || t.tags === "#認列調整") && t.poolId == null);
    if (!needsMigration) return;
    const patched = txns.map(t => {
      if (t.poolId != null) return t;
      if (t.tags === "#分攤認列" && t.autoSrc) {
        const pool = expensePools.find(p => p.subId === t.autoSrc);
        if (pool) return { ...t, poolId: pool.id, poolType:"expense", noBalanceEffect:true };
      }
      if (t.tags === "#認列" && t.desc?.startsWith("認列：")) {
        const label = t.desc.slice(3);
        const pool = pools.find(p => p.desc === label);
        if (pool) return { ...t, poolId: pool.id, poolType:"income", noBalanceEffect:true };
      }
      if (t.tags === "#認列調整") {
        if (t.desc?.startsWith("認列調整：")) {
          const pool = pools.find(p => p.desc === t.desc.slice(5));
          if (pool) return { ...t, poolId: pool.id, poolType:"income", noBalanceEffect:true, recognizedDiff: t.type === "income" ? t.amt : -t.amt };
        }
        if (t.desc?.startsWith("分攤調整：")) {
          const pool = expensePools.find(p => p.desc === t.desc.slice(5));
          if (pool) return { ...t, poolId: pool.id, poolType:"expense", noBalanceEffect:true, recognizedDiff: t.type === "expense" ? t.amt : -t.amt };
        }
      }
      return t;
    });
    if (patched.some((t, i) => t !== txns[i])) upd("txns", () => patched);
  }, [txns, pools, expensePools, upd, authLoading]);

  /* ── 一次性遷移：舊版目標優先級(0一般/1優先/2最優先，數字越大越優先)轉換成新制(1-10，數字越小越優先)，並補上預設 goalType ── */
  useEffect(() => {
    if (authLoading) return; // 同樣的雲端同步時間差問題，要等資料底定才能動它
    const needsMigration = goals.some(g => g.priorityMigrated !== true);
    if (!needsMigration) return;
    const remap = { 0:10, 1:5, 2:1 };
    const patched = goals.map(g => g.priorityMigrated === true ? g : {
      ...g,
      priority: remap[g.priority] != null ? remap[g.priority] : (g.priority || 5),
      goalType: g.goalType || "sinking",
      priorityMigrated: true,
    });
    upd("goals", () => patched);
  }, [goals, upd, authLoading]);

  /* ── 一次性清理：訂閱本尊已經被刪掉、但年繳分攤池沒有一起清掉的孤兒紀錄（舊版刪除訂閱時沒連動清理造成的），
     這種孤兒池的 totalAmt/recognized 常常是壞掉的（例如 totalAmt 被改成 0 但 recognized 還留著），會讓「年繳分攤中」總額算錯 ── */
  useEffect(() => {
    if (authLoading) return; // 同樣的雲端同步時間差問題，要等資料底定才能動它
    const subIds = new Set(subs.map(s => s.id));
    const orphans = expensePools.filter(p => p.subId && !subIds.has(p.subId));
    if (orphans.length === 0) return;
    const orphanIds = new Set(orphans.map(p => p.id));
    upd("expensePools", p => (p||[]).filter(x => !orphanIds.has(x.id)));
  }, [subs, expensePools, upd, authLoading]);

  /* ── 財務核心計算邏輯 ── */
  const visA = useMemo(() => accs.filter(a => a.type !== "credit" && a.vis), [accs]);
  const totDebt = useMemo(() => accs.filter(a => a.type === "credit" && a.vis).reduce((s, c) => s + (c.payable || 0), 0), [accs]);
  const totRec = useMemo(() => debts.filter(x => x.type === "receivable" && !x.settled).reduce((s, x) => s + (x.amt - (x.installPaidAmt||0)), 0), [debts]);
  const totPay = useMemo(() => debts.filter(x => x.type === "payable" && !x.settled).reduce((s, x) => s + (x.amt - (x.installPaidAmt||0)), 0), [debts]);
  const monthlyEquiv = (item) => item.freq === "year" ? item.amt / 12 : item.freq === "week" ? item.amt * (52/12) : item.amt;
  const subsMo = useMemo(() => subs.filter(s => s.active).reduce((s, x) => s + monthlyEquiv(x), 0), [subs]);
  const billsMo = useMemo(() => (bills || []).filter(b => b.active).reduce((s, x) => s + monthlyEquiv(x), 0), [bills]);
  const totPools = useMemo(() => pools.reduce((s, p) => s + (p.totalAmt - p.recognized), 0), [pools]);
  const totExpensePools = useMemo(() => expensePools.reduce((s, p) => s + (p.totalAmt - p.recognized), 0), [expensePools]);

  /* ── 每月存錢目標（提醒自己這個月/下個月要存多少錢到哪個帳戶）。用 slotKey 區分同一個月的多筆目標
     （slotKey 不給＝手動設定的單一「這個月存錢目標」；slotKey=目標id＝分流引擎套用到特定專案；slotKey="reserve"＝預備金）── */
  const savingsTargets = d.savingsTargets || [];
  const setSavingsTarget = useCallback((ym, accId, bucketId, amount, note, slotKey) => {
    const key = slotKey || null;
    upd("savingsTargets", p => {
      const rest = (p||[]).filter(x => !(x.ym === ym && (x.slotKey||null) === key));
      if (!amount || +amount <= 0) return rest;
      return [...rest, { id:"sv"+ym+"_"+(key||"main"), ym, slotKey:key, accId:accId||null, bucketId:bucketId||null, amount:+amount, note:note||"" }];
    });
  }, [upd]);
  /* ── 一次套用一個目標的「多重分流目的地」：一口氣把這個目標在這個月的舊分流全部清掉、換成新的一組，
     可能是好幾筆（每個目的地一筆，同一個 slotKey），不會像逐筆呼叫 setSavingsTarget 那樣互相覆蓋掉 ── */
  const applyGoalAllocation = useCallback((ym, goalId, note, destinations) => {
    upd("savingsTargets", p => {
      const rest = (p||[]).filter(x => !(x.ym === ym && x.slotKey === goalId));
      const rows = (destinations||[]).filter(d => d.amount > 0).map((d, i) => ({
        id:`sv${ym}_${goalId}_${i}`, ym, slotKey:goalId, accId:d.accId||null, bucketId:d.bucketId||null, amount:+d.amount, note:note||""
      }));
      return [...rest, ...rows];
    });
  }, [upd]);
  const removeSavingsTarget = useCallback((ym, slotKey) => {
    const key = slotKey || null;
    upd("savingsTargets", p => (p||[]).filter(x => !(x.ym===ym && (x.slotKey||null)===key)));
  }, [upd]);
  /* 這個月套用到某個目標的存錢金額——一個目標可能同時分流到好幾個目的地（好幾筆同 slotKey 的記錄），這裡加總回傳 */
  const getGoalSavingsTarget = useCallback((ym, goalId) => {
    const rows = savingsTargets.filter(x => x.ym===ym && x.slotKey===goalId);
    return rows.length ? rows.reduce((s,x)=>s+x.amount,0) : null;
  }, [savingsTargets]);
  /* 目標的分流目的地清單：優先用 g.splits（多目的地，按比例或固定金額拆），沒設定就退回單一目的地（accIds[0]/bucketIds[0]，100%），
     這樣舊資料、沒設定過分流比例的目標完全不受影響 */
  const resolveGoalDestinations = useCallback((g, totalAmt) => {
    const total = Math.max(0, +totalAmt || 0);
    const splits = (g.splits||[]).filter(s => s.accId || s.bucketId);
    if (!splits.length) {
      const accId = g.accIds?.[0] || null;
      const bucketId = !accId ? (g.bucketIds?.[0] || null) : null;
      return total > 0 ? [{ accId, bucketId, amount: total }] : [];
    }
    let remaining = total;
    const results = [];
    // 固定金額的先扣（不超過剩餘總額），剩下的再依比例分給百分比模式的目的地
    splits.filter(s => s.mode === "fixed").forEach(s => {
      const amt = Math.min(Math.max(0, +s.value || 0), remaining);
      if (amt > 0) { results.push({ accId:s.accId||null, bucketId:s.accId?null:(s.bucketId||null), amount:Math.round(amt) }); remaining -= amt; }
    });
    const pctSplits = splits.filter(s => s.mode !== "fixed");
    const pctTotal = pctSplits.reduce((s,x)=>s+(Math.max(0,+x.value||0)),0);
    if (pctSplits.length) {
      pctSplits.forEach(s => {
        const share = pctTotal > 0 ? (Math.max(0,+s.value||0) / pctTotal) : (1/pctSplits.length);
        const amt = Math.round(remaining * share);
        if (amt > 0) results.push({ accId:s.accId||null, bucketId:s.accId?null:(s.bucketId||null), amount:amt });
      });
    }
    return results;
  }, []);

  const curYm = TODAY.slice(0,7);
  const nextYm = (() => { const d2 = new Date(TODAY + "T00:00:00"); d2.setMonth(d2.getMonth()+1); return toYmd(d2).slice(0,7); })();
  /* ── 掃入紀錄：記錄「非勞務收入」「月底剩餘」已經掃過多少，避免同一筆錢被重複掃兩次 ── */
  const sweptAmounts = d.sweptAmounts || {};
  const getSweptAmount = useCallback((ym, kind) => (sweptAmounts[ym]?.[kind]) || 0, [sweptAmounts]);
  const addSweptAmount = useCallback((ym, kind, amt) => {
    upd("sweptAmounts", p => ({ ...(p||{}), [ym]: { ...(p?.[ym]||{}), [kind]: ((p?.[ym]?.[kind])||0) + (+amt||0) } }));
  }, [upd]);
  const savingsProgress = useCallback((target) => {
    if (!target) return 0;
    const accName = target.accId ? accs.find(a=>a.id===target.accId)?.name : null;
    const bucket = target.bucketId ? buckets.find(b=>b.id===target.bucketId) : null;
    if (bucket) {
      const hist = (bucket.history||[]).filter(h => h.date.slice(0,7) <= target.ym).sort((a,b)=>a.date.localeCompare(b.date));
      const startHist = (bucket.history||[]).filter(h => h.date.slice(0,7) < target.ym).sort((a,b)=>b.date.localeCompare(a.date))[0];
      const endVal = hist[hist.length-1]?.allocated ?? bucket.allocated;
      const startVal = startHist?.allocated ?? 0;
      return Math.max(0, endVal - startVal);
    }
    if (!accName) return 0;
    return txns.filter(t => t.date.slice(0,7) === target.ym).reduce((s,t) => {
      if (t.type === "transfer" && t.toAcc === accName) return s + t.amt;
      if (t.type === "income" && t.acc === accName) return s + t.amt;
      return s;
    }, 0);
  }, [accs, buckets, txns]);
  const curSavingsTarget = savingsTargets.find(x => x.ym === curYm && !x.slotKey);
  const nextSavingsTarget = savingsTargets.find(x => x.ym === nextYm && !x.slotKey);
  /* 這個月由分流引擎套用到各專案／預備金的存錢目標（slotKey 有值的那些） */
  const curYmGoalTargets = savingsTargets.filter(x => x.ym === curYm && x.slotKey);
  const showNextMonthReminder = new Date(TODAY).getDate() >= 24 && !nextSavingsTarget;

  const cashBal = useMemo(() => accs.filter(a => a.type !== "credit" && a.type !== "investment" && a.vis).reduce((s, a) => s + toTWD(a.bal, a.cur, rates), 0), [accs, rates]);

  // ── 持股成本計算採加權平均法：totalCost 代表「目前剩下股數」的成本，不是歷史買進總花費 ──
  // 賣出只會減少股數，不會改變每股平均成本；賣光了（totalSh=0）成本就會自然歸零，
  // 不會出現「明明賣光了、卻還顯示一大筆帳面虧損」的怪狀況（之前的算法是這裡的舊 bug）
  const stSum = useMemo(() => stocks.map(st => {
    const buys  = st.trades.filter(t => t.type==="buy");
    const sells = st.trades.filter(t => t.type==="sell");
    const bSh   = buys.reduce((s,t)=>s+t.shares,0);
    const sSh   = sells.reduce((s,t)=>s+t.shares,0);
    const initSh = st.manualShares != null ? st.manualShares : 0;
    const totalSh = st.manualShares != null ? Math.max(0, initSh + bSh - sSh) : Math.max(0, bSh - sSh);
    const initCost = st.manualTotalCost != null ? st.manualTotalCost : 0;
    const tradesCost = buys.reduce((s,t)=>s+t.shares*t.price+(t.fee||0), 0);
    const everSh = initSh + bSh; // 有史以來累積買進（含手動初始持股）的股數
    const everCost = initCost + tradesCost; // 對應的總花費
    const avgCost = everSh > 0 ? everCost / everSh : (st.manualAvgCost || 0); // 加權平均每股成本，賣出不改變它
    const totalCost = avgCost * totalSh; // 剩下股數對應的成本，賣光了自然變 0
    const mv  = totalSh * (st.curPrice||0);
    const upnl = mv - totalCost;
    // ── 台幣口徑：成本用買進當時的匯率、市值用現在的匯率（台股兩個匯率都是 1，跟原幣一樣）──
    const fxNow = tradeFx(null, st, rates);
    const initFx = +st.manualFxRate > 0 && st.market === "US" ? +st.manualFxRate : fxNow;
    const everCostTWD = initCost * initFx + buys.reduce((s,t)=>s+(t.shares*t.price+(t.fee||0))*tradeFx(t, st, rates), 0);
    const avgCostTWD = everSh > 0 ? everCostTWD / everSh : avgCost * fxNow;
    const totalCostTWD = avgCostTWD * totalSh;
    const mvTWD = mv * fxNow;
    const upnlTWD = mvTWD - totalCostTWD;
    const fxPnl = totalCost * fxNow - totalCostTWD; // 匯率損益：同樣的美元成本，現在換回台幣比當初多（少）多少
    const realizedTWD = sells.reduce((s,t)=>s+tradePnlTWD(t, st, rates), 0);
    return {...st, totalSh, totalCost, avgCost, mv, upnl, totalCostTWD, avgCostTWD, mvTWD, upnlTWD, fxPnl, realizedTWD};
  }), [stocks, rates]);

  // 美股的 mv/totalCost 是美元，加總一律用台幣口徑的 mvTWD/totalCostTWD（成本用買進當時的匯率）
  const stTotMv = useMemo(() => stSum.reduce((s, x) => s + x.mvTWD, 0), [stSum]);
  const stTotCost = useMemo(() => stSum.reduce((s, x) => s + x.totalCostTWD, 0), [stSum]);

  /* ── 每日投資波動：每個交易日記一筆投資組合的快照（全部換算成台幣），用前後兩天相減畫出每天賺賠 ──
     pnl＝未實現損益＋已實現損益：只用未實現的話，賣掉賺錢的股票那天會被算成「虧了」 */
  const portfolioNow = useMemo(() => {
    let mv = 0, cost = 0, realized = 0, fxPnl = 0, ready = true, hasHoldings = false;
    stSum.forEach(s => {
      if (s.totalSh > 0) { hasHoldings = true; if (!(s.curPrice > 0)) ready = false; }
      mv += s.mvTWD;
      cost += s.totalCostTWD;
      fxPnl += s.fxPnl;
      // 賣得的錢用賣出當時的匯率換台幣，減掉台幣成本（買進當時的匯率）
      (s.trades || []).forEach(t => { if (t.type === "sell") realized += (t.price * t.shares - (t.fee || 0)) * tradeFx(t, s, rates) - s.avgCostTWD * t.shares; });
    });
    return { mv: Math.round(mv), cost: Math.round(cost), pnl: Math.round(mv - cost + realized), fxPnl: Math.round(fxPnl), ready, hasHoldings };
  }, [stSum, rates]);
  /* 快照記在哪一天：報價每個交易日 13:50 更新，所以 13:50 以前看到的是前一個交易日的收盤，記在前一個交易日 */
  useEffect(() => {
    if (authLoading || !portfolioNow.ready || !portfolioNow.hasHoldings) return;
    const now = new Date(Date.now() + 8 * 3600 * 1000); // 台灣時間（用 UTC 欄位讀）
    const afterUpdate = now.getUTCHours() * 60 + now.getUTCMinutes() >= 13 * 60 + 50;
    if (!(now.getUTCDay() >= 1 && now.getUTCDay() <= 5 && afterUpdate)) now.setUTCDate(now.getUTCDate() - 1);
    while (now.getUTCDay() === 0 || now.getUTCDay() === 6) now.setUTCDate(now.getUTCDate() - 1);
    const date = now.toISOString().slice(0, 10);
    const hist = d.portfolioHistory || [];
    const last = hist[hist.length - 1];
    const { mv, cost, pnl } = portfolioNow;
    if (last && last.date === date && last.mv === mv && last.cost === cost && last.pnl === pnl) return; // 沒變
    if (last && last.date < date && last.mv === mv && last.pnl === pnl) return; // 國定假日之類，價格完全沒動，不多記一筆
    upd("portfolioHistory", p => [...(p || []).filter(x => x.date !== date), { id:date, date, mv, cost, pnl }]
      .sort((a, b) => a.date.localeCompare(b.date)).slice(-400));
  }, [portfolioNow, authLoading]);

  
  /* 總資產＝現金＋金融卡（帳戶餘額）＋證券帳戶（持股成本；開了「總資產計入未實現損益」就用市值）。
     證券帳戶不能用帳戶自己的 bal：買股票時錢是從銀行帳戶扣掉、變成股票，不會加進證券帳戶的 bal，
     之前用 bal 算，每買一次股票總資產就憑空少一筆，也跟錢包下面「證券帳戶」那欄（持股成本）對不起來。
     每檔股票依市場換台幣（美股是美元），不看帳戶幣別，台幣帳戶裡放美股（複委託）也不會算錯 */
  const totAssets = useMemo(() => {
    const excludedBucketTotal = buckets.filter(b => b.vis === false).reduce((s, b) => {
      const acc = visA.find(a => a.id === b.accId);
      if (!acc || acc.type === "investment") return s; // 帳戶本身沒算進來、或證券帳戶（不看 bal）就不用扣
      return s + toTWD(b.allocated, acc.cur || "TWD", rates);
    }, 0);
    const accBal = visA.filter(a => a.type !== "investment").reduce((s, a) => s + toTWD(a.bal, a.cur, rates), 0) - excludedBucketTotal;
    const allNames = new Set(accs.map(a => a.name)), visNames = new Set(visA.map(a => a.name));
    const stockVal = stSum.filter(st => st.totalSh > 0 && (visNames.has(st.acc) || !allNames.has(st.acc))) // 隱藏帳戶裡的不算；沒掛帳戶的照算
      .reduce((s, st) => s + (useMvForAssets && st.mv > 0 ? st.mvTWD : st.totalCostTWD), 0);
    return accBal + stockVal;
  }, [visA, rates, useMvForAssets, stSum, buckets, accs]);

  const netWorth = totAssets - totDebt - totPay + totRec;
  const allocPie = useMemo(() => {
    const typeLabel = { cash:"現金", debit:"金融卡", investment:"證券帳戶", credit:"信用卡" };
    const byType = {};
    visA.forEach(a => { byType[a.type] = (byType[a.type] || 0) + toTWD(a.bal, a.cur, rates); });
    return Object.entries(byType).map(([type, value]) => ({ name: typeLabel[type] || type, value })).filter(x => x.value > 0);
  }, [visA, rates]);
  const holdPie = useMemo(() => {
    const map = {};
    stSum.filter(x=>x.totalSh>0).forEach(x => {
      const key = `${x.ticker}_${x.market}`;
      if (!map[key]) map[key] = { name:x.ticker, value:0 };
      map[key].value += x.totalCostTWD;
    });
    return Object.values(map);
  }, [stSum]);

  /* ── 累積投入成本走勢（不是市值！市值需要每天的真實股價，這裡只有買進當下的成本，
     用「今天的市值/成本比」套用回過去每一天算出來的市值曲線只是把成本曲線等比例縮放，會很誤導人，
     真的要看市值走勢請用下面的 dailyGrowth／「每日收盤走勢」，那個才是抓真實歷史股價算的 ── */
  const invGrowth = useMemo(() => {
    const dayMap = {};
    stocks.forEach(st => {
      if (st.manualShares && st.manualTotalCost) {
        const dt = (st.trades?.[0]?.date || TODAY);
        dayMap[dt] = (dayMap[dt]||0) + st.manualTotalCost;
      }
      (st.trades||[]).filter(t=>t.type==="buy").forEach(t => {
        const cost = t.totalCost || (t.shares*(t.price||0)) + (t.fee||0);
        dayMap[t.date] = (dayMap[t.date]||0) + cost;
      });
    });
    const days = Object.keys(dayMap).sort();
    if (!days.length) return [];
    const start = new Date(days[0] + "T00:00:00"), end = new Date(TODAY + "T00:00:00");
    let cumCost = 0;
    const result = [];
    for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate()+1)) {
      const dateStr = toYmd(cur);
      cumCost += (dayMap[dateStr] || 0);
      result.push({ m:`${cur.getMonth()+1}/${cur.getDate()}`, cost:Math.round(cumCost) });
    }
    return result;
  }, [stocks]);

  const [dailyGrowth, setDailyGrowth] = useState([]);
  const [loadingDaily, setLoadingDaily] = useState(false);

  /* ── 抓取單一標的每日收盤價（近一年，日線）── */
  // stock_history.json 一份就有全部追蹤股票，績效頁一次要好幾檔，10 分鐘內共用同一次下載，不要每檔都重抓一次
  const histFileRef = useRef({ at:0, promise:null });
  const fetchDailyHistory = useCallback(async (ticker, market) => {
    const sym = market === "TW" ? `${ticker}.TW` : ticker;
    // 先試後端排程產生的資料，涵蓋到的股票不需要再靠瀏覽器即時去問 Yahoo
    try {
      const cacheHit = histFileRef.current.promise && Date.now() - histFileRef.current.at < 10 * 60 * 1000;
      if (!cacheHit) {
        const base = window.location.origin + window.location.pathname.replace(/\/[^/]*$/, "/");
        histFileRef.current = { at:Date.now(), promise: fetch(`${base}stock_history.json?t=${Date.now()}`, { signal:AbortSignal.timeout(8000) })
          .then(r => r.ok ? r.json() : null).catch(() => null) };
      }
      const data = await histFileRef.current.promise;
      if (!data) histFileRef.current = { at:0, promise:null }; // 失敗不要快取，下次再試
      if (data) {
        const key = market === "TW" ? ticker : ticker.toUpperCase();
        const daily = data[key]?.daily;
        if (daily && daily.length) {
          return daily.map(x => ({ date: new Date(x.t * 1000).toISOString().slice(0, 10), close:x.c }));
        }
      }
    } catch {}
    // 靜態資料沒涵蓋到，才退回瀏覽器即時查詢＋代理伺服器
    const apiUrl = `https://query2.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=1y`;
    const proxies = [
      (url) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
      (url) => `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`,
      (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
    ];
    for (const makeProxy of proxies) {
      try {
        const r = await fetch(makeProxy(apiUrl), { signal:AbortSignal.timeout(8000) });
        if (!r.ok) continue;
        const raw = await r.text();
        let d; try { const j = JSON.parse(raw); d = j.contents ? JSON.parse(j.contents) : j; } catch { continue; }
        const result = d?.chart?.result?.[0];
        const ts = result?.timestamp, closes = result?.indicators?.quote?.[0]?.close;
        if (!ts || !closes) continue;
        return ts.map((t, i) => ({ date: new Date(t * 1000).toISOString().slice(0, 10), close: closes[i] })).filter(x => x.close != null);
      } catch { continue; }
    }
    return [];
  }, []);

  const fetchDailyGrowth = useCallback(async () => {
    const held = stocks.filter(s => (s.trades?.some(t => t.type === "buy")) || s.manualShares);
    if (!held.length) { setDailyGrowth([]); return []; }
    setLoadingDaily(true);
    try {
      const histories = await Promise.all(held.map(s => fetchDailyHistory(s.ticker, s.market)));
      const allDates = new Set();
      histories.forEach(h => h.forEach(x => allDates.add(x.date)));
      const dateList = [...allDates].sort();
      if (!dateList.length) { setDailyGrowth([]); return []; }
      const result = dateList.map(date => {
        let mv = 0;
        held.forEach((s, i) => {
          let shares = s.manualShares || 0;
          (s.trades || []).forEach(t => {
            if (t.date > date) return;
            if (t.type === "buy") shares += t.shares;
            else if (t.type === "sell") shares -= t.shares;
          });
          if (shares <= 0) return;
          const hist = histories[i];
          let price = null;
          for (let j = hist.length - 1; j >= 0; j--) { if (hist[j].date <= date) { price = hist[j].close; break; } }
          if (price != null) mv += shares * price;
        });
        return { date: date.slice(5), mv: Math.round(mv) };
      }).filter(x => x.mv > 0);
      setDailyGrowth(result);
      return result;
    } catch {
      setDailyGrowth([]);
      return [];
    } finally {
      setLoadingDaily(false);
    }
  }, [stocks, fetchDailyHistory]);

  /* ══════════════════════════════════════════════════════
     績效分析 / 風控 / 觀察清單 / 視覺化
  ══════════════════════════════════════════════════════ */

  /* ── 勝率、賺賠比、平均R值 ── */
  const tradeStats = useMemo(() => {
    const sells = [];
    // pnl 統一換成台幣再算平均賺賠，美股跟台股才能放在一起比
    stocks.forEach(s => (s.trades || []).forEach(t => { if (t.type === "sell") sells.push({ ...t, pnl:tradePnlTWD(t, s, rates), pnlCur:"TWD", ticker:s.ticker, name:s.name, market:s.market }); }));
    const wins = sells.filter(t => (t.pnl || 0) > 0);
    const losses = sells.filter(t => (t.pnl || 0) < 0);
    const winRate = sells.length ? (wins.length / sells.length * 100) : null;
    const avgWin = wins.length ? wins.reduce((s,t)=>s+t.pnl,0) / wins.length : 0;
    const avgLoss = losses.length ? losses.reduce((s,t)=>s+t.pnl,0) / losses.length : 0;
    const winLossRatio = avgLoss !== 0 ? Math.abs(avgWin / avgLoss) : null;
    const rTrades = sells.filter(t => t.rValue != null);
    const avgR = rTrades.length ? rTrades.reduce((s,t)=>s+t.rValue,0) / rTrades.length : null;
    const disciplined = sells.filter(t => t.stopLoss != null);
    const brokeStop = disciplined.filter(t => t.brokeDiscipline);
    return { totalSells:sells.length, wins:wins.length, losses:losses.length, winRate, avgWin, avgLoss, winLossRatio, avgR, rCount:rTrades.length, disciplinedCount:disciplined.length, brokeStopCount:brokeStop.length, sells };
  }, [stocks, rates]);

  /* ── 已實現損益總額（Dashboard 用）：把每筆賣出的損益依市場幣別換算成台幣後加總，
     跟總資產／現金水位的算法一致，避免美股跟台股的數字直接相加造成誤導 ── */
  const totalRealizedPnl = useMemo(() => {
    let sum = 0;
    stocks.forEach(s => {
      (s.trades || []).forEach(t => { if (t.type === "sell") sum += tradePnlTWD(t, s, rates); });
    });
    return sum;
  }, [stocks, rates]);

  /* ── 與大盤（0050）績效比較 ── */
  const [benchmarkData, setBenchmarkData] = useState([]);
  const [loadingBenchmark, setLoadingBenchmark] = useState(false);
  const fetchBenchmarkCompare = useCallback(async () => {
    let growth = dailyGrowth;
    if (!growth.length) { growth = await fetchDailyGrowth(); }
    setLoadingBenchmark(true);
    try {
      const hist = await fetchDailyHistory("0050", "TW");
      if (!hist.length || !growth.length) { setBenchmarkData([]); return; }
      const startDate = growth[0]?.date;
      const base = growth[0]?.mv || 1;
      const benchBase = hist.find(h => h.date.slice(5) >= startDate)?.close || hist[0].close;
      const merged = growth.map(d => {
        let benchPrice = null;
        for (let j = hist.length - 1; j >= 0; j--) { if (hist[j].date.slice(5) <= d.date) { benchPrice = hist[j].close; break; } }
        return { date:d.date, portfolio: Math.round((d.mv / base - 1) * 1000) / 10, benchmark: benchPrice ? Math.round((benchPrice / benchBase - 1) * 1000) / 10 : null };
      });
      setBenchmarkData(merged);
    } catch { setBenchmarkData([]); }
    finally { setLoadingBenchmark(false); }
  }, [dailyGrowth, fetchDailyHistory, fetchDailyGrowth]);

  /* ── 自選股（尚未持有，追蹤價格用）── */
  const watchStocks = d.watchStocks || [];
  /* 加入自選股前先檢查同代號+市場是不是已經在清單裡，不然容易不小心按兩次造成重複；
     用 ?. 保護一下，避免清單裡萬一有壞掉/缺欄位的舊資料，讓整個新增功能跟著壞掉 */
  const addWatchStock = useCallback((item) => upd("watchStocks", p => {
    const list = p || [];
    const exists = list.some(w => w?.ticker?.toUpperCase?.() === item.ticker.toUpperCase() && w.market === item.market);
    if (exists) return list;
    return [...list, { id:"ws"+Date.now(), ...item }];
  }), [upd]);
  const removeWatchStock = useCallback((id) => upd("watchStocks", p => (p||[]).filter(x=>x.id!==id)), [upd]);
  const [loadingWatch, setLoadingWatch] = useState(false);
  const [growthBucket, setGrowthBucket] = useState(null);
  const [offsetGoal, setOffsetGoal] = useState(null);
  const [depositGoal, setDepositGoal] = useState(null);
  const refreshWatchStocks = useCallback(async ({ live = false } = {}) => {
    const list = (dRef.current?.watchStocks) || watchStocks; // 用 dRef 讀最新狀態，避免剛加入一支股票、閉包還沒更新就抓不到那支新加的
    if (!list.length) return;
    setLoadingWatch(true);
    try {
      const base = window.location.origin + window.location.pathname.replace(/\/[^/]*$/, "/");
      let data = null;
      try {
        const res = await fetch(`${base}stock_prices.json?t=${Date.now()}`, { signal:AbortSignal.timeout(4000) });
        if (res.ok) data = await res.json();
      } catch {}
      const valid = list.filter(w => w?.ticker); // 保護一下，避免清單裡有壞掉/缺欄位的舊資料讓整批更新都失敗
      const jsonHit = new Map();
      if (data) valid.forEach(w => {
        const keys = [`${w.ticker}.TW`, w.ticker, w.ticker.toUpperCase(), `${w.ticker}.US`];
        const item = keys.map(k => data[k]).find(v => v?.price);
        if (item) jsonHit.set(w.id, item);
      });
      // 全市場報價：自選股通常不在固定追蹤清單裡，從這裡補上（只下載用得到的那幾份）
      const bulk = await getBulkQuotes(valid.filter(w => !jsonHit.has(w.id) || w.market !== "US"));
      if (jsonHit.size || bulk.size) upd("watchStocks", p => (p||[]).map(w => {
        if (!w?.ticker) return w;
        const item = jsonHit.get(w.id);
        if (item) return { ...w, curPrice:item.price, name:(w.market !== "US" && bulk.get(`${w.market}:${w.ticker}`)?.name) || item.name || w.name, _extra:{ chgPct:item.chgPct } };
        const q = bulk.get(`${w.market}:${w.ticker}`);
        if (q) return { ...w, curPrice:q.price, name: w.market === "US" ? (w.name || q.name) : (q.name || w.name), _extra:{ ...(w._extra||{}), chgPct:q.chgPct } };
        return w;
      }));
      const needsLiveLookup = live ? valid : valid.filter(w => !jsonHit.has(w.id) && !bulk.has(`${w.market}:${w.ticker}`));
      // 靜態清單裡沒有的（自選股通常不在你原本的持股清單內），改用即時查詢逐一補上
      for (const w of needsLiveLookup) {
        if (!w?.ticker) continue;
        try {
          const res = await fetchPrice(w.ticker, w.market);
          if (res?.price) upd("watchStocks", p => (p||[]).map(x => x.id===w.id ? { ...x, curPrice:res.price, name:res.name||x.name, ...(res.chgPct != null ? { _extra:{ ...(x._extra||{}), chgPct:res.chgPct } } : {}) } : x));
        } catch (e) { console.error(`抓 ${w.ticker} 報價失敗`, e); }
        await new Promise(r => setTimeout(r, 200));
      }
    } finally { setLoadingWatch(false); }
  }, [watchStocks, fetchPrice, upd, dRef]);

  /* ── 每日損益熱力圖（近 90 天，依交易記帳的淨收支）── */
  const dailyPnlHeatmap = useMemo(() => {
    const map = {};
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    txns.forEach(t => {
      if (new Date(t.date).getTime() < cutoff) return;
      if (t.type !== "income" && t.type !== "expense") return;
      if (t.cat === "帳戶調整") return;
      map[t.date] = (map[t.date] || 0) + (t.type === "income" ? t.amt : -t.amt);
    });
    return map;
  }, [txns]);

  /* ── 產業/類股分佈（手動標記的 sector 優先，沒填就用全市場報價自動判斷的 autoSector）── */
  const sectorPie = useMemo(() => {
    const map = {};
    stSum.forEach(s => { if (s.totalSh > 0) { const key = s.sector || s.autoSector || "未分類"; map[key] = (map[key] || 0) + (s.mv > 0 ? s.mvTWD : s.totalCostTWD); } });
    return Object.entries(map).map(([name, value]) => ({ name, value })).filter(x => x.value > 0);
  }, [stSum]);

  /* 股息相關：原本在「績效」分頁，之前某次上傳時連同畫面一起被刪掉了，這裡照原本的做法補回來 */
  /* ── 股息估算（用最近一次實際配息 × 持股數，非未來預測日期）── */
  const [dividendEst, setDividendEst] = useState([]);
  const [loadingDiv, setLoadingDiv] = useState(false);
  const fetchDividendEstimate = useCallback(async () => {
    const held = stSum.filter(s => s.totalSh > 0);
    if (!held.length) { setDividendEst([]); return; }
    setLoadingDiv(true);
    try {
      const results = await Promise.all(held.map(async s => {
        const sym = s.market === "US" ? s.ticker : `${s.ticker}.TW`;
        const apiUrl = `https://query2.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=1y&events=div`;
        const proxies = [
          (url) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
          (url) => `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`,
          (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
        ];
        for (const makeProxy of proxies) {
          try {
            const r = await fetch(makeProxy(apiUrl), { signal:AbortSignal.timeout(8000) });
            if (!r.ok) continue;
            const raw = await r.text();
            let d2; try { const j = JSON.parse(raw); d2 = j.contents ? JSON.parse(j.contents) : j; } catch { continue; }
            const divs = d2?.chart?.result?.[0]?.events?.dividends;
            if (!divs) return { ...s, lastDiv:0, annualDiv:0 };
            const vals = Object.values(divs).map(x => x.amount).filter(Boolean);
            if (!vals.length) return { ...s, lastDiv:0, annualDiv:0 };
            const lastDiv = vals[vals.length - 1];
            const annualDiv = vals.reduce((sum, v) => sum + v, 0);
            return { ...s, lastDiv, annualDiv: toTWD(annualDiv * s.totalSh, s.market === "US" ? "USD" : "TWD", rates) }; // 美股配的是美元，換算台幣
          } catch { continue; }
        }
        return { ...s, lastDiv:0, annualDiv:0 };
      }));
      setDividendEst(results.filter(x => x.annualDiv > 0));
    } catch { setDividendEst([]); }
    finally { setLoadingDiv(false); }
  }, [stSum, rates]);

  /* ── 股利公告（TWSE OpenAPI 官方資料，非估算）── */
  const [dividendAnnounce, setDividendAnnounce] = useState([]);
  const [loadingDivAnn, setLoadingDivAnn] = useState(false);
  const [divAnnFetched, setDivAnnFetched] = useState(false);
  const fetchDividendAnnounce = useCallback(async () => {
    const held = stSum.filter(s => s.totalSh > 0 && s.market !== "US");
    if (!held.length) { setDividendAnnounce([]); setDivAnnFetched(true); return; }
    setLoadingDivAnn(true);
    const apiUrl = "https://openapi.twse.com.tw/v1/opendata/t187ap45_L";
    const attempts = [
      () => apiUrl,
      () => `https://corsproxy.io/?url=${encodeURIComponent(apiUrl)}`,
      () => `https://api.allorigins.win/get?url=${encodeURIComponent(apiUrl)}`,
    ];
    try {
      let list = null;
      for (const makeUrl of attempts) {
        try {
          const r = await fetch(makeUrl(), { signal:AbortSignal.timeout(10000) });
          if (!r.ok) continue;
          const raw = await r.text();
          try {
            const j = JSON.parse(raw);
            list = Array.isArray(j) ? j : (j.contents ? JSON.parse(j.contents) : null);
          } catch { continue; }
          if (Array.isArray(list)) break;
        } catch { continue; }
      }
      if (!list) { setDividendAnnounce([]); setDivAnnFetched(true); return; }
      const tickers = new Set(held.map(s => s.ticker));
      const matched = list.filter(row => tickers.has(row["公司代號"]));
      const results = held.map(s => {
        const row = matched.find(r => r["公司代號"] === s.ticker);
        if (!row) return { ticker:s.ticker, name:s.name, announced:false };
        const cashDiv = +row["盈餘分配之現金股利(元/股)"] || +row["現金股利(元/股)"] || 0;
        return {
          ticker:s.ticker, name:s.name, announced:true,
          year: row["股利所屬年度"] || "",
          distDate: row["董事會（擬議）股利分派日"] || row["股東會日期"] || "",
          cashDivPerShare: cashDiv,
          estIncome: cashDiv * s.totalSh,
        };
      });
      setDividendAnnounce(results);
      setDivAnnFetched(true);
    } catch { setDividendAnnounce([]); setDivAnnFetched(true); }
    finally { setLoadingDivAnn(false); }
  }, [stSum]);


  const emotionReview = useMemo(() => {
    const map = {};
    EMOTIONS.forEach(e => { map[e.key] = { ...e, buyCount:0, buyTotal:0, sellCount:0, sellPnl:0, sellWin:0 }; });
    stocks.forEach(s => (s.trades || []).forEach(t => {
      if (!t.emotion || !map[t.emotion]) return;
      if (t.type === "buy") { map[t.emotion].buyCount++; map[t.emotion].buyTotal += (t.totalCost || 0) * tradeFx(t, s, rates); }
      else if (t.type === "sell") { const pnl = tradePnlTWD(t, s, rates); map[t.emotion].sellCount++; map[t.emotion].sellPnl += pnl; if (pnl > 0) map[t.emotion].sellWin++; }
    }));
    return Object.values(map).filter(x => x.buyCount > 0 || x.sellCount > 0);
  }, [stocks, rates]);

  // 賣光的股票（totalSh<=0）不再列進持股分頁——資料本身沒有刪掉，交易記錄還在，
  // 只是「目前持股」清單本來就不該再顯示已經出清的標的，不然會讓人以為還持有
  const stByAcc = useMemo(() => { const g = {}; stSum.filter(x => x.totalSh > 0).forEach(x => { (g[x.acc] || (g[x.acc] = [])).push(x); }); return g; }, [stSum]);
  const moTxns = useMemo(() => txns.filter(t => { const [y, m] = t.date.split("-").map(Number); return y === month.y && m === month.m; }), [txns, month]);
  // 「真正的這個月」：moTxns 跟著畫面上選的月份走（翻到上個月看就變上個月），生活費儀表、AI 顧問要的是今天所在的月份
  const curMoTxns = useMemo(() => txns.filter(t => t.date.slice(0, 7) === TODAY.slice(0, 7)), [txns]);
  const poolThisMo = useMemo(() => pools.filter(p => { const [py, pm] = p.date.split("-").map(Number); return py === month.y && pm === month.m; }).reduce((s, p) => s + (p.recognized || 0), 0), [pools, month]);
  const moInc = useMemo(() => moTxns.filter(t => t.type === "income" && t.tags !== "#往來帳").reduce((s, t) => s + t.amt, 0), [moTxns]);
  const moExp = useMemo(() => moTxns.filter(t => t.type === "expense" && t.cat !== "帳戶調整").reduce((s, t) => s + (t.proxyAmt ? t.amt - t.proxyAmt : t.amt), 0), [moTxns]);

  /* 某檔股票目前的參考價格：有抓到報價就用報價，沒有就退回買進均價，抓不到就是0 */
  const priceForTicker = useCallback((ticker) => {
    const matches = stocks.filter(s => s.ticker === ticker);
    if (matches.length === 0) return 0;
    const withPrice = matches.find(s => s.curPrice > 0);
    if (withPrice) return withPrice.curPrice;
    const buys = matches.flatMap(s => (s.trades||[]).filter(t=>t.type==="buy"));
    const sh = buys.reduce((s,t)=>s+t.shares,0);
    const cost = buys.reduce((s,t)=>s+t.shares*t.price+(t.fee||0),0);
    return sh > 0 ? cost / sh : 0;
  }, [stocks]);

  /* 這個目標（定期定額股數模式）自己「累積買了多少股」，只算標記這個目標id的交易，不是整個帳戶/整支股票的持股——
     這樣同一個證券戶、甚至同一支股票，可以分別給不同目標各自追蹤各自買的份 */
  const goalStockShares = useCallback((g) => {
    let shares = 0, cost = 0, costTWD = 0;
    stocks.forEach(st => {
      if (st.ticker !== g.shareTicker) return;
      (st.trades||[]).forEach(t => {
        if (t.goalId !== g.id) return;
        if (t.type === "buy") {
          const c = (t.totalCost != null ? t.totalCost : t.shares*t.price+(t.fee||0));
          shares += t.shares;
          cost += c;
          costTWD += c * tradeFx(t, st, rates); // 美股用買進當時的匯率換台幣
        } else if (t.type === "sell") {
          const ratio = shares > 0 ? Math.min(1, t.shares / shares) : 0;
          shares = Math.max(0, shares - t.shares);
          cost = Math.max(0, cost * (1 - ratio));
          costTWD = Math.max(0, costTWD * (1 - ratio));
        }
      });
    });
    return { shares, cost, costTWD };
  }, [stocks, rates]);

  /* ── 目標目前進度金額（共用邏輯，Overview/Charts/分流引擎都用這個）── */
  const goalCurrentAmount = useCallback((g) => {
    const goalUseMv = g.useMv != null ? g.useMv : useMvForAssets;
    const hasSpecificScope = (g.accIds && g.accIds.length > 0) || (g.bucketIds && g.bucketIds.length > 0);
    if (!hasSpecificScope) {
      const excludedBucketTotal = buckets.filter(b => b.vis === false).reduce((s,b) => {
        const acc = visA.find(a=>a.id===b.accId);
        if (!acc || acc.type === "investment") return s; // 跟總資產淨值同一套：沒算進來的帳戶、證券帳戶不用扣
        return s + toTWD(b.allocated, acc.cur||"TWD", rates);
      }, 0);
      const accBal = visA.reduce((s,a) => {
        if (a.type === "investment") {
          const stForAcc = stSum.filter(st=>st.acc===a.name);
          const mv = stForAcc.reduce((ss,st)=>ss+st.mvTWD,0);
          const cost = stForAcc.reduce((ss,st)=>ss+st.totalCostTWD,0);
          return s + (goalUseMv ? (mv>0?mv:cost) : cost);
        }
        return s + toTWD(a.bal, a.cur, rates);
      }, 0) - excludedBucketTotal;
      return accBal - totDebt - totPay + totRec;
    }
    return accs.filter(a=>(g.accIds||[]).includes(a.id)).reduce((s,a)=>{
      if (a.type==="investment") {
        // 如果這個目標有指定「定期定額」的股票代號，只算「標記給這個目標」買的股數，不是帳戶裡這支股票的全部持股——
        // 這樣同一支股票也能分給不同目標，各自只認自己那份
        if (g.recurringMode === "shares" && g.shareTicker) {
          const gs = goalStockShares(g);
          const price = g.sharePriceOverride > 0 ? +g.sharePriceOverride : priceForTicker(g.shareTicker);
          const fxNow = stocks.some(st => st.ticker === g.shareTicker && st.market === "US") ? (rates.USD || 1) : 1; // 美股換台幣
          const mv = gs.shares * price * fxNow;
          return s + (goalUseMv ? (mv > 0 ? mv : gs.costTWD) : gs.costTWD);
        }
        const stForAcc = stSum.filter(st=>st.acc===a.name);
        const mv = stForAcc.reduce((ss,st)=>ss+st.mvTWD,0);
        const cost = stForAcc.reduce((ss,st)=>ss+st.totalCostTWD,0);
        return s + (goalUseMv ? (mv > 0 ? mv : cost) : cost);
      }
      return s + toTWD(a.bal,a.cur,rates);
    },0) + buckets.filter(b=>(g.bucketIds||[]).includes(b.id) && !(g.accIds||[]).includes(b.accId)).reduce((s,b)=>{
      const acc = accs.find(a=>a.id===b.accId);
      return s + toTWD(b.allocated, acc?.cur||"TWD", rates);
    },0) + (g.includeDebts ? (totRec - totPay - totDebt) : 0);
  }, [accs, buckets, stSum, stocks, rates, useMvForAssets, totDebt, totPay, totRec, visA, goalStockShares, priceForTicker]);

  /* ── 同一個分類（資料夾）裡，如果好幾個目標連結到「完全一樣的帳戶/子帳戶」，代表他們共用同一筆錢，
     不該每個目標都各自顯示帳戶全額（那樣會重複算）。改成瀑布式分配：依優先級（數字小的先）依序把帳戶裡的錢
     填滿每個目標的目標金額，填滿了才輪到下一個，剩下多少就是下一個目標的進度。
     只有「分類相同 + 連結帳戶完全相同」的目標才會套用這個瀑布式邏輯，其他目標維持原本各自獨立計算。 */
  const goalDisplayAmount = useMemo(() => {
    const result = {};
    const scopeSig = (g) => JSON.stringify([...(g.accIds||[])].sort()) + "|" + JSON.stringify([...(g.bucketIds||[])].sort());
    const groups = {};
    (goals||[]).forEach(g => {
      const key = g.group ? `grp:${g.group}` : `solo:${g.id}`;
      (groups[key] = groups[key] || []).push(g);
    });
    Object.values(groups).forEach(members => {
      const scoped = members.filter(g => (g.accIds&&g.accIds.length>0) || (g.bucketIds&&g.bucketIds.length>0));
      const shareSameAccount = members.length > 1 && scoped.length === members.length && members.every(g => scopeSig(g) === scopeSig(members[0]));
      if (!shareSameAccount) {
        members.forEach(g => { result[g.id] = goalCurrentAmount(g); });
        return;
      }
      // 帳戶完全一樣，任一個成員算出來的原始值就是這組共用帳戶的總額
      let pool = goalCurrentAmount(members[0]);
      const sorted = [...members].sort((a,b) => (a.priority??5) - (b.priority??5));
      sorted.forEach(g => {
        const alloc = Math.max(0, Math.min(pool, g.target||0));
        result[g.id] = alloc;
        pool = Math.max(0, pool - alloc);
      });
    });
    return result;
  }, [goals, goalCurrentAmount]);

  /* ── 目標是否已封存：達標，或（有截止日的類型）已過期 ── */
  /* 目標是否「達標/過期」——只是拿來判斷要不要顯示「要不要封存」的提示，不會自動把目標搬到已封存 */
  const isGoalComplete = useCallback((g) => {
    const cur = goalCurrentAmount(g);
    if (g.target > 0 && cur >= g.target) return true;
    if (g.goalType === "sinking" && g.deadline && new Date(g.deadline) < new Date(TODAY)) return true;
    return false;
  }, [goalCurrentAmount]);
  /* 目標是否封存：完全由你自己決定（點「封存」才會封存，點「恢復」可以移回進行中），達標或過期不會自動幫你封存 */
  const isGoalArchived = useCallback((g) => !!g.archived, []);
  const setGoalArchived = useCallback((goalId, archived) => {
    upd("goals", p => p.map(g => g.id===goalId ? { ...g, archived } : g));
  }, [upd]);

  /* 目標的「定期定額」可以排一個時間表：例如8月開始存5000，之後從1月起改成8000。
     沒有排時間表的話，就退回舊的單一數字（相容舊資料）。給一個月份，找出「那個月生效」的最新一筆設定值。 */
  const scheduledRecurringValue = useCallback((g, ym) => {
    if (g.recurringMode === "lumpsum") return null; // 單筆彈性投入：不走每月排程，用手動存入
    const sched = g.recurringSchedule && g.recurringSchedule.length > 0
      ? g.recurringSchedule
      : ((g.recurringMode === "shares" ? g.recurringShares > 0 : g.recurringAmount > 0)
          ? [{ id:"legacy", fromYm:"0000-01", value: g.recurringMode === "shares" ? g.recurringShares : g.recurringAmount }]
          : []);
    const applicable = sched.filter(s => s.fromYm <= ym).sort((a,b) => b.fromYm.localeCompare(a.fromYm));
    return applicable[0]?.value ?? null;
  }, []);
  /* 從年度預測那邊直接改「定期定額」排程：等同於在目標編輯頁排時間表，只是從這裡改比較順手，
     兩個地方改的是同一份資料，不會各管各的。如果那個月本來就已經有一筆從那個月開始生效的設定，直接覆蓋；沒有的話新增一筆。 */
  const updateGoalRecurringSchedule = useCallback((goalId, fromYm, value) => {
    upd("goals", p => p.map(g => {
      if (g.id !== goalId) return g;
      const existing = g.recurringSchedule && g.recurringSchedule.length > 0
        ? g.recurringSchedule
        : ((g.recurringMode === "shares" ? g.recurringShares > 0 : g.recurringAmount > 0)
            ? [{ id:"legacy", fromYm:"0000-01", value: g.recurringMode === "shares" ? g.recurringShares : g.recurringAmount }]
            : []);
      const hasExact = existing.some(s => s.fromYm === fromYm);
      const nextSchedule = hasExact
        ? existing.map(s => s.fromYm === fromYm ? { ...s, value } : s)
        : [...existing, { id:"r"+Date.now(), fromYm, value }];
      return { ...g, recurringSchedule: nextSchedule };
    }));
  }, [upd]);
  /* 目標的「定期定額」換算成金額：如果選的是「股數模式」，優先用你自己設定的股價（沒設定才用目前股價/均價，股價會變，所以每次都重新算）；不然就用固定金額模式。
     可以指定要看哪個月份的設定（配合上面的時間表），不給就看這個月。 */
  const goalRecurringAmount = useCallback((g, ym) => {
    const targetYm = ym || TODAY.slice(0,7);
    const val = scheduledRecurringValue(g, targetYm);
    if (!(val > 0)) return 0;
    if (g.recurringMode === "shares") {
      if (!g.shareTicker) return 0;
      const price = g.sharePriceOverride > 0 ? +g.sharePriceOverride : priceForTicker(g.shareTicker);
      return Math.round(val * price);
    }
    return Math.round(val);
  }, [priceForTicker, scheduledRecurringValue]);

  /* ── 定期定額自動買進（股數模式＋開了自動執行）：直接用「定期定額」排程裡設定的股數，不需要另外再設一個「預算」——
     不然會變成兩個地方各設一個數字、又要求對得起來，這就是搞混的根源。
     算出「這個月還沒買」的目標，給一個可以直接按確認的建議，這裡故意不做成完全靜默自動下單——先讓你確認一次金額/股價再送出 ── */
  const goalAutoInvested = d.goalAutoInvested || {};
  const pendingAutoInvest = useCallback((g) => {
    if (g.goalType !== "sinking" || !g.autoInvest || g.recurringMode !== "shares" || !g.shareTicker || !g.recurringFromAcc || !(g.accIds||[]).length) return null;
    if (isGoalArchived(g)) return null;
    const thisYm = TODAY.slice(0,7);
    if (goalAutoInvested[g.id]?.[thisYm]) return null;
    const shares = scheduledRecurringValue(g, thisYm); // 這個月「定期定額」排程裡設定的股數，跟畫面上顯示的是同一個數字
    if (!(shares > 0)) return null;
    const price = g.sharePriceOverride > 0 ? +g.sharePriceOverride : priceForTicker(g.shareTicker);
    if (price <= 0) return null;
    return { price, shares, cost: shares * price, ym: thisYm };
  }, [goalAutoInvested, priceForTicker, isGoalArchived, scheduledRecurringValue]);

  const confirmAutoInvest = useCallback((g, { price, shares }) => {
    const cost = Math.round(price * shares);
    const toAcc = accs.find(a => a.id === (g.accIds||[])[0]);
    const fromAcc = accs.find(a => a.id === g.recurringFromAcc);
    if (!toAcc || !fromAcc || shares <= 0) return;
    const thisYm = TODAY.slice(0,7);
    const linkedTxnId = Date.now();
    const isUS = stocks.some(s => s.ticker === g.shareTicker && s.acc === toAcc.name && s.market === "US");
    const fx = isUS ? (rates.USD || 1) : 1;
    const accAmt = stockAmtInAcc(cost, isUS ? "USD" : "TWD", fx, fromAcc, rates); // 美股從台幣帳戶扣要換匯率
    const trade = { id:"t"+Date.now(), type:"buy", shares, price, fee:0, totalCost:cost, ...(isUS ? { fxRate:fx } : {}), accAmt, date:TODAY, emotion:"", linkedTxnId, linkedAcc:fromAcc.name, autoInvested:true, goalId:g.id };
    updMulti({
      stocks: p => {
        const ex = p.find(s => s.ticker === g.shareTicker && s.acc === toAcc.name);
        if (ex) return p.map(s => s.id === ex.id ? { ...s, trades:[...(s.trades||[]), trade] } : s);
        return [...p, { id:"s"+Date.now(), acc:toAcc.name, ticker:g.shareTicker, name:g.shareTicker, market:"TW", curPrice:price, trades:[trade] }];
      },
      accs: p => p.map(a => a.name === fromAcc.name ? { ...a, bal:a.bal - accAmt } : a),
      txns: p => [...p, { id:linkedTxnId, type:"transfer", cat:"股票", amt:accAmt, desc:`🔁 定期定額：${g.name}（${g.shareTicker} ${shares}股）`, acc:fromAcc.name, toAcc:toAcc.name, date:TODAY, tags:"#股票" }],
    });
    upd("goalAutoInvested", p => ({ ...(p||{}), [g.id]: { ...(p?.[g.id]||{}), [thisYm]: true } }));
  }, [accs, stocks, rates, updMulti, upd]);

  /* ── 固定投資設定（智慧分流用）── */
  const ALLOC_DEFAULT = { investAmt:0, investAccId:"", investAllocs:[], livingBucketId:"", reserveBucketId:"",
    defaultIncome:0, defaultLivingCap:0, defaultInvestAmt:0, defaultInvestAccId:"", planStartYm:"",
    defaultIncomeItems:[] };
  const allocSettings = d.allocSettings ? { ...ALLOC_DEFAULT, ...d.allocSettings } : ALLOC_DEFAULT;
  const setAllocSettings = useCallback((patch) => upd("allocSettings", p => ({ ...ALLOC_DEFAULT, ...(p||{}), ...patch })), [upd]);
  /* 指定月份的生活費預算（智慧分流裡改的就是這個）：沒設定就回傳 null，交給各處原本的預設邏輯 */
  const livingBudgetFor = useCallback((ym) => { const v = (allocSettings.livingBudgetByMonth || {})[ym]; return v != null && v !== "" ? +v : null; }, [allocSettings]);
  const setLivingBudgetForMonth = useCallback((ym, amt) => upd("allocSettings", p => {
    const byMonth = { ...((p||{}).livingBudgetByMonth || {}) };
    if (amt == null || amt === "") delete byMonth[ym]; else byMonth[ym] = Math.max(0, Math.round(+amt || 0));
    return { ...ALLOC_DEFAULT, ...(p||{}), livingBudgetByMonth: byMonth };
  }), [upd]);
  /* 這個月（或指定月份）預估收入細項：有存過就用存的，沒有就用預設收入項目樣板 */
  const getIncomeItems = useCallback((ym) => {
    const stored = (d.incomeSchedule||{})[ym]?.items;
    if (stored && stored.length > 0) return stored;
    if (allocSettings.defaultIncomeItems && allocSettings.defaultIncomeItems.length > 0) return allocSettings.defaultIncomeItems;
    return allocSettings.defaultIncome > 0 ? [{ id:"inc_default", label:translateText("零用錢"), amt:allocSettings.defaultIncome, accId:"" }] : [];
  }, [d.incomeSchedule, allocSettings]);
  const setIncomeItems = useCallback((ym, items) => {
    const total = (items||[]).reduce((s, it) => s + (+it.amt || 0), 0);
    upd("incomeSchedule", p => ({ ...(p||{}), [ym]: { ...(p?.[ym]||{}), items, projected: total } }));
  }, [upd]);
  const setDefaultIncomeItems = useCallback((items) => setAllocSettings({ defaultIncomeItems: items }), [setAllocSettings]);

  /* ── 智慧資金分流引擎：股票優先 → 各目標依優先級 → 生活費（自適應）→ 剩餘存進預備金 ── */
  const computeAllocation = useCallback((totalIncome, overrides = {}) => {
    const income = +totalIncome || 0;
    const investAmt = overrides.investAmt != null ? overrides.investAmt : (allocSettings.investAmt || allocSettings.defaultInvestAmt || 0);

    // Step 2【生活費】：包含訂閱／基本開銷在內（你已經自己規劃好了，不再另外重複扣一次）。2027年之前先固定用預設值，2027年開始才改用近3個月平均實際支出（自適應學習），可手動覆寫
    const months = [];
    for (let i = 1; i <= 3; i++) {
      const dt = new Date(TODAY); dt.setMonth(dt.getMonth() - i);
      months.push({ y: dt.getFullYear(), m: dt.getMonth() + 1 });
    }
    const histVariable = !useAdaptiveLiving ? [] : months.map(({ y, m }) => {
      const ym = `${y}-${String(m).padStart(2, "0")}`;
      return txns.filter(t => t.date.startsWith(ym) && t.type === "expense" && t.cat !== "帳戶調整" && !isGoalSpendTxn(t) && notLivingExcluded(t))
        .reduce((s, t) => s + (t.proxyAmt ? t.amt - t.proxyAmt : t.amt), 0);
    }).filter(v => v > 0);
    const adaptiveLiving = histVariable.length ? Math.round(histVariable.reduce((s,v)=>s+v,0) / histVariable.length) : (allocSettings.defaultLivingCap || 0);
    const livingAmt = overrides.livingAmt != null ? overrides.livingAmt : adaptiveLiving;

    // Step 3【專案存錢目標】：goalType==="sinking"，排除里程碑與已封存，依優先級（數字越小越優先）與剩餘月數排序
    const mapGoal = (g) => {
      const cur = goalCurrentAmount(g);
      const monthsLeft = g.deadline ? Math.max(1, Math.round((new Date(g.deadline) - new Date(TODAY)) / (30*24*60*60*1000))) : null;
      const needed = monthsLeft ? Math.max(0, (g.target - cur) / monthsLeft) : Math.max(0, g.target - cur);
      const isDone = g.target > 0 && cur >= g.target;
      return { id:g.id, name:g.name, emoji:g.emoji, priority:g.priority==null?5:g.priority, target:g.target, cur, monthsLeft, needed:Math.round(needed), recurringAmount:goalRecurringAmount(g), isDone, pct:Math.min(100, g.target>0?(cur/g.target*100):0), accIds:g.accIds||[], bucketIds:g.bucketIds||[], splits:g.splits||[] };
    };
    const activeSinking = goals.filter(g => g.goalType === "sinking" && g.target > 0 && g.deadline && !isGoalArchived(g))
      .map(mapGoal).sort((a,b) => (a.priority - b.priority) || (a.monthsLeft - b.monthsLeft));

    let remaining = Math.max(0, income - investAmt - livingAmt);
    const goalAllocs = activeSinking.map(g => {
      if (g.isDone) return { ...g, alloc:0 };
      // 有設定「定期定額」的話優先用那個當建議金額，除非這次有手動覆寫
      const want = overrides.goalOverrides?.[g.id] != null ? overrides.goalOverrides[g.id] : (g.recurringAmount > 0 ? g.recurringAmount : g.needed);
      const alloc = Math.round(Math.max(0, Math.min(want, remaining)) / 100) * 100; // 存錢金額抓百位數，不要細到個位數
      remaining -= alloc;
      return { ...g, alloc };
    });

    // Step 4【自由願望池】：goalType==="wishlist"，用剩餘資金依優先級注入直到滿額
    const activeWishlist = goals.filter(g => g.goalType === "wishlist" && g.target > 0 && !isGoalArchived(g))
      .map(mapGoal).sort((a,b) => a.priority - b.priority);
    const wishlistAllocs = activeWishlist.map(g => {
      const want = overrides.goalOverrides?.[g.id] != null ? overrides.goalOverrides[g.id] : Math.max(0, g.target - g.cur);
      const alloc = Math.round(Math.max(0, Math.min(want, remaining)) / 100) * 100; // 同樣抓百位數
      remaining -= alloc;
      return { ...g, alloc };
    });

    // Step 5【存錢/緊急預備金】：所有目標滿足後剩下的全部
    const reserveAmt = Math.round(Math.max(0, remaining) / 100) * 100;

    return { income, investAmt, livingAmt, adaptiveLiving, historyMonths:histVariable.length, goalAllocs, wishlistAllocs, reserveAmt };
  }, [allocSettings, goals, goalCurrentAmount, isGoalArchived, txns, goalRecurringAmount, notLivingExcluded]);

  /* ── 本月理財建議：生活費（已包含訂閱與基本開銷，不再另外重複扣一次）＋ 估出可以存多少 ── */
  const financialSuggestion = useMemo(() => {
    // 近 3 個「已結束」的月份（不含本月，避免因為月中資料不完整而低估）
    const months = [];
    for (let i = 1; i <= 3; i++) {
      const dt = new Date(TODAY); dt.setMonth(dt.getMonth() - i);
      months.push({ y: dt.getFullYear(), m: dt.getMonth() + 1 });
    }
    const histVariable = !useAdaptiveLiving ? [] : months.map(({ y, m }) => {
      const ym = `${y}-${String(m).padStart(2, "0")}`;
      return txns.filter(t => t.date.startsWith(ym) && t.type === "expense" && t.cat !== "帳戶調整" && notLivingExcluded(t))
        .reduce((s, t) => s + (t.proxyAmt ? t.amt - t.proxyAmt : t.amt), 0);
    }).filter(v => v > 0);
    const avgVariable = histVariable.length ? histVariable.reduce((s, v) => s + v, 0) / histVariable.length : (allocSettings.defaultLivingCap || 0);
    const suggested = Math.max(0, Math.round(moInc - avgVariable));
    return { income: moInc, avgVariable: Math.round(avgVariable), suggested, historyMonths: histVariable.length };
  }, [moInc, allocSettings, txns, notLivingExcluded]);

  /* ── 零罪惡感消費額度：生活費預算 - 已花費（排除願望兌現、手動標記不列入生活費的交易、不算生活費帳戶的花費）- 已掃入的月底餘額，本月若已套用過分流才顯示「安全」狀態 ── */
  const guiltFreeGauge = useMemo(() => {
    const livingBudget = livingBudgetFor(curYm) ?? (allocSettings.livingBudgetOverride || financialSuggestion.avgVariable);
    const spentSoFar = curMoTxns.filter(t => t.type === "expense" && t.cat !== "帳戶調整" && !isGoalSpendTxn(t) && notLivingExcluded(t))
      .reduce((s, t) => s + (t.proxyAmt ? t.amt - t.proxyAmt : t.amt), 0);
    const sweptLeftover = getSweptAmount(curYm, "leftover");
    const remaining = Math.round(livingBudget - spentSoFar - sweptLeftover);
    const hasAllocated = savingsTargets.some(x => x.ym === curYm);
    return { livingBudget: Math.round(livingBudget), spentSoFar: Math.round(spentSoFar), remaining, hasAllocated };
  }, [allocSettings, financialSuggestion, curMoTxns, savingsTargets, curYm, getSweptAmount, notLivingExcluded, livingBudgetFor]);

  /* ── 生活費連續達標紀錄：回頭看每個「已結束」的月份，生活費有沒有守住，算出目前連續幾個月沒超支（current），
     以及史上最長連續紀錄（longest，用來解鎖獎勵徽章，中斷過也不會消失）。
     每個月的「生活水位」用跟 financialSuggestion 一樣的邏輯（該月之前3個月平均實際支出）往回算，
     這樣才公平比較「那個當下」的水位，而不是拿現在的水位去套過去。有設定手動覆寫的話，過去的月份也一律用覆寫值。
     從「第一次在智慧分流設定或套用生活費的那個月」開始算：在那之前根本還沒有生活費目標，那些月份不算，也不影響最長紀錄和徽章；
     一次都還沒設定過就不顯示連續達標。 ── */
  const livingStreak = useMemo(() => {
    const appliedLivingFor = (ym) => { const v = (allocSettings.appliedLivingByMonth || {})[ym]; return v > 0 ? +v : null; };
    const startYm = [
      ...Object.keys(allocSettings.livingBudgetByMonth || {}).filter(ym => livingBudgetFor(ym) != null),
      ...Object.keys(allocSettings.appliedLivingByMonth || {}).filter(ym => appliedLivingFor(ym) != null),
    ].sort()[0];
    if (!startYm) return { current:0, longest:0, months:[] };
    const allYms = [...new Set(txns.map(t => t.date.slice(0,7)))].filter(ym => ym >= startYm && ym < curYm).sort();
    const monthly = allYms.map(ym => {
      let budget;
      if (livingBudgetFor(ym) != null) {
        budget = livingBudgetFor(ym); // 那個月在智慧分流裡設定過生活費，就用那個月自己的
      } else if (appliedLivingFor(ym) != null) {
        budget = appliedLivingFor(ym); // 沒自訂、直接套用建議值的月份：用套用當下的金額
      } else if (allocSettings.livingBudgetOverride) {
        budget = allocSettings.livingBudgetOverride;
      } else {
        const dt = new Date(ym + "-01");
        const hist = [];
        for (let k = 1; k <= 3; k++) {
          const hd = new Date(dt); hd.setMonth(hd.getMonth() - k);
          const hym = `${hd.getFullYear()}-${String(hd.getMonth()+1).padStart(2,"0")}`;
          const v = txns.filter(t => t.date.startsWith(hym) && t.type==="expense" && t.cat!=="帳戶調整" && notLivingExcluded(t))
            .reduce((s,t)=>s+(t.proxyAmt?t.amt-t.proxyAmt:t.amt),0);
          if (v > 0) hist.push(v);
        }
        budget = hist.length ? Math.round(hist.reduce((s,v)=>s+v,0)/hist.length) : (allocSettings.defaultLivingCap || 0);
      }
      const spent = txns.filter(t => t.date.startsWith(ym) && t.type==="expense" && t.cat!=="帳戶調整" && !isGoalSpendTxn(t) && notLivingExcluded(t))
        .reduce((s,t)=>s+(t.proxyAmt?t.amt-t.proxyAmt:t.amt),0);
      return { ym, budget, spent, under: budget > 0 ? spent <= budget : null };
    }).filter(m => m.under !== null);

    let longest = 0, run = 0;
    monthly.forEach(m => { if (m.under) { run++; longest = Math.max(longest, run); } else { run = 0; } });
    let current = 0;
    for (let i = monthly.length - 1; i >= 0; i--) { if (monthly[i].under) current++; else break; }
    return { current, longest, months: monthly };
  }, [txns, allocSettings, curYm, notLivingExcluded, livingBudgetFor]);
  /* ── 某個月「可分配的生活費」（給分類預算用）：這個月跟生活水位一模一樣；
     其他月份照連續達標的順序找：那個月自訂的 → 套用建議值時的金額 → 手動覆寫 → 自動平均（未來月份用目前的平均） ── */
  const livingBudgetOfMonth = useCallback((ym) => {
    if (ym === curYm) return guiltFreeGauge.livingBudget;
    const own = livingBudgetFor(ym);
    if (own != null) return Math.round(own);
    const applied = (allocSettings.appliedLivingByMonth || {})[ym];
    if (applied > 0) return Math.round(+applied);
    if (allocSettings.livingBudgetOverride) return Math.round(+allocSettings.livingBudgetOverride);
    if (ym > curYm) return Math.round(financialSuggestion.avgVariable || allocSettings.defaultLivingCap || 0);
    const hist = [];
    for (let k = 1; k <= 3; k++) {
      const hd = new Date(ym + "-01T00:00:00"); hd.setMonth(hd.getMonth() - k);
      const hym = `${hd.getFullYear()}-${String(hd.getMonth()+1).padStart(2,"0")}`;
      const v = txns.filter(t => t.date.startsWith(hym) && t.type==="expense" && t.cat!=="帳戶調整" && notLivingExcluded(t))
        .reduce((s,t)=>s+(t.proxyAmt?t.amt-t.proxyAmt:t.amt),0);
      if (v > 0) hist.push(v);
    }
    return hist.length ? Math.round(hist.reduce((s,v)=>s+v,0)/hist.length) : Math.round(allocSettings.defaultLivingCap || 0);
  }, [curYm, guiltFreeGauge, livingBudgetFor, allocSettings, financialSuggestion, txns, notLivingExcluded]);
  const STREAK_MILESTONES = [3, 6, 12, 24];
  const DEFAULT_STREAK_REWARDS = {
    3: "犒賞自己一杯喜歡的飲料或一場電影 🎬",
    6: "買一個想很久的小東西（預算抓半個月生活費）🛍️",
    12: "安排一趟小旅行或吃一頓好的犒賞自己 ✈️",
    24: "從願望清單挑一項中大型的直接兌現，你真的很自律 🏆",
  };
  const setStreakReward = useCallback((milestone, text) => {
    setAllocSettings({ streakRewards: { ...DEFAULT_STREAK_REWARDS, ...(allocSettings.streakRewards||{}), [milestone]: text } });
  }, [allocSettings.streakRewards, setAllocSettings]);

  /* ── 理財策略：可以自己選要不要啟用某個理財框架（緊急預備金／50-30-20／多桶理財／零基預算），存在 allocSettings 裡 ── */
  const NEED_CATS_DEFAULT = ["食物","交通","家居","教育","醫療","保費","訂閱"];
  const WANT_CATS_DEFAULT = ["娛樂","美容","其他"];
  /* 50/30/20：這個月的需要／想要／儲蓄佔收入的比例，分類預設用常見類別猜，可以在設定裡調整 */
  const budget502030 = useMemo(() => {
    const needCats = allocSettings.needCats && allocSettings.needCats.length ? allocSettings.needCats : NEED_CATS_DEFAULT;
    const wantCats = allocSettings.wantCats && allocSettings.wantCats.length ? allocSettings.wantCats : WANT_CATS_DEFAULT;
    const expenseTxns = moTxns.filter(t => t.type === "expense" && t.cat !== "帳戶調整" && !isGoalSpendTxn(t) && notLivingExcluded(t));
    const sumBy = (cats) => expenseTxns.filter(t => cats.includes(t.cat)).reduce((s,t) => s + (t.proxyAmt ? t.amt-t.proxyAmt : t.amt), 0);
    const needs = sumBy(needCats);
    const wants = sumBy(wantCats);
    const otherExp = expenseTxns.reduce((s,t) => s + (t.proxyAmt ? t.amt-t.proxyAmt : t.amt), 0) - needs - wants;
    const income = moInc;
    const savings = Math.max(0, income - needs - wants - otherExp);
    const pct = (v) => income > 0 ? Math.round(v/income*100) : 0;
    return { income, needs, wants, otherExp, savings, needPct:pct(needs), wantPct:pct(wants+otherExp), savePct:pct(savings) };
  }, [moTxns, moInc, allocSettings, notLivingExcluded]);

  /* 一鍵建立緊急預備金目標：抓生活費預算 × 你選的月數（3或6個月），自動設成最高優先級的專案存錢目標 */
  const createEmergencyFund = useCallback((months) => {
    const monthlyLiving = allocSettings.defaultLivingCap || guiltFreeGauge.livingBudget || 0;
    const target = Math.round(monthlyLiving * months);
    if (target <= 0) { alert("先去設定頁填一下「預設生活費上限」，才能算出建議金額"); return; }
    upd("goals", p => [...(p||[]), {
      id:"g"+Date.now(), name:"緊急預備金", emoji:"🚨", target, deadline:"", accIds:[], bucketIds:[],
      useMv:null, includeDebts:false, priority:1, goalType:"sinking", isEmergencyFund:true, group:"", priorityMigrated:true,
    }]);
  }, [allocSettings, guiltFreeGauge, upd]);

  /* ── 年度現金流預測與動態排程 ── */
  const incomeSchedule = d.incomeSchedule || {};
  const setIncomeSchedule = useCallback((ym, projected) => {
    upd("incomeSchedule", p => ({ ...(p||{}), [ym]: { ...(p?.[ym]||{}), projected:+projected||0 } }));
  }, [upd]);
  /* 某個月的「剛性扣除」手動覆寫（生活費＋投資），不給就用預設值算 */
  const setRigidOverride = useCallback((ym, amount) => {
    upd("incomeSchedule", p => ({ ...(p||{}), [ym]: { ...(p?.[ym]||{}), rigidOverride: amount === null ? null : (+amount||0) } }));
  }, [upd]);
  /* 「從下個月開始規劃」：把計畫起始月設成下個月，同時清掉這個月留下的收入排程／已套用的存錢目標，避免舊資料還卡在畫面上 */
  const startNextMonthPlan = useCallback(() => {
    const thisYm = TODAY.slice(0,7);
    const dt = new Date(thisYm + "-01"); dt.setMonth(dt.getMonth()+1);
    const ny = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,"0")}`;
    upd("allocSettings", p => ({ ...(p||{}), planStartYm: ny }));
    upd("incomeSchedule", p => { const next = { ...(p||{}) }; delete next[thisYm]; return next; });
    upd("savingsTargets", p => (p||[]).filter(x => x.ym !== thisYm));
  }, [upd]);

  const yearlySchedule = useMemo(() => {
    const months = [];
    const defaultIncomeItemsList = allocSettings.defaultIncomeItems && allocSettings.defaultIncomeItems.length > 0
      ? allocSettings.defaultIncomeItems
      : (allocSettings.defaultIncome > 0 ? [{ id:"inc_default", label:translateText("零用錢"), amt:allocSettings.defaultIncome, accId:"" }] : []);
    const defaultProjected = defaultIncomeItemsList.reduce((s, it) => s + (+it.amt || 0), 0);
    // 如果有設定「計畫起始月份」且晚於這個月，年度規劃就從那個月開始算，之前的月份（例如還沒開始規劃的當月）不列入
    const planStartYm = allocSettings.planStartYm && allocSettings.planStartYm > curYm ? allocSettings.planStartYm : curYm;
    const startDt = new Date(planStartYm + "-01");
    for (let i = 0; i < 12; i++) {
      const dt = new Date(startDt); dt.setDate(1); dt.setMonth(dt.getMonth() + i);
      const ym = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,"0")}`;
      const label = `${dt.getFullYear()}/${dt.getMonth()+1}`;
      const isPast = ym < curYm;
      const isCurrent = ym === curYm;
      const actualIncome = (isPast || isCurrent) ? txns.filter(t => t.date.startsWith(ym) && t.type==="income" && t.tags!=="#往來帳").reduce((s,t)=>s+t.amt,0) : null;
      const stored = incomeSchedule[ym];
      // 沒有手動覆寫時，優先用「去年同月」的實際收入當預估值（反映季節性），沒有歷史資料才退回固定預設值
      let seasonalProjected = null;
      if (stored?.projected == null) {
        const lastYearDt = new Date(dt); lastYearDt.setFullYear(lastYearDt.getFullYear() - 1);
        const lastYearYm = `${lastYearDt.getFullYear()}-${String(lastYearDt.getMonth()+1).padStart(2,"0")}`;
        const lastYearIncome = txns.filter(t => t.date.startsWith(lastYearYm) && t.type==="income" && t.tags!=="#往來帳").reduce((s,t)=>s+t.amt,0);
        if (lastYearIncome > 0) seasonalProjected = Math.round(lastYearIncome);
      }
      const projected = stored?.projected != null ? stored.projected : (seasonalProjected != null ? seasonalProjected : defaultProjected);
      // 已發生的月份用實際值代表這個月的資金水位，未發生的用預估值
      const effectiveIncome = actualIncome != null ? actualIncome : projected;
      months.push({ ym, label, isPast, isCurrent, actualIncome, projected, effectiveIncome, isSeasonalEstimate: stored?.projected == null && seasonalProjected != null });
    }
    return months;
  }, [incomeSchedule, allocSettings, curYm, txns]);

  // 依「每月剩餘可分配資金」跟目標優先級，把各專案存錢池分配到各月：同一個月的剩餘資金是所有專案共用的一個池子，
  // 依優先級（數字越小越優先）依序把每個目標「這個月該存多少」的份額分掉，不是各自獨立按權重評分，也不會互相重疊。
  // 如果那個月、那個目標已經透過分流引擎「套用」過實際存錢目標，優先採用那個實際數字。
  const yearlyGoalSchedule = useMemo(() => {
    // 生活費（allocSettings.defaultLivingCap）已經包含訂閱／基本開銷了，剛性扣除不再另外加 subsMo/billsMo，避免重複扣
    const livingAmt = allocSettings.defaultLivingCap || guiltFreeGauge.livingBudget || 0;
    const investAmt = (allocSettings.investAllocs && allocSettings.investAllocs.length > 0)
      ? allocSettings.investAllocs.reduce((s,r)=>s+(+r.amt||0),0)
      : (allocSettings.investAmt || allocSettings.defaultInvestAmt || 0);
    // 某個月在智慧分流裡另外設定過生活費，那個月就用它自己的
    const rigidFor = (ym) => { const ov = incomeSchedule[ym]?.rigidOverride; return ov != null ? ov : (livingBudgetFor(ym) ?? livingAmt) + investAmt; };

    const activeGoals = goals.filter(g => g.goalType === "sinking" && g.target > 0 && g.deadline && !isGoalArchived(g))
      .map(g => ({ id:g.id, name:g.name, emoji:g.emoji, priority: g.priority==null?5:g.priority, target:g.target,
        cur: goalCurrentAmount(g), deadlineYm: g.deadline.slice(0,7), accIds:g.accIds||[], bucketIds:g.bucketIds||[], _raw:g }))
      .sort((a,b) => a.priority - b.priority);

    // 剩餘需求會隨著每個月被分掉的金額累減，模擬「這個月存了，下個月要存的就變少」
    const remainingNeed = {};
    activeGoals.forEach(g => { remainingNeed[g.id] = Math.max(0, g.target - g.cur); });
    const perGoalPerMonth = {};
    activeGoals.forEach(g => { perGoalPerMonth[g.id] = []; });

    yearlySchedule.forEach(m => {
      let monthSurplus = Math.max(0, m.effectiveIncome - rigidFor(m.ym));
      const activeThisMonth = activeGoals.filter(g => m.ym <= g.deadlineYm && remainingNeed[g.id] > 0);
      const monthsLeftFor = (g) => Math.max(1, yearlySchedule.filter(mm => mm.ym >= m.ym && mm.ym <= g.deadlineYm).length);
      activeThisMonth.forEach(g => {
        const applied = getGoalSavingsTarget(m.ym, g.id);
        const suggested = Math.round(remainingNeed[g.id] / monthsLeftFor(g));
        const recurringThisMonth = goalRecurringAmount(g._raw, m.ym);
        let alloc, isRecurring = false;
        if (applied != null) {
          alloc = applied;
        } else if (recurringThisMonth > 0) {
          // 定期定額：那個月生效的固定月存金額（可能是排程表裡某個時間點開始的新金額），優先於系統估算的節奏，但還是不會超過這個月的剩餘資金或這個目標還需要的錢
          alloc = Math.min(recurringThisMonth, monthSurplus, remainingNeed[g.id]);
          isRecurring = true;
        } else {
          alloc = Math.min(suggested, monthSurplus, remainingNeed[g.id]);
        }
        alloc = Math.max(0, alloc);
        monthSurplus = Math.max(0, monthSurplus - alloc);
        remainingNeed[g.id] = Math.max(0, remainingNeed[g.id] - alloc);
        perGoalPerMonth[g.id].push({ ym:m.ym, label:m.label, alloc, isApplied: applied != null, isRecurring });
      });
      // 這個月沒輪到或已達標的目標，這個月份額補 0，讓每個目標的 perMonth 陣列長度對齊全部月份
      activeGoals.forEach(g => {
        if (!perGoalPerMonth[g.id].some(x => x.ym === m.ym)) perGoalPerMonth[g.id].push({ ym:m.ym, label:m.label, alloc:0, isApplied:false });
      });
    });

    return activeGoals.map(g => {
      const totalNeeded = Math.max(0, g.target - g.cur);
      const perMonth = perGoalPerMonth[g.id].filter(m => m.ym <= g.deadlineYm);
      const monthsLeft = perMonth.length;
      return { id:g.id, name:g.name, emoji:g.emoji, target:g.target, cur:g.cur, totalNeeded, monthsLeft, perMonth, accIds:g.accIds, bucketIds:g.bucketIds };
    });
  }, [goals, goalCurrentAmount, isGoalArchived, yearlySchedule, guiltFreeGauge, allocSettings, getGoalSavingsTarget, incomeSchedule, goalRecurringAmount]);

  /* ── AI 理財顧問（Firebase AI Logic / Gemini）：把目前的財務快照整理成一段文字，讓 AI 回答問題時有你的實際數字可以參考 ── */
  const advisorContext = useMemo(() => {
    const goalLines = (goals||[]).filter(g => !isGoalArchived(g)).map(g => {
      const cur = goalDisplayAmount[g.id] ?? goalCurrentAmount(g);
      const sched = (yearlyGoalSchedule||[]).find(x => x.id === g.id);
      let onTrack = "";
      if (sched) {
        const plannedTotal = sched.perMonth.reduce((s,m) => s + (m.alloc||0), 0);
        onTrack = plannedTotal >= sched.totalNeeded ? "（照目前排程存得完）" : `（照目前排程到期時估計還會差 ${fmt(Math.max(0,sched.totalNeeded-plannedTotal))}）`;
      }
      const deadlineTxt = g.deadline ? `，期限 ${g.deadline}` : "";
      const recurTxt = g.goalType==="sinking" ? (() => {
        const amt = goalRecurringAmount(g, curYm);
        return amt > 0 ? `，定期定額每月約 ${fmt(amt)}` : "";
      })() : "";
      return `- ${g.name}（${g.goalType==="wishlist"?"願望池":g.goalType==="milestone"?"里程碑":"專案存錢"}，優先級${g.priority??5}）：目標 ${fmt(g.target)}，目前 ${fmt(cur)}，還差 ${fmt(Math.max(0,g.target-cur))}${deadlineTxt}${recurTxt}${onTrack}`;
    }).join("\n");

    // 這個月支出前5大類別
    const catTotals = {};
    curMoTxns.filter(t => t.type === "expense" && t.cat !== "帳戶調整" && !isGoalSpendTxn(t)).forEach(t => {
      const amt = t.proxyAmt ? t.amt - t.proxyAmt : t.amt;
      catTotals[t.cat] = (catTotals[t.cat]||0) + amt;
    });
    const topCats = Object.entries(catTotals).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([c,v]) => `${c} ${fmt(v)}`).join("、");

    // 訂閱與帳單
    const activeSubs = (subs||[]).filter(s=>s.active).map(s => `${s.name} ${fmt(monthlyEquiv(s))}/月`).join("、");
    const activeBills = (bills||[]).filter(b=>b.active).map(b => `${b.name} ${fmt(monthlyEquiv(b))}/月`).join("、");

    // 這個月（今天所在月份）收支；不用 moInc/moExp，那兩個跟著畫面選的月份走
    const curInc = curMoTxns.filter(t => t.type === "income" && t.tags !== "#往來帳").reduce((s, t) => s + t.amt, 0);
    const curExp = curMoTxns.filter(t => t.type === "expense" && t.cat !== "帳戶調整").reduce((s, t) => s + (t.proxyAmt ? t.amt - t.proxyAmt : t.amt), 0);

    // 投資組合
    const stockLines = (stSum||[]).filter(s=>s.totalSh>0).map(s =>
      // 美股換成台幣，不然 AI 會把美元數字當台幣
      `- ${s.ticker}${s.name&&s.name!==s.ticker?`(${s.name})`:""}：${s.totalSh}股，成本 ${fmt(s.totalCostTWD)}，市值 ${fmt(s.mvTWD)}${s.curPrice?`（現價 ${s.curPrice}${s.market==="US"?" 美元":" 元"}${s.lastUpdated?`，報價時間 ${s.lastUpdated}`:""}）`:""}，${s.upnlTWD>=0?"未實現獲利":"未實現虧損"} ${fmt(Math.abs(s.upnlTWD))}${s.market==="US"&&Math.round(s.fxPnl)!==0?`（其中匯率${s.fxPnl>=0?"賺":"賠"} ${fmt(Math.abs(s.fxPnl))}）`:""}`
    ).join("\n");

    // 往來帳（應收應付）
    const recLines = (debts||[]).filter(x=>x.type==="receivable"&&!x.settled).map(x=>`${x.person||x.desc||"某人"} 欠 ${fmt(x.amt-(x.installPaidAmt||0))}`).join("、");
    const payLines = (debts||[]).filter(x=>x.type==="payable"&&!x.settled).map(x=>`欠 ${x.person||x.desc||"某人"} ${fmt(x.amt-(x.installPaidAmt||0))}`).join("、");

    return [
      "你是使用者的個人理財顧問，以下是他目前在記帳 App「FinZen」裡的真實財務資料快照，回答問題時請盡量根據這些數字給具體建議，語氣親切、簡潔、講重點，避免空泛的教科書式建議。可以主動指出資料裡看到的問題或機會（例如某項開銷佔比異常高、某個目標進度落後、閒置現金太多之類的），不用等使用者問到才說。",
      "如果使用者問的是「某支股票今天為什麼漲/跌」或需要即時新聞，而你沒有查到即時資訊，要誠實說你不確定或建議他自己查證，不要瞎編數字或新聞內容。",
      "",
      "【總資產】",
      `總資產淨值：${fmt(netWorth)}（資產 ${fmt(totAssets)} − 信用卡未繳 ${fmt(totDebt)} − 代墊應付 ${fmt(totPay)} + 應收 ${fmt(totRec)}）`,
      `現金＋活存：${fmt(cashBal)}`,
      stTotMv > 0 ? `投資市值：${fmt(stTotMv)}（成本 ${fmt(stTotCost)}，未實現損益 ${fmt(stTotMv-stTotCost)}${portfolioNow.fxPnl?`，其中美股匯率影響 ${portfolioNow.fxPnl>0?"+":"−"}${fmt(Math.abs(portfolioNow.fxPnl))}`:""}）` : "目前沒有股票投資部位。",
      "",
      `【這個月收支（${TODAY.slice(0,7)}）】`,
      `收入：${fmt(curInc)}，支出：${fmt(curExp)}，結餘：${fmt(curInc-curExp)}`,
      topCats ? `支出前5大類別：${topCats}` : "這個月還沒有支出紀錄。",
      `生活費預算：${fmt(guiltFreeGauge.livingBudget)}，目前已花：${fmt(guiltFreeGauge.spentSoFar)}，${guiltFreeGauge.remaining>=0?`還可以花 ${fmt(guiltFreeGauge.remaining)}`:`已經超支 ${fmt(-guiltFreeGauge.remaining)}`}${financialSuggestion.historyMonths>0?`（生活費預算是近${financialSuggestion.historyMonths}個月平均自動算的）`:"（目前用的是設定頁的固定預設值，還沒開始用歷史平均自動學習）"}`,
      `50/30/20 比例：需要 ${budget502030.needPct}%、想要 ${budget502030.wantPct}%、儲蓄 ${budget502030.savePct}%`,
      catBudgetOff ? "" : (() => {
        const from = Object.keys(catBudgetsByMonth).filter(k => k <= curYm).sort().pop();
        const entries = Object.entries(from ? catBudgetsByMonth[from] : catBudgets).filter(([, v]) => +v > 0);
        if (!entries.length) return "分類預算：還沒設定（總覽頁可以設定每個支出類別每月的預算）。";
        const spent = {};
        curMoTxns.filter(t => t.type === "expense" && t.cat !== "帳戶調整" && !isGoalSpendTxn(t) && notLivingExcluded(t)).forEach(t => { spent[t.cat] = (spent[t.cat] || 0) + (t.proxyAmt ? t.amt - t.proxyAmt : t.amt); });
        return `分類預算（每月）：${entries.map(([c, v]) => `${c} 預算 ${fmt(+v)}／本月已花 ${fmt(spent[c] || 0)}`).join("、")}`;
      })(),
      "",
      "【固定支出】",
      `訂閱＋基本開銷合計每月：${fmt(subsMo+billsMo)}`,
      activeSubs ? `訂閱：${activeSubs}` : "沒有進行中的訂閱。",
      activeBills ? `基本開銷：${activeBills}` : "沒有進行中的基本開銷帳單。",
      "",
      "【投資部位】",
      stockLines || "目前沒有股票持股。",
      "",
      "【目標】",
      goalLines || "目前沒有設定任何目標。",
      curSavingsTarget ? `這個月手動設定的存錢目標：${fmt(curSavingsTarget.amount)}` : "這個月沒有另外手動設定存錢目標。",
      "",
      "【分流引擎設定】",
      `預設生活費上限：${allocSettings.defaultLivingCap>0?fmt(allocSettings.defaultLivingCap):"未設定"}，預設投資額：${allocSettings.defaultInvestAmt>0?fmt(allocSettings.defaultInvestAmt):"未設定"}`,
      "",
      "【往來帳】",
      recLines ? `別人欠使用者：${recLines}` : "沒有應收帳款。",
      payLines ? `使用者欠別人：${payLines}` : "沒有應付帳款。",
    ].join("\n");
  }, [goals, isGoalArchived, goalCurrentAmount, fmt, moInc, moExp, guiltFreeGauge, budget502030, catBudgets, catBudgetsByMonth, catBudgetOff, curSavingsTarget,
      moTxns, subs, bills, monthlyEquiv, subsMo, billsMo, stSum, debts, netWorth, totAssets, totDebt, totPay, totRec,
      cashBal, stTotMv, stTotCost, allocSettings, yearlyGoalSchedule, goalRecurringAmount, curYm, financialSuggestion, goalDisplayAmount, curMoTxns, rates, portfolioNow]);

  /* AI 顧問對話：存在 localStorage，關掉 app 再打開還在，不會因為關掉聊天視窗或重新整理就消失 */
  const [advisorHistory, setAdvisorHistoryRaw] = useState(() => {
    try { return JSON.parse(localStorage.getItem("finzen_advisorHistory") || "[]"); } catch { return []; }
  });
  const setAdvisorHistory = useCallback((updater) => {
    setAdvisorHistoryRaw(prev => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      try { localStorage.setItem("finzen_advisorHistory", JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState(null);
  /* 免費方案除了「一天大概20次」，還有「每分鐘能問幾次」更嚴格的限制——確認過，緊接著上一句馬上問下一句很容易撞到，
     等個一兩分鐘再問就沒事。與其讓它默默失敗，這裡記錄「下一次最早可以問的時間」，介面上可以顯示倒數、把送出鎖住，
     不用再靠使用者自己猜要等多久 */
  const [advisorCooldownUntil, setAdvisorCooldownUntil] = useState(0);
  const ADVISOR_COOLDOWN_MS = 45000;
  /* attachments：這次附的圖片 [{ mimeType, data(base64), thumb(小縮圖 dataURL) }]。
     對話紀錄存在 localStorage，只留小縮圖給畫面顯示，完整圖片只在這一次送出時用，不然幾張照片就塞爆儲存空間 */
  const sendAdvisorMessage = useCallback(async (text, grounded, attachments = []) => {
    const userMsg = { role:"user", text, ...(attachments.length ? { images: attachments.map(a => a.thumb) } : {}) };
    const nextHistory = [...advisorHistory, userMsg];
    setAdvisorHistory(nextHistory);
    setAdvisorLoading(true);
    setAdvisorError(null);
    try {
      // 選英文的話請 AI 用英文回答（背景資料是中文，不特別說的話它會用中文回）
      /* 現在時間每次送出才算（不放進 useMemo，不然 App 開著跨日/跨小時會是舊的）：
         沒告訴 AI 今天幾號，它只能猜，「這個月還剩幾天」「今天股市」這類回答就會對不上 */
      const tw = new Date(Date.now() + 8 * 3600 * 1000);
      const daysInMonth = new Date(Date.UTC(tw.getUTCFullYear(), tw.getUTCMonth() + 1, 0)).getUTCDate();
      const nowLine = `【現在時間】台灣時間 ${tw.getUTCFullYear()}年${tw.getUTCMonth() + 1}月${tw.getUTCDate()}日（星期${"日一二三四五六"[tw.getUTCDay()]}）${String(tw.getUTCHours()).padStart(2, "0")}:${String(tw.getUTCMinutes()).padStart(2, "0")}，這個月含今天還剩 ${daysInMonth - tw.getUTCDate() + 1} 天。回答裡提到日期、星期、剩幾天、台股是否開盤時以這個為準。股票現價是 App 最近一次抓到的報價，不一定是此刻的即時價。\n\n`;
      const base = nowLine + advisorContext;
      const ctx = lang === "en" ? base + "\n\nIMPORTANT: The user reads English. Always reply in clear, natural English, and use English names for categories and terms." : base;
      /* 「Load failed」(Safari) / 「Failed to fetch」(Chrome) 是連線中途斷掉，不是 AI 拒答：
         通常是網路切換、App 切到背景、或回答太長等太久。這種自動重試一次，多半第二次就成功 */
      const isNetErr = e => /load failed|failed to fetch|networkerror|network request failed/i.test(e?.message || "");
      let res;
      try { res = await askAdvisor(nextHistory, ctx, grounded, attachments); }
      catch (e) { if (!isNetErr(e)) throw e; res = await askAdvisor(nextHistory, ctx, grounded, attachments); }
      const { text: reply, sources } = res;
      setAdvisorHistory(h => [...h, { role:"model", text:reply, sources }]);
      setAdvisorCooldownUntil(Date.now() + ADVISOR_COOLDOWN_MS);
    } catch (e) {
      const raw = e.message || "";
      let friendly;
      if (/429|quota|exceed/i.test(raw)) {
        friendly = "問太快了，撞到免費額度「每分鐘限制」，稍等一下下面的倒數結束再問；如果一天內常常撞到，可能是撞到「每天總量」上限（大概20次左右），過一段時間或明天再試，也可以考慮在 Firebase 開通付費方案（Blaze），費用是照實際用量算，個人使用通常很便宜。";
        setAdvisorCooldownUntil(Date.now() + ADVISOR_COOLDOWN_MS);
      } else if (/load failed|failed to fetch|networkerror|network request failed/i.test(raw)) {
        friendly = "連線中斷了，沒收到 AI 的回答（常見原因：網路不穩、切換 Wi-Fi/行動網路、或等待時把 App 切到背景）。已經自動重試過一次，網路穩定後再按一次送出就好。";
      } else if (/app.?check|401|unauthenticated/i.test(raw)) {
        friendly = "AI 服務的安全驗證（App Check）沒通過，請求被擋下了。先重新整理頁面再試一次；如果一直出現，可能是瀏覽器擋掉了 reCAPTCHA（例如廣告攔截器），或 Firebase 主控台的 App Check 設定需要檢查。";
      } else if (/404|not found|no longer available/i.test(raw)) {
        friendly = "AI 模型設定可能過期了（Google 常常會更新/淘汰模型名稱），先跟開發者反應一下，需要更新程式裡的模型名稱。";
      } else {
        friendly = raw || "問不到，稍後再試";
      }
      setAdvisorError(friendly);
    } finally {
      setAdvisorLoading(false);
    }
  }, [advisorHistory, advisorContext, lang]);
  const clearAdvisorHistory = useCallback(() => { setAdvisorHistory([]); setAdvisorError(null); }, []);
  /* AI 顧問收藏：使用者自己挑出來存的回答，放在主資料裡（會跟著雲端同步），清空對話也不會消失；存原文，不能編輯。
     用「問題＋回答」比對是不是已經存過，舊的對話紀錄沒有 id 也對得上 */
  const advisorSaved = d.advisorSaved || [];
  const toggleAdvisorSaved = useCallback((q, msg) => {
    upd("advisorSaved", p => {
      const list = p || [];
      const hit = list.find(s => s.q === q && s.text === msg.text);
      if (hit) return list.filter(s => s.id !== hit.id);
      return [...list, { id:"as" + Date.now(), q, text:msg.text, sources:msg.sources || [], savedAt:TODAY }];
    });
  }, [upd]);
  const removeAdvisorSaved = useCallback((id) => upd("advisorSaved", p => (p || []).filter(s => s.id !== id)), [upd]);

  /* ── 年度現金流預測：4大元素（①總流入 ②剛性扣除 ③專案存錢池［含各專案細分］ ④自由溢流願望/剩餘資金）── */
  const yearlyForecastTable = useMemo(() => {
    // 生活費已經包含訂閱／基本開銷了，不再另外加 subsMo/billsMo
    const livingAmt = allocSettings.defaultLivingCap || guiltFreeGauge.livingBudget || 0;
    const investAmt = (allocSettings.investAllocs && allocSettings.investAllocs.length > 0)
      ? allocSettings.investAllocs.reduce((s,r)=>s+(+r.amt||0),0)
      : (allocSettings.investAmt || allocSettings.defaultInvestAmt || 0);
    return yearlySchedule.map(m => {
      const rigidOverride = incomeSchedule[m.ym]?.rigidOverride;
      const rigid = rigidOverride != null ? rigidOverride : (livingBudgetFor(m.ym) ?? livingAmt) + investAmt;
      const sinkingBreakdown = yearlyGoalSchedule
        .map(g => ({ id:g.id, name:g.name, emoji:g.emoji, alloc: g.perMonth.find(pm=>pm.ym===m.ym)?.alloc || 0 }))
        .filter(x => x.alloc > 0);
      const sinkingAlloc = sinkingBreakdown.reduce((s,x) => s + x.alloc, 0);
      // 願望池與存錢/預備金都屬於「溢流」性質，一起算進這一格；真正細拆要看實際進度，這裡先合併呈現
      const overflowAmt = Math.max(0, m.effectiveIncome - rigid - sinkingAlloc);
      return { ym:m.ym, label:m.label, isPast:m.isPast, isCurrent:m.isCurrent, isSeasonalEstimate:m.isSeasonalEstimate,
        income:m.effectiveIncome, rigid, isRigidOverride: rigidOverride != null, sinkingAlloc, sinkingBreakdown, overflowAmt };
    });
  }, [yearlySchedule, yearlyGoalSchedule, guiltFreeGauge, allocSettings, incomeSchedule]);


  const expCat = useMemo(() => { const m = {}; moTxns.filter(t => t.type === "expense" && t.cat !== "帳戶調整").forEach(t => { const own = t.proxyAmt ? t.amt - t.proxyAmt : t.amt; m[t.cat] = (m[t.cat] || 0) + own; }); return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value); }, [moTxns]);
  const incCat = useMemo(() => { const m = {}; moTxns.filter(t => t.type === "income" && t.tags !== "#往來帳").forEach(t => { m[t.cat] = (m[t.cat] || 0) + t.amt; }); return Object.entries(m).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value); }, [moTxns]);
  const alertAmt = useMemo(() => moTxns.filter(t => t.type === "expense" && ["食物","交通","家居"].includes(t.cat)).reduce((s, t) => s + t.amt, 0), [moTxns]);
  const alertR = moInc > 0 ? alertAmt / moInc : 0;
  const passiveMo = useMemo(() => {
    const total = moTxns.filter(t => t.type === "income" && PASSIVE.includes(t.cat)).reduce((s, t) => s + t.amt, 0);
    return Math.max(0, total - getSweptAmount(curYm, "passive"));
  }, [moTxns, getSweptAmount, curYm]);
  const grpTxns = useMemo(() => {
    const g = {}; let f = [...moTxns].sort((a, b) => b.date.localeCompare(a.date));
    if (sq) f = f.filter(t => (t.desc || "").toLowerCase().includes(sq.toLowerCase()) || t.cat.includes(sq) || (t.acc || "").includes(sq));
    f.forEach(t => { (g[t.date] || (g[t.date] = [])).push(t); }); return Object.entries(g).sort((a, b) => b[0].localeCompare(a[0]));
  }, [moTxns, sq]);

  const hTxns = useMemo(() => txns.filter(t => t.date >= healthRange.s && t.date <= healthRange.e), [txns, healthRange]);
  const hInc = useMemo(() => hTxns.filter(t => t.type === "income" && t.tags !== "#往來帳").reduce((s, t) => s + t.amt, 0), [hTxns]);
  const hExp = useMemo(() => hTxns.filter(t => t.type === "expense" && t.cat !== "帳戶調整").reduce((s, t) => s + (t.proxyAmt ? t.amt - t.proxyAmt : t.amt), 0), [hTxns]);
  const isSingleMo = useMemo(() => { const s = new Date(chartRange.s+"T00:00:00"), e = new Date(chartRange.e+"T00:00:00"); return s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth(); }, [chartRange]);
  
  const chartData = useMemo(() => {
    if (!txns.length || !chartRange.s || !chartRange.e) return [];
    const s = new Date(chartRange.s+"T00:00:00"), e = new Date(chartRange.e+"T00:00:00");
    if (e < s) return [];
    const afterNet = txns.filter(t => t.date > chartRange.e).reduce((acc, t) => t.type === "income" && t.cat !== "帳戶調整" ? acc + t.amt : t.type === "expense" && t.cat !== "帳戶調整" ? acc - t.amt : acc, 0);
    const endAssets = totAssets - afterNet;
    const dayNet = {};
    txns.forEach(t => {
      if (t.date < chartRange.s || t.date > chartRange.e) return;
      if (t.type === "income" && t.cat !== "帳戶調整") dayNet[t.date] = (dayNet[t.date] || 0) + t.amt;
      if (t.type === "expense" && t.cat !== "帳戶調整") dayNet[t.date] = (dayNet[t.date] || 0) - t.amt;
    });
    const result = [];
    let running = endAssets;
    let cur = new Date(e.getTime());
    while (cur >= s) {
      const dateStr = toYmd(cur);
      result.unshift({
        d: isSingleMo ? `${cur.getDate()}日` : `${cur.getMonth() + 1}/${cur.getDate()}`,
        m: `${cur.getFullYear()}/${cur.getMonth() + 1}月`,
        assets: Math.max(0, running),
      });
      running -= (dayNet[dateStr] || 0);
      cur.setDate(cur.getDate() - 1);
    }
    return result;
  }, [txns, chartRange, isSingleMo, totAssets]);

  const [assetView, setAssetView] = useState("level");
  const changeData = useMemo(() => chartData.map((d, i) => ({ ...d, change: i === 0 ? 0 : Math.round(d.assets - chartData[i - 1].assets) })), [chartData]);

  /* ── 最大回撤（優先用每日市值序列，沒有的話退回月度資產序列）── */
  const maxDrawdown = useMemo(() => {
    const series = dailyGrowth.length > 3 ? dailyGrowth.map(d => d.mv) : chartData.map(d => d.assets);
    if (series.length < 2) return null;
    let peak = series[0], maxDD = 0;
    series.forEach(v => { if (v > peak) peak = v; const dd = peak > 0 ? (peak - v) / peak * 100 : 0; if (dd > maxDD) maxDD = dd; });
    return { pct:maxDD, source: dailyGrowth.length > 3 ? "daily" : "monthly" };
  }, [dailyGrowth, chartData]);

  const rl = r => { if (!r.s || !r.e) return "—"; if (r.s === r.e) return r.s; const s = new Date(r.s), e = new Date(r.e); if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) return `${s.getFullYear()}/${s.getMonth() + 1}月`; return `${r.s.slice(5)}~${r.e.slice(5)}`; };
  const prevMo = () => setMonth(({ y, m }) => m === 1 ? { y:y - 1, m:12 } : { y, m:m - 1 });
  const nextMo = () => setMonth(({ y, m }) => m === 12 ? { y:y + 1, m:1 } : { y, m:m + 1 });

  /* ── 統一組裝共用 props，傳給所有頁面與彈窗元件 ── */
  /* 雲端資料大小（帳戶頁才算，JSON 字串的位元組數，跟 Firestore 實際算法差不多） */
  const dataSizeBytes = useMemo(() => tab === "account" ? new Blob([JSON.stringify(d)]).size : 0, [d, tab]);
  /* 左下角的同步狀態小圖示：有登入才顯示，點一下看詳細 */
  const syncBadge = !firebaseEnabled || (!cloudUser && !authLoading) ? null
    : authLoading ? (loadSlow ? { icon:"⚠️ 離線", text:"目前離線：雲端資料還沒讀到，記的帳先存在這台裝置，連上後會合併上傳" } : { icon:"☁️⏳", text:"正在從雲端讀取資料…" })
    : syncStatus === "pending" ? { icon:"☁️⏳", text:"同步中…" }
    : syncStatus === "error" ? { icon:"⚠️ 同步失敗", text:`同步失敗：${syncError || "不明原因"}。稍後會自動重試，資料先存在這台裝置。` }
    : syncStatus === "offline" ? { icon:"⚠️ 離線", text:"目前離線：讀不到雲端資料，這次先只存在這台裝置，重新整理頁面會再試一次，到時會合併上傳" }
    : { icon:"☁️✅", text:"已同步到雲端" };
  const p = {
    C, tab, setTab, iSt, fmt, fmtPrice, toTWD, pnlColor, upd, setModal, modal, close, confirm, TODAY,
    accs, txns, debts, subs, bills, stocks, pools, cats, rates, goals, policies,
    stSum, stByAcc, stTotMv, stTotCost, visA, totAssets, netWorth, totDebt, totPay, totRec, cashBal,
    ceMap, CE, AT, PIE, moTxns, moInc, moExp, hTxns, hInc, hExp, subsMo, billsMo, monthlyEquiv, DAYS,
    chartData, chartRange, setChartRange, isSingleMo, allocPie, holdPie, invGrowth, assetView, setAssetView, changeData,
    dailyGrowth, loadingDaily, fetchDailyGrowth, EMOTIONS, emotionReview,
    watchlist, addToWatchlist, removeFromWatchlist, COOLDOWN_MS, recentTradeCount, TRADE_FREQ_WARN,
    tradeStats, maxDrawdown, benchmarkData, loadingBenchmark, fetchBenchmarkCompare, totalRealizedPnl, fetchDailyHistory,
    watchStocks, addWatchStock, removeWatchStock, refreshWatchStocks, loadingWatch,
    dailyPnlHeatmap, sectorPie, updateStockMeta,
    incCat, expCat, chartView, setChartView, healthRange, setHealthRange,
    useMvForAssets, setUseMvForAssets, toggleMv, poolThisMo, fetchAllPrices, ALL_CURS, theme,
    collapsed, toggleSection, setNT, nT, T0, descHistoryByCat, descHistory, tagsHistory,
    invTab, setInvTab, invPie, setInvPie, selStock, setSelStock, sellF, setSellF, buyF, setBuyF,
    initF, setInitF, selPool, setSelPool, recAmt, setRecAmt, doRecognize, adjBal,
    selAcc, setSelAcc, newBal, setNewBal, adjDesc, setAdjDesc,
    nG, setNG, G0, editGoal, setEditGoal, nPL, setNPL, PL0, selPolicy, setSelPolicy,
    premAmt, setPremAmt, premAcc, setPremAcc, surrenderAmt, setSurrenderAmt, surrenderAcc, setSurrenderAcc,
    showGoalEP, setShowGoalEP, LEARN_DATA, MANUAL_DATA,
    APP_VER, changeTheme, THEMES, showHDP, setShowHDP,
    lang, changeLang, tr, LANGUAGES,
    firebaseEnabled, cloudUser, authLoading, syncStatus, syncError, listBackups, restoreBackup, dataSizeBytes, doCloudLogin, doAppleLogin, doAnonLogin, doCloudLogout, doUpdateNickname, doDeleteCloudData, wipeAllData,
    doEmailRegister, doEmailLogin, doPasswordReset,
    hideAmounts, toggleHideAmounts,
    nS, setNS, S0, saveSub, addSub, toggleSub, deleteSub, nB, setNB, B0, saveBill, addBill, toggleBill, deleteBill,
    nAcc, setNAcc, addAcc, payF, setPayF, doPayCred, doBuy, doSell, doInit, deleteTrade,
    nD, setND, D0, addDebt, settleDebt, setSettleDebt, editDebt, setEditDebt, settleAcc, setSettleAcc, settleCustomAmt, setSettleCustomAmt,
    selTxn, setSelTxn, selSub, setSelSub, selBill, setSelBill, saveTxn, delTxn, addCustomCE, CUR_NAME, updMulti, isGoalSpendTxn,
    sq, setSq, showSq, setShowSq, alertR, alertAmt, passiveMo, grpTxns, rl, prevMo, nextMo, totPools, month,
    expensePools, totExpensePools, customCE: d.customCE, catBudgets, catBudgetsByMonth, catBudgetOff, toggleCatBudget, livingBudgetOfMonth, notLivingExcluded,
    savingsTargets, setSavingsTarget, applyGoalAllocation, resolveGoalDestinations, removeSavingsTarget, savingsProgress, curYm, nextYm, curSavingsTarget, nextSavingsTarget, curYmGoalTargets, getGoalSavingsTarget, showNextMonthReminder, financialSuggestion, guiltFreeGauge,
    livingStreak, STREAK_MILESTONES, DEFAULT_STREAK_REWARDS, setStreakReward,
    budget502030, createEmergencyFund, pageBack, openPage, portfolioNow, dividendEst, loadingDiv, fetchDividendEstimate, dividendAnnounce, loadingDivAnn, divAnnFetched, fetchDividendAnnounce, portfolioHistory: d.portfolioHistory || [], livingBudgetFor, setLivingBudgetForMonth,
    aiEnabled, aiGroundedEnabled, advisorHistory, advisorLoading, advisorError, sendAdvisorMessage, clearAdvisorHistory, advisorCooldownUntil,
    advisorSaved, toggleAdvisorSaved, removeAdvisorSaved,
    getSweptAmount, addSweptAmount,
    incomeSchedule, setIncomeSchedule, setRigidOverride, startNextMonthPlan, yearlySchedule, yearlyGoalSchedule, yearlyForecastTable,
    getIncomeItems, setIncomeItems, setDefaultIncomeItems,
    goalCurrentAmount, goalDisplayAmount, isGoalArchived, isGoalComplete, setGoalArchived, allocSettings, setAllocSettings, computeAllocation, priceForTicker, goalRecurringAmount, scheduledRecurringValue, pendingAutoInvest, confirmAutoInvest, updateGoalRecurringSchedule, goalStockShares,
    buckets, addBucket, updateBucket, deleteBucket, moveBucket, transferBucket, doAccountTransfer, doTransfer, chargeFromAccField, accFieldLabel, growthBucket, setGrowthBucket, offsetGoal, setOffsetGoal, depositGoal, setDepositGoal,
    moDate, setMoDate, searchQ, setSearchQ,
    // 共用 UI atoms 元件
    Sheet, Inp, Sl, Fld, CalcInp, AutoInput, DatePicker, CatPicker, EmojiPicker, guessEmoji, StockPriceChart,
    InfoBtn, ConfirmDialog, Card, SH, Bdg, Btn, TP, SwipeRow
  };

  return (
    <>
      <style>{`
        .fz-shell { max-width: 480px; }
        @media (min-width: 700px) { .fz-shell { max-width: 640px; } }
        @media (min-width: 1024px) { .fz-shell { max-width: 780px; } }
      `}</style>
      <div className="fz-shell" style={{ position:"relative", margin:"0 auto", height:"100dvh", overflow:"hidden", background:C.bg, color:C.text, fontFamily:"'Noto Sans TC',system-ui,sans-serif", display:"flex", flexDirection:"column" }}>
        
        {/* 頁面切換控制 */}
        <div style={{ flex:1, minHeight:0, overflowY:"auto", overflowX:"hidden", paddingBottom:140, WebkitOverflowScrolling:"touch", paddingTop:"env(safe-area-inset-top, 44px)" }}>
          {tab === "overview" && <OverviewPage {...p} />}
          {tab === "wallet"   && <WalletPage {...p} />}
          {tab === "charts"   && <ChartsPage {...p} />}
          {tab === "notes"    && <NotesPage {...p} />}
          {tab === "invest"   && <InvestPage {...p} />}
          {tab === "goals"    && <GoalsPage {...p} />}
          {tab === "subsbills" && <SubsBillsPage {...p} />}
          {tab === "settings" && <SettingsPage {...p} />}
          {tab === "advisor" && <AdvisorPage {...p} />}
          {tab === "userGuide" && <UserGuidePage {...p} />}
          {tab === "account" && <AccountPage {...p} />}
          {tab === "language" && <LanguagePage {...p} />}
          {tab === "theme" && <ThemePage {...p} />}
          {tab === "strategies" && <StrategiesPage {...p} />}
        </div>

        {/* 同步狀態小圖示：放左下角、導覽列上方（跟右下角記帳鈕對稱；右上角會擋到各頁的按鈕），記完帳看到 ✅ 才代表真的存到雲端了 */}
        {syncBadge && (
          <button onClick={() => alert(syncBadge.text)} title={syncBadge.text}
            style={{ position:"absolute", bottom:"calc(80px + env(safe-area-inset-bottom,0px))", left:12, zIndex:25, padding:"2px 6px", borderRadius:10, background:`${C.surface}cc`, border:`1px solid ${C.border}`, color:C.warn, fontSize:11, fontWeight:700, lineHeight:1.4, cursor:"pointer" }}>
            {syncBadge.icon}
          </button>
        )}

        {/* 雲端資料還在讀取時先蓋住整個畫面不給操作：這段時間記的帳以前會被讀回來的雲端資料蓋掉；超過 10 秒就放行 */}
        {firebaseEnabled && authLoading && !loadSlow && (
          <div style={{ position:"absolute", inset:0, zIndex:60, background:C.bg, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:8 }}>
            <div style={{ fontSize:28 }}>⏳</div>
            <div style={{ fontSize:13, fontWeight:700, color:C.text }}>同步中，請稍候</div>
            <div style={{ fontSize:11, color:C.muted }}>正在從雲端讀取最新的資料</div>
          </div>
        )}

        {/* 記帳快速懸浮鈕：用 absolute 相對於上面這個已經置中、有最大寬度的外框定位，寬螢幕（平板/電腦）才不會飄到瀏覽器最右邊 */}
        {tab === "overview" && (
          <button onClick={() => { setNT({ ...T0, acc:accs.filter(a => a.type !== "credit")[0]?.name || "" }); setModal("addTxn"); }} style={{ position:"absolute", bottom:"calc(76px + env(safe-area-inset-bottom,0px))", right:18, width:54, height:54, borderRadius:"50%", background:`linear-gradient(135deg,${C.accent},${C.accentD})`, border:"none", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", boxShadow:`0 6px 24px ${C.accent}55`, zIndex:25, fontSize:22 }}>✏️</button>
        )}

        {/* 底部導覽列 */}
        <div style={{ position:"absolute", bottom:0, left:0, right:0, background:C.surface, borderTop:`1px solid ${C.border}`, paddingBottom:"env(safe-area-inset-bottom,0px)", zIndex:30 }}>
          <div style={{ display:"flex", justifyContent:"space-around", overflowX:"auto", WebkitOverflowScrolling:"touch", paddingLeft:4, paddingRight:4 }}>
            {[{ k:"overview", i:"📊", l:tr("nav_overview") }, { k:"wallet", i:"👛", l:tr("nav_wallet") }, { k:"charts", i:"📉", l:tr("nav_charts") }, { k:"notes", i:"👥", l:tr("nav_notes") }, { k:"invest", i:"📈", l:tr("nav_invest") }, { k:"settings", i:"☰", l:tr("nav_more") }].map(t => {
              const active = tab === t.k || (t.k === "settings" && ["goals","subsbills","advisor","userGuide","account","language","theme","strategies"].includes(tab));
              return (
                <button key={t.k} onClick={() => setTab(t.k)} style={{ flex:"1 1 0", minWidth:52, display:"flex", flexDirection:"column", alignItems:"center", gap:2, padding:"10px 0", background:"none", border:"none", cursor:"pointer", color:active ? C.accent : C.muted }}>
                  <span style={{ fontSize:active ? 21 : 18 }}>{t.i}</span>
                  <span style={{ fontSize:11, fontWeight:700 }}>{t.l}</span>
                  {active && <div style={{ width:4, height:4, borderRadius:"50%", background:C.accent }} />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 彈窗渲染區 */}
        <TxnModals {...p} />
        <WalletModals {...p} />
        <StockModals {...p} />
        <DebtModals {...p} />
        <OtherModals {...p} />

        {/* 確認刪除彈窗 */}
        {confirmDlg && <ConfirmDialog msg={confirmDlg.msg} okLabel={confirmDlg.okLabel} onOk={() => {
          if (confirmDlg.skipUndo) {
            confirmDlg.onOk();
            closeConfirm();
            return;
          }
          const snapshot = d;
          confirmDlg.onOk();
          closeConfirm();
          setUndoInfo({ snapshot, label: confirmDlg.msg, okLabel: confirmDlg.okLabel });
          if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
          undoTimerRef.current = setTimeout(() => setUndoInfo(null), 6000);
        }} onCancel={closeConfirm} />}
        {undoInfo && (
          <div style={{ position:"absolute", bottom:"calc(70px + env(safe-area-inset-bottom,0px))", left:16, right:16, zIndex:250, display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, padding:"12px 16px", borderRadius:14, background:C.surface, border:`1px solid ${C.borderL}`, boxShadow:"0 8px 24px rgba(0,0,0,0.4)" }}>
            <span style={{ fontSize:13, color:C.text, fontWeight:700, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{(undoInfo.okLabel || "確認刪除").replace("確認", "已")}</span>
            <button onClick={undoDelete} style={{ flexShrink:0, padding:"7px 16px", borderRadius:10, background:C.accent, color:"#fff", border:"none", fontWeight:900, fontSize:13, cursor:"pointer" }}>↩️ 復原</button>
          </div>
        )}
      </div>
    </>
  );
}
