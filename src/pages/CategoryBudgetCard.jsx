import { useMemo, useState } from "react";

/* ══════════════════════════════════════════════════════
   分類預算（總覽頁）
   顏色用 danger/teal/warn 而不是 income/expense：有些主題是台灣習慣（收入紅、支出綠），用 expense 色表示超支會變成綠色
   ══════════════════════════════════════════════════════
   自己挑支出類別、每類每月分多少錢，總覽頁顯示「這個月每類已花 / 預算」進度條。
   每個月可以設不一樣的預算：存在 d.catBudgetsByMonth = { "2026-12": { 食物: 8000, … } }。
   沒設定的月份會「往前沿用」最近一個有設定的月份（設一次之後每個月都跟著，改了某個月就從那個月開始用新的，過去的月份不受影響）；
   往前都找不到的話用 d.catBudgets（第一版留下的「每月共用一組」，當最底層的預設）。
   編輯時可以勾「只改這個月」：下個月如果還沒自己的設定，會先把原本的預算寫進下個月，這樣下個月起就恢復原樣。
   「已花」的算法跟總覽的支出一樣：扣掉代墊的部分、不算帳戶調整；花目標存款（#目標支出）是事先存好的錢，不算進來。
   要分配的總額是「智慧分流」算出來那個月的生活費（livingBudget，跟總覽的生活水位同一個數字），
   「已花」也跟生活水位一樣排除「不列入生活費」的交易和帳戶，兩邊數字才對得起來。
   編輯時每個類別旁邊會附「近 3 個月平均」當參考，可以一鍵照過去比例把生活費分到各類別。 */

const SKIP_CATS = ["往來帳", "帳戶調整"];
const spentAmt = (t) => (t.proxyAmt ? t.amt - t.proxyAmt : t.amt);

const ymOf = (y, m) => { const d = new Date(y, m - 1, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const monthLabel = (ym) => `${+ym.slice(5)}月`;

export default function CategoryBudgetCard({ C, iSt, fmt, tr, upd, cats, txns, moTxns, moInc, month, ceMap, catBudgets: baseBudgets, catBudgetsByMonth, livingBudget = 0, notLivingExcluded, setModal, onTurnOff, isGoalSpendTxn, maskStyle }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const [onlyThisMonth, setOnlyThisMonth] = useState(false);

  const ym = ymOf(month.y, month.m);
  const nextYm = ymOf(month.y, month.m + 1);
  /* 某個月實際用的預算：自己有設定就用自己的，不然往前找最近一個有設定的月份，再不然用最底層預設 */
  const budgetFor = (target) => {
    const from = Object.keys(catBudgetsByMonth).filter(k => k <= target).sort().pop();
    return { budgets: from ? catBudgetsByMonth[from] : baseBudgets, from: from || null };
  };
  const { budgets: catBudgets, from: budgetFrom } = budgetFor(ym);
  const ownSetting = budgetFrom === ym;

  const isBudgetExpense = (t) => t.type === "expense" && !SKIP_CATS.includes(t.cat) && !isGoalSpendTxn(t) && (!notLivingExcluded || notLivingExcluded(t));

  /* 這個月（總覽目前切到的月份）每個類別花了多少 */
  const spentByCat = useMemo(() => {
    const m = {};
    moTxns.filter(isBudgetExpense).forEach(t => { m[t.cat] = (m[t.cat] || 0) + spentAmt(t); });
    return m;
  }, [moTxns]);

  /* 前 3 個月每個類別的月平均，編輯時當參考（沒紀錄的月份不算進分母） */
  const avgByCat = useMemo(() => {
    const yms = [1, 2, 3].map(k => {
      const d = new Date(month.y, month.m - 1 - k, 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    });
    const sum = {}, active = new Set();
    txns.forEach(t => {
      const ym = t.date.slice(0, 7);
      if (!yms.includes(ym)) return;
      active.add(ym);
      if (isBudgetExpense(t)) sum[t.cat] = (sum[t.cat] || 0) + spentAmt(t);
    });
    const n = active.size || 1;
    return Object.fromEntries(Object.entries(sum).map(([c, v]) => [c, Math.round(v / n)]));
  }, [txns, month]);

  const expCats = (cats?.expense || []).filter(c => !SKIP_CATS.includes(c));
  const rows = Object.entries(catBudgets).filter(([, v]) => +v > 0);
  const totalBudget = rows.reduce((s, [, v]) => s + +v, 0);
  const totalSpent = rows.reduce((s, [c]) => s + (spentByCat[c] || 0), 0);
  /* 沒放預算的類別也有花錢的話，合併成一行「未分配類別」，總額才對得起來 */
  const unbudgetedSpent = Object.entries(spentByCat).filter(([c]) => !(+catBudgets[c] > 0)).reduce((s, [, v]) => s + v, 0);

  const startEdit = () => {
    setDraft(Object.fromEntries(Object.entries(catBudgets).filter(([, v]) => +v > 0).map(([c, v]) => [c, String(v)])));
    setOnlyThisMonth(false);
    setEditing(true);
  };
  const save = () => {
    const clean = {};
    Object.entries(draft).forEach(([c, v]) => { const n = Math.round(+v); if (n > 0) clean[c] = n; });
    const nextHasOwn = !!catBudgetsByMonth[nextYm];
    const nextBefore = budgetFor(nextYm).budgets; // 改之前下個月原本會用的預算
    upd("catBudgetsByMonth", p => {
      const n = { ...(p || {}), [ym]: clean };
      if (onlyThisMonth && !nextHasOwn) n[nextYm] = { ...nextBefore };
      return n;
    });
    setEditing(false);
  };
  /* 這個月不要自己的設定了，改回沿用前面月份的 */
  const resetToInherited = () => {
    upd("catBudgetsByMonth", p => { const n = { ...(p || {}) }; delete n[ym]; return n; });
    setEditing(false);
  };
  /* 照近 3 個月各類別花費的比例，把這個月的生活費分下去（以百元為單位，尾數補到最大的那一類，總額剛好等於生活費） */
  const splitLiving = () => {
    const base = expCats.filter(c => avgByCat[c] > 0);
    const sum = base.reduce((s, c) => s + avgByCat[c], 0);
    if (!sum || !(livingBudget > 0)) return;
    const next = {};
    base.forEach(c => { next[c] = Math.floor(livingBudget * avgByCat[c] / sum / 100) * 100; });
    const top = base.reduce((a, c) => (avgByCat[c] > avgByCat[a] ? c : a), base[0]);
    next[top] += livingBudget - Object.values(next).reduce((s, v) => s + v, 0);
    setDraft(Object.fromEntries(Object.entries(next).filter(([, v]) => v > 0).map(([c, v]) => [c, String(v)])));
  };
  const fillFromAvg = () => {
    const next = { ...draft };
    expCats.forEach(c => { if (avgByCat[c] > 0 && !(+next[c] > 0)) next[c] = String(Math.ceil(avgByCat[c] / 100) * 100); });
    setDraft(next);
  };

  const cardSt = { margin: "0 16px 12px", padding: "14px 14px", borderRadius: 20, background: C.card };
  const header = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
        <span style={{ fontSize: 14 }}>📊</span>
        <span style={{ fontSize: 11, fontWeight: 700, color: C.textSub }}>{monthLabel(ym)} {tr("分類預算")}</span>
        {rows.length > 0 && !editing && (
          <span style={{ fontSize: 9, fontWeight: 700, padding: "1px 6px", borderRadius: 8, color: ownSetting ? C.accentL : C.muted, background: ownSetting ? `${C.accent}18` : C.border }}>
            {ownSetting ? tr("本月設定") : budgetFrom ? `${tr("沿用")} ${monthLabel(budgetFrom)}` : tr("預設")}
          </span>
        )}
      </div>
      {!editing && (
        <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
          {rows.length > 0 && <button onClick={startEdit} style={{ background: "none", border: "none", cursor: "pointer", color: C.accentL, fontSize: 12, fontWeight: 700 }}>✏️ {tr("編輯")}</button>}
          {onTurnOff && <button onClick={onTurnOff} title={tr("關閉分類預算")} style={{ background: "none", border: "none", cursor: "pointer", color: C.muted, fontSize: 13, padding: "0 4px" }}>✕</button>}
        </div>
      )}
    </div>
  );

  /* ── 編輯模式 ── */
  if (editing) {
    const draftTotal = Object.values(draft).reduce((s, v) => s + (+v > 0 ? +v : 0), 0);
    const left = livingBudget - draftTotal;
    const hasAvg = expCats.some(c => avgByCat[c] > 0);
    const hasLiving = livingBudget > 0;
    return (
      <div style={cardSt}>
        {header}
        <div style={{ fontSize: 11, color: C.muted, marginBottom: 10, lineHeight: 1.5 }}>{tr("每個類別每月要分多少，填 0 或空白代表不設預算。灰字是近 3 個月平均，可以參考。")}</div>
        {hasLiving ? (
          <div style={{ marginBottom: 10, padding: "10px 12px", borderRadius: 12, background: `${C.teal}14`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, color: C.textSub }}>🍜 {tr("可分配的生活費（智慧分流）")}</span>
            <b style={{ fontSize: 15, color: C.teal }}>{fmt(livingBudget)}</b>
          </div>
        ) : (
          <div style={{ marginBottom: 10, padding: "10px 12px", borderRadius: 12, background: `${C.warn}14`, fontSize: 12, color: C.textSub, lineHeight: 1.5 }}>
            {tr("這個月還沒有生活費金額，先到智慧分流設定，才知道有多少可以分配。")}
            {setModal && <button onClick={() => setModal("allocEngine")} style={{ display: "block", marginTop: 6, padding: "6px 10px", borderRadius: 10, background: C.accent, border: "none", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>🧠 {tr("智慧分流")}</button>}
          </div>
        )}
        {hasLiving && hasAvg && (
          <button onClick={splitLiving} style={{ width: "100%", marginBottom: 8, padding: "8px", borderRadius: 12, background: C.accent, border: "none", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer" }}>⚖️ {tr("照過去花費比例自動分配生活費")}</button>
        )}
        {hasAvg && (
          <button onClick={fillFromAvg} style={{ width: "100%", marginBottom: 10, padding: "8px", borderRadius: 12, background: `${C.accent}18`, border: "none", color: C.accentL, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>✨ {tr("空白的類別用近 3 個月平均填入")}</button>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {expCats.map(c => (
            <div key={c} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 16, width: 22, textAlign: "center", flexShrink: 0 }}>{ceMap[c] || "📦"}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c}</div>
                {avgByCat[c] > 0 && <div style={{ fontSize: 10, color: C.muted }}>{tr("近3月平均")} {fmt(avgByCat[c])}</div>}
              </div>
              <input type="number" inputMode="numeric" min="0" placeholder="0" value={draft[c] ?? ""}
                onChange={e => setDraft(p => ({ ...p, [c]: e.target.value }))}
                style={{ ...iSt, width: 110, flexShrink: 0, textAlign: "right", padding: "7px 10px", fontSize: 14 }} />
            </div>
          ))}
        </div>
        <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 12, background: C.bg, fontSize: 12, lineHeight: 1.7 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: C.textSub }}>{tr("已分配")}</span><b style={{ color: C.text }}>{fmt(draftTotal)}</b></div>
          {hasLiving && <>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: C.textSub }}>{tr("生活費")}</span><b style={{ color: C.text }}>{fmt(livingBudget)}</b></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: C.textSub }}>{left >= 0 ? tr("還沒分配") : tr("超出生活費")}</span><b style={{ color: left === 0 ? C.teal : left > 0 ? C.warn : C.danger }}>{left === 0 ? `✅ ${tr("剛好分完")}` : fmt(Math.abs(left))}</b></div>
          </>}
        </div>
        <label style={{ display: "flex", alignItems: "flex-start", gap: 8, marginTop: 12, fontSize: 12, color: C.textSub, lineHeight: 1.5, cursor: "pointer" }}>
          <input type="checkbox" checked={onlyThisMonth} onChange={e => setOnlyThisMonth(e.target.checked)} style={{ marginTop: 3 }} />
          <span>{tr("只改這個月（下個月恢復原本的預算）")}<br /><span style={{ fontSize: 10, color: C.muted }}>{tr("不勾的話，之後的月份都會沿用這次的設定，直到你再改")}</span></span>
        </label>
        {ownSetting && (
          <button onClick={resetToInherited} style={{ width: "100%", marginTop: 10, padding: "8px", borderRadius: 12, background: "none", border: `1px solid ${C.border}`, color: C.textSub, fontWeight: 700, fontSize: 12, cursor: "pointer" }}>↩️ {tr("這個月改回沿用前面月份的預算")}</button>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button onClick={() => setEditing(false)} style={{ flex: 1, padding: "10px", borderRadius: 14, background: C.border, border: "none", color: C.textSub, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{tr("取消")}</button>
          <button onClick={save} style={{ flex: 2, padding: "10px", borderRadius: 14, background: C.accent, border: "none", color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>{tr("儲存")}</button>
        </div>
      </div>
    );
  }

  /* ── 還沒設定 ── */
  if (rows.length === 0) {
    return (
      <div style={cardSt}>
        {header}
        <div style={{ fontSize: 12, color: C.muted, lineHeight: 1.5, marginBottom: 10 }}>{tr("把智慧分流的生活費分到各個類別，這裡會顯示每一類還剩多少可以花。")}</div>
        <button onClick={startEdit} style={{ width: "100%", padding: "10px", borderRadius: 14, background: C.accent, border: "none", color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>＋ {tr("設定分類預算")}</button>
      </div>
    );
  }

  /* ── 顯示每一類進度 ── */
  const totalPct = totalBudget > 0 ? totalSpent / totalBudget : 0;
  return (
    <div style={cardSt}>
      {header}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
        <span style={{ fontSize: 12, color: C.textSub }}>{tr("已花")} <b style={{ color: C.text, ...maskStyle }}>{fmt(totalSpent)}</b> ／ {tr("預算")} <span style={maskStyle}>{fmt(totalBudget)}</span></span>
        <span style={{ fontSize: 12, fontWeight: 700, color: totalSpent > totalBudget ? C.danger : C.teal, ...maskStyle }}>
          {totalSpent > totalBudget ? `${tr("超支")} ${fmt(totalSpent - totalBudget)}` : `${tr("還剩")} ${fmt(totalBudget - totalSpent)}`}
        </span>
      </div>
      {livingBudget > 0 && totalBudget !== livingBudget && (
        <div style={{ fontSize: 10, color: totalBudget > livingBudget ? C.danger : C.muted, marginBottom: 6, ...maskStyle }}>
          🍜 {tr("生活費")} {fmt(livingBudget)}・{totalBudget > livingBudget ? `${tr("分配超出")} ${fmt(totalBudget - livingBudget)}` : `${tr("還沒分配")} ${fmt(livingBudget - totalBudget)}`}
        </div>
      )}
      <div style={{ height: 6, borderRadius: 3, background: C.border, overflow: "hidden", marginBottom: 12 }}>
        <div style={{ height: "100%", borderRadius: 3, width: `${Math.min(100, totalPct * 100)}%`, background: totalPct > 1 ? C.danger : totalPct > 0.85 ? C.warn : C.teal, transition: "width .5s" }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {rows.sort((a, b) => (spentByCat[b[0]] || 0) / b[1] - (spentByCat[a[0]] || 0) / a[1]).map(([c, budget]) => {
          const spent = spentByCat[c] || 0;
          const pct = spent / budget;
          const col = pct > 1 ? C.danger : pct > 0.85 ? C.warn : C.accent;
          return (
            <div key={c}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, fontSize: 12, marginBottom: 4 }}>
                <span style={{ fontSize: 14 }}>{ceMap[c] || "📦"}</span>
                <span style={{ flex: 1, minWidth: 0, fontWeight: 700, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c}</span>
                <span style={{ color: C.muted, fontSize: 11, flexShrink: 0, ...maskStyle }}>{fmt(spent)} / {fmt(budget)}</span>
                <span style={{ fontWeight: 700, color: pct > 1 ? C.danger : C.textSub, fontSize: 11, flexShrink: 0, minWidth: 58, textAlign: "right", ...maskStyle }}>
                  {pct > 1 ? `−${fmt(spent - budget)}` : `${tr("還剩")} ${fmt(budget - spent)}`}
                </span>
              </div>
              <div style={{ height: 5, borderRadius: 3, background: C.border, overflow: "hidden" }}>
                <div style={{ height: "100%", borderRadius: 3, width: `${Math.min(100, pct * 100)}%`, background: col, transition: "width .5s" }} />
              </div>
            </div>
          );
        })}
      </div>
      {unbudgetedSpent > 0 && (
        <div style={{ marginTop: 10, fontSize: 11, color: C.muted }}>{tr("沒設預算的類別另外花了")} <span style={maskStyle}>{fmt(unbudgetedSpent)}</span></div>
      )}
    </div>
  );
}
