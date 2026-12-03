import { useState, useEffect } from "react";

export default function StockModals({ 
  C, modal, close, iSt, fmt, fmtPrice, toTWD, pnlColor, upd, setModal, confirm, TODAY,
  accs, txns, debts, subs, bills, stocks, pools, cats, rates, goals, policies,
  stSum, stByAcc, stTotMv, stTotCost, visA, totAssets, netWorth, totDebt, totPay, totRec,
  cashBal, ceMap, CE, AT, PIE, ALL_CURS, theme,
  collapsed, toggleSection, nT, setNT, T0, descHistory, descHistoryByCat, tagsHistory,
  isSingleMo, chartRange, healthRange, setHealthRange, useMvForAssets, fetchAllPrices,
  selStock, setSelStock, sellF, setSellF, buyF, setBuyF, initF, setInitF,
  selPool, setSelPool, recAmt, setRecAmt, doRecognize, adjBal,
  selAcc, setSelAcc, newBal, setNewBal, adjDesc, setAdjDesc,
  nG, setNG, addGoal, editGoal, setEditGoal,
  selPolicy, setSelPolicy, nPL, setNPL, addPolicy,
  premAmt, setPremAmt, premAcc, setPremAcc,
  surrenderAmt, setSurrenderAmt, surrenderAcc, setSurrenderAcc,
  showGoalEP, setShowGoalEP, LEARN_DATA, MANUAL_DATA,
  nS, setNS, S0, selSub, setSelSub, saveSub, addSub,
  nB, setNB, B0, selBill, setSelBill, saveBill, addBill,
  nAcc, setNAcc, addAcc, payF, setPayF, doPayCred,
  showHDP, setShowHDP, doBuy, doSell, doInit, deleteTrade,
  nD, setND, addDebt, editDebt, setEditDebt,
  settleDebt, setSettleDebt, settleAcc, setSettleAcc,
  settleCustomAmt, setSettleCustomAmt, selTxn, setSelTxn,
  saveTxn, delTxn, moExp, moInc, moTxns, addCustomCE, ceMap: _ce, EMOTIONS, emotionReview, updateStockMeta, StockPriceChart,
  watchlist, addToWatchlist, removeFromWatchlist, COOLDOWN_MS,
  // 接收全域共用 UI Atoms 元件
  Sheet, Inp, Sl, Fld, CalcInp, Btn, Card, Bdg, SwipeRow, tr, hideAmounts
}) {

  // 表單重置預設值
  const BF0 = { acc:"", ticker:"", name:"", market:"TW", shares:"", avgCost:"", totalCost:"", fee:"0", curPrice:"", fromAcc:"", fxRate:"" };
  const usdNow = rates.USD || 1;
  /* 從帳戶扣/入股票幣別金額時，帳戶實際會動多少（跟 App 的 stockAmtInAcc 同一套算法，表單上先給你看） */
  const amtInAcc = (amt, cur, fx, acc) => (!acc || (acc.cur||"TWD") === cur) ? amt : Math.round(amt * fx / (rates[acc.cur||"TWD"] || 1) * 100) / 100;

  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [editingTrade, setEditingTrade] = useState(null);
  const [peek, setPeek] = useState(false);
  const doPeek = () => { setPeek(true); setTimeout(() => setPeek(false), 3000); };
  const maskStyle = (hideAmounts && !peek) ? { filter:"blur(6px)", userSelect:"none" } : {};
  const [tradeDraft, setTradeDraft] = useState({ shares:"", price:"", totalCost:"", fxRate:"" });
  const [tradeMonth, setTradeMonth] = useState(null);
  useEffect(() => { setTradeMonth(null); }, [selStock?.id]);

  /* ── 追高偵測：今日漲幅過大，或買進價明顯高於現有均成本 ── */
  const existingBuyStock = stocks.find(s => s.ticker === buyF.ticker && s.acc === buyF.acc);
  const existingBuySum = existingBuyStock ? stSum.find(s => s.id === existingBuyStock.id) : null;
  const buyChgPct = existingBuyStock?._extra?.chgPct;
  const priceEntered = +buyF.avgCost || 0;
  const isChasingHigh = (buyChgPct !== undefined && buyChgPct > 3) || (existingBuySum?.avgCost > 0 && priceEntered > existingBuySum.avgCost * 1.08);

  /* ── 部位大小風控：這筆買進佔總資產的比重 ── */
  const buyTotalCost = +buyF.totalCost || ((+buyF.shares||0) * (+buyF.avgCost||0)) + (+buyF.fee||0);
  const buyFx = buyF.market === "US" ? (+buyF.fxRate > 0 ? +buyF.fxRate : usdNow) : 1;
  const posPct = totAssets > 0 ? (buyTotalCost * buyFx / totAssets * 100) : 0; // 美股換成台幣再跟總資產比
  const isOverConcentrated = posPct > 20;

  const handleConfirmBuy = () => {
    if (isChasingHigh && !(buyF.buyReason || "").trim()) { setAttemptedSubmit(true); return; }
    setAttemptedSubmit(false);
    doBuy();
  };
  const handleCooldown = () => {
    if (!buyF.ticker) return;
    addToWatchlist({ ticker:buyF.ticker, name:buyF.name, market:buyF.market, acc:buyF.acc, note:buyF.buyReason || "" });
    setBuyF(BF0); setAttemptedSubmit(false); close();
  };

  return (
    <>
        {modal === "buyStock" && <Sheet title={tr("記錄買入")} onClose={close}>
          <Sl label={tr("證券帳戶")} value={buyF.acc} onChange={e => setBuyF(p => ({ ...p, acc:e.target.value }))}><option value="">— {tr("選擇")} —</option>{accs.filter(a => a.type === "investment").map(a => <option key={a.id} value={a.name}>{a.name}</option>)}</Sl>
          
          {/* 記憶上次買入 */}
          {stocks.length > 0 && <div style={{ marginBottom:10 }}>
            <div style={{ fontSize:11, color:C.muted, marginBottom:6 }}>📌 {tr("重複買入（點選帶入）")}</div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {[...new Map(stocks.map(s=>[s.ticker,s])).values()].map(s => (
                <button key={s.ticker} onClick={() => setBuyF(p => ({ ...p, ticker:s.ticker, name:s.name, market:s.market, acc:p.acc||s.acc }))}
                  style={{ padding:"4px 10px", borderRadius:10, fontSize:12, fontWeight:700, background:buyF.ticker===s.ticker?`${C.accent}30`:C.card, color:buyF.ticker===s.ticker?C.accentL:C.textSub, border:`1px solid ${buyF.ticker===s.ticker?C.accent:C.border}`, cursor:"pointer" }}>
                  {s.ticker}
                </button>
              ))}
            </div>
          </div>}
          
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
            <div>
              <Inp label={tr("股票代號")} placeholder="0050 / AAPL" value={buyF.ticker} onChange={e => setBuyF(p => ({ ...p, ticker:e.target.value.toUpperCase().replace(/\.TW$|\.US$/i,"") }))} />
              {buyF.ticker.includes(".") && <div style={{ fontSize:11, color:C.warn, marginTop:3 }}>⚠️ {tr("不需要加 .TW 或 .US")}</div>}
            </div>
            <Inp label={tr("股票名稱")} placeholder="元大台灣50" value={buyF.name} onChange={e => setBuyF(p => ({ ...p, name:e.target.value }))} />
          </div>
          <Sl label={tr("市場")} value={buyF.market} onChange={e => setBuyF(p => ({ ...p, market:e.target.value }))}><option value="TW">{tr("台股 TW")}</option><option value="US">{tr("美股 US")}</option></Sl>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
            <Inp label={tr("股數")} type="number" placeholder="1000" value={buyF.shares} onChange={e => setBuyF(p => ({ ...p, shares:e.target.value, totalCost:p.avgCost?String(Math.round(+e.target.value*+p.avgCost+(+p.fee||0))):p.totalCost }))} />
            <Inp label={tr("均成本（每股）")} type="number" placeholder="63" value={buyF.avgCost} onChange={e => setBuyF(p => ({ ...p, avgCost:e.target.value, totalCost:p.shares?String(Math.round(+p.shares*+e.target.value+(+p.fee||0))):p.totalCost }))} />
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
            <CalcInp label={tr("投資總成本（自動算好，一樣可以改）")} value={buyF.totalCost} onChange={v => setBuyF(p => {
              // 股數、均成本、總成本這三個，填任兩個就自動幫你補第三個：
              // 已經有股數 → 反推均成本；沒有股數但有均成本 → 反推股數
              if (p.shares && +p.shares > 0) return { ...p, totalCost:v, avgCost:String(((+v-(+p.fee||0))/+p.shares).toFixed(2)) };
              if (p.avgCost && +p.avgCost > 0) return { ...p, totalCost:v, shares:String(Math.round((+v-(+p.fee||0))/+p.avgCost)) };
              return { ...p, totalCost:v };
            })} />
            <Inp label={tr("手續費")} type="number" placeholder="0" value={buyF.fee} onChange={e => setBuyF(p => ({ ...p, fee:e.target.value, totalCost:(p.shares&&p.avgCost)?String(Math.round(+p.shares*+p.avgCost+(+e.target.value||0))):p.totalCost }))} />
          </div>
          <div style={{ fontSize:10, color:C.muted, marginTop:-4, marginBottom:8 }}>{tr("股數、均成本、投資總成本這三個，填任兩個就會自動幫你算出第三個。")}{buyF.market === "US" ? ` ${tr("美股請填美元。")}` : ""}</div>
          {buyF.market === "US" && <>
            <Inp label={tr("買進匯率（1 美元 = ? 台幣）")} type="number" placeholder={usdNow.toFixed(2)} value={buyF.fxRate || ""} onChange={e => setBuyF(p => ({ ...p, fxRate:e.target.value }))} />
            <div style={{ fontSize:10, color:C.muted, marginTop:-4, marginBottom:8 }}>{tr("沒填就用今天的匯率")} {usdNow.toFixed(2)}{tr("，可以改成銀行或券商實際換匯的匯率。台幣成本＝美元成本 × 這個匯率，之後匯率變動的賺賠會另外算成「匯率損益」。")}{buyTotalCost > 0 ? ` ≈ ${fmt(buyTotalCost * buyFx)}` : ""}</div>
          </>}
          <Sl label={tr("從哪個帳戶扣款（選填）")} value={buyF.fromAcc} onChange={e => setBuyF(p => ({ ...p, fromAcc:e.target.value }))}><option value="">— {tr("不扣款")} —</option>{accs.filter(a => a.type !== "credit").map(a => <option key={a.id} value={a.name}>{AT[a.type] || ""} {a.name} ({fmt(a.bal, a.cur)})</option>)}</Sl>
          {(() => {
            const fromA = accs.find(a => a.name === buyF.fromAcc), cur = buyF.market === "US" ? "USD" : "TWD";
            if (!fromA || (fromA.cur||"TWD") === cur || !(buyTotalCost > 0)) return null;
            return <div style={{ fontSize:11, color:C.textSub, marginTop:-4, marginBottom:8 }}>💱 {fromA.name} {tr("會扣")} <strong>{fmt(amtInAcc(buyTotalCost, cur, buyFx, fromA), fromA.cur||"TWD")}</strong>（{fmt(buyTotalCost, cur)}{cur === "USD" ? ` × ${buyFx}` : ""} {tr("換算")}）</div>;
          })()}
          {goals.some(g => g.recurringMode==="shares" && g.shareTicker===buyF.ticker) && (
            <Sl label={tr("這筆算入哪個目標的定期定額？（選填）")} value={buyF.goalId||""} onChange={e => setBuyF(p => ({ ...p, goalId:e.target.value }))}>
              <option value="">— {tr("不算入任何目標")} —</option>
              {goals.filter(g => g.recurringMode==="shares" && g.shareTicker===buyF.ticker).map(g => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
            </Sl>
          )}
          <Fld label={tr("這筆是什麼心態下買的？（選填，事後回顧用）")}>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {EMOTIONS.map(em => <button key={em.key} onClick={() => setBuyF(p => ({ ...p, emotion:p.emotion===em.key?"":em.key }))} style={{ padding:"6px 10px", borderRadius:10, fontSize:12, fontWeight:700, background:buyF.emotion===em.key?`${em.color}28`:C.card, color:buyF.emotion===em.key?em.color:C.muted, border:`1px solid ${buyF.emotion===em.key?em.color:C.border}`, cursor:"pointer" }}>{em.icon} {em.label}</button>)}
            </div>
          </Fld>

          {isOverConcentrated && <div style={{ padding:12, borderRadius:12, marginBottom:4, background:`${C.warn}15`, border:`1px solid ${C.warn}55` }}>
            <div style={{ fontSize:12, fontWeight:900, color:C.warn }}>⚠️ {tr("這筆會佔總資產約")} {posPct.toFixed(1)}%，{tr("部位偏重，注意分散風險")}</div>
          </div>}

          {isChasingHigh && <div style={{ padding:12, borderRadius:12, marginBottom:4, background:`${C.warn}15`, border:`1px solid ${C.warn}55` }}>
            <div style={{ fontSize:13, fontWeight:900, color:C.warn, marginBottom:6 }}>🔥 追高警示</div>
            <div style={{ fontSize:12, color:C.textSub, marginBottom:8, lineHeight:1.5 }}>
              {buyChgPct !== undefined && buyChgPct > 3 ? `今天已經上漲 ${buyChgPct.toFixed(1)}%，` : ""}
              {existingBuySum?.avgCost > 0 && priceEntered > existingBuySum.avgCost * 1.08 ? `目前買價比你的均成本（${fmtPrice(existingBuySum.avgCost)}）高出不少，` : ""}
              先寫下這筆為什麼還要買，冷靜想清楚再送出。
            </div>
            <textarea value={buyF.buyReason || ""} onChange={e => setBuyF(p => ({ ...p, buyReason:e.target.value }))} placeholder="例如：基本面轉強、長線布局、非短期追價…" rows={2} style={{ ...iSt, resize:"none", fontFamily:"inherit" }} />
            {attemptedSubmit && !(buyF.buyReason || "").trim() && <div style={{ fontSize:11, color:C.expense, marginTop:6, fontWeight:700 }}>請先寫下理由才能送出</div>}
          </div>}

          <div style={{ display:"flex", gap:8, marginTop:8 }}>
            <Btn style={{ flex:1 }} onClick={handleConfirmBuy}>確認買入</Btn>
            <Btn v="secondary" style={{ flex:1 }} onClick={close}>取消</Btn>
          </div>
          {buyF.ticker && <button onClick={handleCooldown} style={{ width:"100%", marginTop:8, padding:10, borderRadius:12, background:"transparent", border:`1px dashed ${C.border}`, color:C.textSub, fontSize:12, fontWeight:700, cursor:"pointer" }}>
            🧊 先別急，加入冷靜清單（{COOLDOWN_MS/3600000} 小時後再決定）
          </button>}
        </Sheet>}

        {modal === "sellStock" && (() => {
          const st = stSum.find(s => s.id === sellF.stockId);
          if (!st) return null;
          const stCur = st.market === "US" ? "USD" : "TWD"; // 美股原幣顯示美元，不要一律當台幣
          return <Sheet title={tr("賣出股票")} onClose={close}>
            <Fld label={tr("選擇持股")}>
              <select value={sellF.stockId} onChange={e => {
                const s = stSum.find(x => x.id === e.target.value);
                if (s) setSellF(p => ({ ...p, stockId:s.id, shares:String(s.totalSh), totalProceeds:s.curPrice>0?String(Math.round(s.curPrice*s.totalSh)):"", pnl:s.curPrice>0?String(Math.round(Math.abs(s.market==="US"?s.upnlTWD:s.upnl))):"", pnlType:(s.market==="US"?s.upnlTWD:s.upnl)>=0?"income":"expense", fxRate:"" }));
              }} style={iSt}>
                {stSum.filter(s => s.totalSh > 0).map(s => (
                  <option key={s.id} value={s.id}>{s.ticker} {s.name} · {s.totalSh}{tr("股")} · {s.acc}</option>
                ))}
              </select>
            </Fld>
            <div style={{ padding:10, borderRadius:10, marginBottom:8, background:C.card, fontSize:12 }}>
              <div style={{ fontWeight:900, fontSize:13, color:C.text, marginBottom:2 }}>{st.ticker} {st.name}</div>
              <div style={{ color:C.textSub }}>{tr("持股")} <strong style={{ color:C.accentL }}>{st.totalSh}{tr("股")}</strong> · {tr("均成本")} {fmtPrice(st.avgCost||0, stCur)}{st.curPrice>0?` · ${tr("現價")} ${fmtPrice(st.curPrice, stCur)}`:""}</div>
            </div>
            <Inp label={tr("賣出股數")} type="number" placeholder={String(st.totalSh)} value={sellF.shares} onChange={e => setSellF(p => {
              const shares = e.target.value;
              if (p.price && +p.price > 0) return { ...p, shares, totalProceeds:String(Math.round(+shares*+p.price)) };
              if (p.totalProceeds && +p.totalProceeds > 0 && +shares > 0) return { ...p, shares, price:String((+p.totalProceeds/+shares).toFixed(2)) };
              return { ...p, shares };
            })} />
            <Inp label={tr("賣出價格（每股）")} type="number" placeholder={st.curPrice?String(st.curPrice):"0"} value={sellF.price} onChange={e => setSellF(p => {
              const price = e.target.value;
              if (p.shares && +p.shares > 0) return { ...p, price, totalProceeds:String(Math.round(+p.shares*+price)) };
              return { ...p, price };
            })} />
            <CalcInp label={tr("賣出總金額")} value={sellF.totalProceeds} onChange={v => setSellF(p => {
              // 股數、單價、總金額這三個，填任兩個就自動幫你補第三個
              if (p.shares && +p.shares > 0) return { ...p, totalProceeds:v, price:String((+v/+p.shares).toFixed(2)) };
              if (p.price && +p.price > 0) return { ...p, totalProceeds:v, shares:String(Math.round(+v/+p.price)) };
              return { ...p, totalProceeds:v };
            })} />
            <Inp label={st.market === "US" ? tr("手續費（選填）") : tr("手續費＋證交稅（選填）")} type="number" placeholder="0" value={sellF.fee||""} onChange={e => setSellF(p => ({ ...p, fee:e.target.value }))} />
            {st.market !== "US" && (() => {
              /* 台股賣出費用試算（券商沒打折的牌告價）：
                 手續費 = 成交金額 × 0.1425%，無條件捨去；最低 20 元，零股（不到 1000 股）大多數券商最低 1 元
                 證交稅 = 成交金額 × 0.3%（ETF 代號 00 開頭是 0.1%），無條件捨去
                 有電子下單折扣的話實際手續費會比較少，以券商成交單為準 */
              const gross = +sellF.totalProceeds || 0, sh = +sellF.shares || 0;
              if (!(gross > 0)) return null;
              const isEtf = /^00/.test(st.ticker || "");
              const commission = Math.max(sh >= 1000 ? 20 : 1, Math.floor(gross * 0.001425));
              const tax = Math.floor(gross * (isEtf ? 0.001 : 0.003));
              const sum = commission + tax;
              return <div style={{ marginTop:-4, marginBottom:10, padding:"8px 10px", borderRadius:10, background:C.card, fontSize:11, color:C.textSub, lineHeight:1.6 }}>
                🧾 {tr("台股試算")}：{tr("手續費")} {fmt(commission)}（0.1425%）＋ {tr("證交稅")} {fmt(tax)}（{isEtf ? "ETF 0.1%" : "0.3%"}）＝ <b style={{ color:C.text }}>{fmt(sum)}</b>
                {String(sum) !== String(sellF.fee || "") && <button onClick={() => setSellF(p => ({ ...p, fee:String(sum) }))} style={{ marginLeft:6, padding:"2px 8px", borderRadius:8, fontSize:11, fontWeight:700, background:`${C.accent}20`, color:C.accentL, border:"none", cursor:"pointer" }}>{tr("填入")}</button>}
                <div style={{ fontSize:10, color:C.muted }}>{tr("券商有手續費折扣的話實際會比較少，以成交單為準")}</div>
              </div>;
            })()}
            {st.market === "US" && <>
              <Inp label={tr("賣出匯率（1 美元 = ? 台幣）")} type="number" placeholder={usdNow.toFixed(2)} value={sellF.fxRate || ""} onChange={e => setSellF(p => ({ ...p, fxRate:e.target.value }))} />
              <div style={{ fontSize:10, color:C.muted, marginTop:-4, marginBottom:8 }}>{tr("沒填就用今天的匯率")} {usdNow.toFixed(2)}</div>
            </>}
            {(() => {
              // 依目前填的數字試算損益；美股拆成「股價」和「匯率」兩塊，損益一律用台幣記（總覽的收支是台幣）
              const sh = +sellF.shares || 0, net = (+sellF.totalProceeds || 0) - (+sellF.fee || 0);
              if (!(sh > 0) || !(+sellF.totalProceeds > 0)) return null;
              const fx = st.market === "US" ? (+sellF.fxRate > 0 ? +sellF.fxRate : usdNow) : 1;
              const total = Math.round(net * fx - (st.avgCostTWD ?? st.avgCost) * sh);
              const pricePart = Math.round((net - st.avgCost * sh) * fx), fxPart = total - pricePart;
              const sign = (v) => `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v))}`;
              return <div style={{ marginBottom:12, padding:10, borderRadius:10, background:C.card, fontSize:12, color:C.textSub }}>
                {tr("試算損益")}：<strong style={{ color:pnlColor(total, C) }}>{sign(total)}</strong>
                {st.market === "US" && <div style={{ fontSize:11, color:C.muted, marginTop:2 }}>{tr("股價")} {sign(pricePart)} · {tr("匯率")} {sign(fxPart)}</div>}
                {String(Math.abs(total)) !== String(sellF.pnl) && <button onClick={() => setSellF(p => ({ ...p, pnl:String(Math.abs(total)), pnlType:total >= 0 ? "income" : "expense" }))} style={{ marginTop:6, padding:"4px 10px", borderRadius:8, fontSize:11, fontWeight:700, background:`${C.accent}20`, color:C.accentL, border:"none", cursor:"pointer" }}>{tr("填入下方損益")}</button>}
              </div>;
            })()}
            {sellF.shares && <div style={{ marginBottom:12, padding:10, borderRadius:10, background:`${C.accent}10`, fontSize:12, color:C.textSub }}>
              {tr("賣出後剩餘")}：<strong style={{ color:C.accentL }}>{Math.max(0, st.totalSh - +sellF.shares)}{tr("股")}</strong>
            </div>}
            <Fld label={tr("損益記錄（手動）")}>
              <div style={{ display:"flex", gap:8, marginBottom:6 }}>
                <button onClick={() => setSellF(p => ({ ...p, pnlType:"income" }))} style={{ flex:1, padding:"8px", borderRadius:10, fontWeight:700, fontSize:13, background:sellF.pnlType==="income"?`${C.income}28`:C.card, color:sellF.pnlType==="income"?C.income:C.muted, border:`1px solid ${sellF.pnlType==="income"?C.income:C.border}`, cursor:"pointer" }}>📈 {tr("獲利")}</button>
                <button onClick={() => setSellF(p => ({ ...p, pnlType:"expense" }))} style={{ flex:1, padding:"8px", borderRadius:10, fontWeight:700, fontSize:13, background:sellF.pnlType==="expense"?`${C.expense}28`:C.card, color:sellF.pnlType==="expense"?C.expense:C.muted, border:`1px solid ${sellF.pnlType==="expense"?C.expense:C.border}`, cursor:"pointer" }}>📉 {tr("虧損")}</button>
              </div>
              <CalcInp label={st.market === "US" ? tr("損益金額（台幣，含匯率影響）") : tr("損益金額")} value={sellF.pnl} onChange={v => setSellF(p => ({ ...p, pnl:v }))} />
              <div style={{ fontSize:11, color:C.muted, marginTop:4 }}>{tr("填入後會自動在總覽產生收支記錄")}</div>
            </Fld>
            <Sl label={tr("款項回流帳戶")} value={sellF.returnAcc} onChange={e => setSellF(p => ({ ...p, returnAcc:e.target.value }))}><option value="">— {tr("選擇")} —</option>{accs.filter(a => a.type !== "credit").map(a => <option key={a.id} value={a.name}>{AT[a.type] || ""} {a.name}</option>)}</Sl>
            {(() => {
              const retA = accs.find(a => a.name === sellF.returnAcc), net = (+sellF.totalProceeds || 0) - (+sellF.fee || 0);
              if (!retA || (retA.cur||"TWD") === stCur || !(net > 0)) return null;
              const fx = st.market === "US" ? (+sellF.fxRate > 0 ? +sellF.fxRate : usdNow) : 1;
              return <div style={{ fontSize:11, color:C.textSub, marginTop:-4, marginBottom:8 }}>💱 {retA.name} {tr("會入帳")} <strong>{fmt(amtInAcc(net, stCur, fx, retA), retA.cur||"TWD")}</strong>（{fmt(net, stCur)}{stCur === "USD" ? ` × ${fx}` : ""} {tr("換算")}）</div>;
            })()}
            <Fld label={tr("這筆是什麼心態下賣的？（選填，事後回顧用）")}>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                {EMOTIONS.map(em => <button key={em.key} onClick={() => setSellF(p => ({ ...p, emotion:p.emotion===em.key?"":em.key }))} style={{ padding:"6px 10px", borderRadius:10, fontSize:12, fontWeight:700, background:sellF.emotion===em.key?`${em.color}28`:C.card, color:sellF.emotion===em.key?em.color:C.muted, border:`1px solid ${sellF.emotion===em.key?em.color:C.border}`, cursor:"pointer" }}>{em.icon} {em.label}</button>)}
              </div>
            </Fld>
            <div style={{ display:"flex", gap:8, marginTop:8 }}>
              <Btn style={{ flex:1 }} onClick={doSell}>{tr("確認賣出")}</Btn>
              <Btn v="secondary" style={{ flex:1 }} onClick={close}>{tr("取消")}</Btn>
            </div>
          </Sheet>;
        })()}

        {modal === "initStock" && <Sheet title="📋 登錄現有持股" onClose={close}>
          <div style={{ padding:"10px 14px", borderRadius:12, background:`${C.teal}15`, border:`1px solid ${C.teal}44`, fontSize:12, color:C.teal, marginBottom:16 }}>
            💡 用於登錄你<strong>已經持有</strong>的股票，不會產生買入記錄，也不會扣款。<br/>之後的買賣再用「＋買入」和「賣出」記錄。
          </div>
          <Sl label="證券帳戶" value={buyF.acc} onChange={e => setBuyF(p => ({ ...p, acc:e.target.value }))}>
            <option value="">— 選擇 —</option>
            {accs.filter(a => a.type === "investment").map(a => <option key={a.id} value={a.name}>{a.name}</option>)}
          </Sl>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
            <Inp label="股票代號" placeholder="0050 / AAPL" value={buyF.ticker} onChange={e => setBuyF(p => ({ ...p, ticker:e.target.value.toUpperCase() }))} />
            <Inp label="股票名稱" placeholder="元大台灣50" value={buyF.name} onChange={e => setBuyF(p => ({ ...p, name:e.target.value }))} />
          </div>
          <Sl label="市場" value={buyF.market} onChange={e => setBuyF(p => ({ ...p, market:e.target.value }))}>
            <option value="TW">台股 TW</option>
            <option value="US">美股 US</option>
          </Sl>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
            <Inp label="目前持股數" type="number" placeholder="1000" value={buyF.shares} onChange={e => setBuyF(p => {
              const shares = e.target.value;
              if (p.avgCost && +p.avgCost > 0) return { ...p, shares, totalCost:String(Math.round(+shares*+p.avgCost)) };
              return { ...p, shares };
            })} />
            <Inp label="平均成本（每股）" type="number" placeholder="63" value={buyF.avgCost} onChange={e => setBuyF(p => {
              const avgCost = e.target.value;
              if (p.shares && +p.shares > 0) return { ...p, avgCost, totalCost:String(Math.round(+p.shares*+avgCost)) };
              return { ...p, avgCost };
            })} />
          </div>
          <CalcInp label="投資總成本（選填）" value={buyF.totalCost} onChange={v => setBuyF(p => {
            // 股數、均成本、總成本這三個，填任兩個就自動幫你補第三個
            if (p.shares && +p.shares > 0) return { ...p, totalCost:v, avgCost:String((+v/+p.shares).toFixed(2)) };
            if (p.avgCost && +p.avgCost > 0) return { ...p, totalCost:v, shares:String(Math.round(+v/+p.avgCost)) };
            return { ...p, totalCost:v };
          })} />
          {buyF.market === "US" && <>
            <Inp label="當初買進的平均匯率（選填，1 美元 = ? 台幣）" type="number" placeholder={usdNow.toFixed(2)} value={buyF.fxRate || ""} onChange={e => setBuyF(p => ({ ...p, fxRate:e.target.value }))} />
            <div style={{ fontSize:10, color:C.muted, marginTop:-4, marginBottom:8 }}>美股成本請填美元。填了匯率才算得出台幣成本和匯率損益；沒填就用今天的匯率 {usdNow.toFixed(2)}。</div>
          </>}
          <div style={{ display:"flex", gap:8, marginTop:8 }}>
            <Btn style={{ flex:1 }} onClick={() => {
              if (!buyF.ticker || !buyF.shares) return;
              const manualFxRate = buyF.market === "US" && +buyF.fxRate > 0 ? +buyF.fxRate : null;
              upd("stocks", p => {
                const ex = p.find(s => s.ticker === buyF.ticker && s.acc === buyF.acc);
                if (ex) {
                  return p.map(s => s.id === ex.id ? {
                    ...s,
                    name: buyF.name || s.name,
                    manualShares: +buyF.shares,
                    manualAvgCost: buyF.avgCost ? +buyF.avgCost : s.manualAvgCost,
                    manualTotalCost: buyF.totalCost ? +buyF.totalCost : s.manualTotalCost,
                    manualFxRate: manualFxRate ?? s.manualFxRate ?? null,
                  } : s);
                }
                return [...p, {
                  id: "s"+Date.now(), acc:buyF.acc,
                  ticker:buyF.ticker, name:buyF.name||buyF.ticker,
                  market:buyF.market, curPrice:0,
                  manualShares: +buyF.shares,
                  manualAvgCost: buyF.avgCost ? +buyF.avgCost : null,
                  manualTotalCost: buyF.totalCost ? +buyF.totalCost : null,
                  manualFxRate,
                  trades: [],
                }];
              });
              if (buyF.acc && buyF.totalCost) {
                upd("accs", p => p.map(a => a.name === buyF.acc ? { ...a, bal: a.bal + +buyF.totalCost } : a));
              }
              setBuyF(BF0); close();
            }}>登錄持股</Btn>
            <Btn v="secondary" style={{ flex:1 }} onClick={close}>取消</Btn>
          </div>
        </Sheet>}

        {modal === "stockDetail" && selStock && (() => {
          const st = stSum.find(s => s.id === selStock.id) || selStock;
          const hasPrice = st.curPrice > 0;
          const pnl = hasPrice ? st.upnl : 0;
          const pnlPct = st.totalCost > 0 && hasPrice ? (pnl / st.totalCost * 100) : 0;
          const stCur = st.market === "US" ? "USD" : "TWD"; // 美股原幣顯示美元，不要一律當台幣
          const extra = st._extra || {};
          const inst = extra.institutional || {};
          const hasInst = inst.foreign !== undefined || inst.trust !== undefined;
          return <Sheet title={`${st.ticker} ${st.name}`} onClose={close}>
            <Card style={{ padding:16, marginBottom:12, background:`linear-gradient(135deg,${C.surface},${C.bg})` }} onClick={() => hideAmounts && doPeek()}>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:hasPrice?10:0, cursor:hideAmounts?"pointer":"default" }}>
                <div><div style={{ fontSize:10, color:C.textSub, marginBottom:3 }}>{tr("市值")}</div>
                  <div style={{ fontWeight:900, fontSize:15, color:C.accentL, ...maskStyle }}>{hasPrice ? fmt(st.mv, stCur) : <span style={{ color:C.muted, fontSize:12 }}>{tr("載入中…")}</span>}</div></div>
                <div><div style={{ fontSize:10, color:C.textSub, marginBottom:3 }}>{tr("投入成本")}</div>
                  <div style={{ fontWeight:700, fontSize:15, color:C.text, ...maskStyle }}>{fmt(st.totalCost, stCur)}</div></div>
                <div><div style={{ fontSize:10, color:C.textSub, marginBottom:3 }}>{tr("持股")}</div>
                  <div style={{ fontWeight:700, fontSize:15, color:C.text }}>{st.totalSh} {tr("股")}</div></div>
              </div>
              {hasPrice && <div style={{ display:"flex", justifyContent:"space-between", padding:"8px 0", borderTop:`1px solid ${C.border}`, cursor:hideAmounts?"pointer":"default" }}>
                <div>
                  <div style={{ fontSize:10, color:C.textSub, marginBottom:2 }}>{tr("現價")}</div>
                  <div style={{ fontWeight:900, fontSize:14, color:C.text }}>{fmtPrice(st.curPrice, stCur)}/{tr("股")}</div>
                  <div style={{ fontSize:10, color:C.muted }}>{tr("均")} {fmtPrice(st.avgCost||0, stCur)}/{tr("股")}</div>
                </div>
                <div style={{ textAlign:"right" }}>
                  <div style={{ fontSize:10, color:C.textSub, marginBottom:2 }}>{tr("未實現損益")}</div>
                  <div style={{ fontWeight:900, fontSize:16, color:pnlColor(pnl, C), ...maskStyle }}>{pnl >= 0 ? "▲ +" : "▼ "}{fmt(Math.abs(pnl), stCur)}</div>
                  <div style={{ fontSize:11, fontWeight:700, color:pnlColor(pnl, C), ...maskStyle }}>{pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%</div>
                </div>
              </div>}
              {st.market === "US" && hasPrice && st.totalSh > 0 && (() => {
                // 台幣口徑：成本用買進當時的匯率，市值用今天的匯率；台幣損益＝股價損益＋匯率損益
                const pricePart = st.upnlTWD - st.fxPnl;
                const sign = (v) => `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v))}`;
                const avgFx = st.totalCost > 0 ? st.totalCostTWD / st.totalCost : usdNow;
                return <div style={{ padding:"8px 0 0", borderTop:`1px solid ${C.border}`, fontSize:11, color:C.textSub, ...maskStyle }}>
                  <div style={{ display:"flex", justifyContent:"space-between" }}><span>{tr("台幣成本")}（{tr("平均匯率")} {avgFx.toFixed(2)}）</span><span>{fmt(st.totalCostTWD)}</span></div>
                  <div style={{ display:"flex", justifyContent:"space-between" }}><span>{tr("台幣市值")}（{tr("今日匯率")} {usdNow.toFixed(2)}）</span><span>{fmt(st.mvTWD)}</span></div>
                  <div style={{ display:"flex", justifyContent:"space-between", fontWeight:800, color:pnlColor(st.upnlTWD, C) }}><span>{tr("台幣損益")}</span><span>{sign(st.upnlTWD)}</span></div>
                  <div style={{ display:"flex", justifyContent:"space-between", color:C.muted }}><span>· {tr("股價")} {sign(pricePart)}</span><span>· {tr("匯率")} {sign(st.fxPnl)}</span></div>
                </div>;
              })()}
              {st.lastUpdated && <div style={{ fontSize:10, color:C.muted, marginTop:4 }}>{tr("更新")}：{st.lastUpdated}</div>}
              <a href={`https://news.google.com/search?q=${encodeURIComponent(st.ticker + " " + (st.name||""))}`} target="_blank" rel="noopener noreferrer" style={{ display:"inline-flex", alignItems:"center", gap:4, marginTop:8, padding:"6px 10px", borderRadius:8, background:`${C.accent}18`, border:`1px solid ${C.accent}44`, color:C.accentL, fontWeight:700, fontSize:11, textDecoration:"none" }}>📰 {tr("查這支股票的新聞")} →</a>
            </Card>

            {hasPrice && (extra.high || extra.low || extra.vol) && <Card style={{ padding:14, marginBottom:12 }}>
              <div style={{ fontSize:11, fontWeight:900, color:C.muted, marginBottom:8, letterSpacing:"0.08em" }}>{tr("今日行情")}</div>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:8 }}>
                {[{l:tr("最高"), v:extra.high, c:C.income}, {l:tr("最低"), v:extra.low, c:C.expense},
                  {l:tr("成交量"), v:extra.vol ? (extra.vol>1000?`${(extra.vol/1000).toFixed(0)}K`:extra.vol) : null, c:C.text},
                  {l:tr("漲跌幅"), v:extra.chgPct!==undefined?`${extra.chgPct>=0?"+":""}${extra.chgPct}%`:null, c:pnlColor(extra.chgPct||0,C)}
                ].map(({l,v,c}) => v ? <div key={l}><div style={{ fontSize:10, color:C.textSub }}>{l}</div><div style={{ fontWeight:700, fontSize:13, color:c }}>{typeof v==="number"?fmt(v):v}</div></div> : null)}
              </div>
            </Card>}

            <Card style={{ padding:14, marginBottom:12 }}>
              <div style={{ fontSize:11, fontWeight:900, color:C.muted, marginBottom:8, letterSpacing:"0.08em" }}>{tr("股價走勢")}</div>
              <StockPriceChart ticker={st.ticker} market={st.market} theme={theme} />
            </Card>

            <div style={{ fontSize:11, fontWeight:900, textTransform:"uppercase", letterSpacing:"0.08em", color:C.muted, marginBottom:8 }}>{tr("持股資料")}</div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
              <Inp label={tr("股數（自動）")} type="number" value={String(st.totalSh)}
                onChange={e => upd("stocks", p => p.map(s => s.id===st.id ? {...s, manualShares:+e.target.value} : s))} style={{...iSt, color:C.accentL}} />
              <Inp label={tr("均成本（自動）")} type="number"
                value={String(st.totalSh>0&&st.totalCost>0?(st.totalCost/st.totalSh).toFixed(2):(st.manualAvgCost||0))}
                onChange={e => { const avg=+e.target.value; upd("stocks",p=>p.map(s=>s.id===st.id?{...s,manualAvgCost:avg,manualTotalCost:s.totalSh>0?Math.round(avg*s.totalSh):s.manualTotalCost}:s)); }} />
            </div>
            <Inp label={tr("投資總成本（自動）")} type="number" value={String(Math.round(st.totalCost||0))}
              onChange={e => { const cost=+e.target.value; upd("stocks",p=>p.map(s=>s.id===st.id?{...s,manualTotalCost:cost,manualAvgCost:s.totalSh>0?+(cost/s.totalSh).toFixed(2):s.manualAvgCost}:s)); }} />

            <div style={{ padding:12, borderRadius:12, background:`${C.danger}10`, border:`1px solid ${C.danger}33`, margin:"10px 0" }}>
              <div style={{ fontSize:11, fontWeight:900, color:C.danger, marginBottom:8 }}>🔴 {tr("停損提醒")}</div>
              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                <span style={{ fontSize:13, color:C.textSub, flexShrink:0 }}>{tr("虧損超過")}</span>
                <input type="number" min="1" max="100" placeholder="15"
                  value={st.stopLossPct || ""}
                  onChange={e => upd("stocks", p => p.map(s => s.id===st.id ? {...s, stopLossPct:+e.target.value||null} : s))}
                  style={{...iSt, width:70, flex:"none"}} />
                <span style={{ fontSize:13, color:C.textSub, flexShrink:0 }}>% {tr("時顯示警示")}</span>
                {st.stopLossPct && <button onClick={() => upd("stocks", p => p.map(s => s.id===st.id ? {...s, stopLossPct:null} : s))} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", fontSize:12 }}>✕</button>}
              </div>
              {st.stopLossPct && <div style={{ fontSize:11, color:C.muted, marginTop:6 }}>
                {tr("停損線")}：{tr("均成本")} {fmtPrice(st.avgCost||0, stCur)} × (1−{st.stopLossPct}%) ≈ {fmtPrice((st.avgCost||0)*(1-st.stopLossPct/100), stCur)} /{tr("股")}
                {hasPrice && pnlPct <= -Math.abs(st.stopLossPct) && <span style={{ color:C.danger, fontWeight:900 }}> ⚠️ {tr("已達停損！")}</span>}
              </div>}
            </div>

            <Fld label={tr("產業別（選填，不填會自動判斷）")}>
              <input value={st.sector || ""} onChange={e => updateStockMeta(st.id, { sector:e.target.value })} placeholder={st.autoSector ? `${tr("自動判斷")}：${tr(st.autoSector)}` : tr("例如：半導體、金融、ETF…")} style={iSt} />
            </Fld>

            {totAssets > 0 && (() => {
              const posPct = ((hasPrice ? st.mv : st.totalCost) / totAssets * 100);
              return (
                <div style={{ padding:10, borderRadius:10, background:posPct > 20 ? `${C.warn}15` : `${C.card}`, border:`1px solid ${posPct > 20 ? C.warn+"55" : C.border}`, marginBottom:4 }}>
                  <div style={{ fontSize:11, color:C.textSub }}>{tr("這檔佔總資產比重")}</div>
                  <div style={{ fontSize:14, fontWeight:900, color:posPct > 20 ? C.warn : C.text }}>{posPct.toFixed(1)}%{posPct > 20 ? `　⚠️ ${tr("部位偏重，注意集中風險")}` : ""}</div>
                </div>
              );
            })()}
            
            {(st.trades||[]).length > 0 && (() => {
              const sortedTrades = [...st.trades].sort((a,b) => b.date.localeCompare(a.date));
              const tMonths = [...new Set(sortedTrades.map(t => t.date.slice(0,7)))].sort().reverse();
              const curYm = tradeMonth || tMonths[0];
              const monthTrades = sortedTrades.filter(t => t.date.slice(0,7) === curYm);
              const curIdx = tMonths.indexOf(curYm);
              return <div style={{ margin:"14px 0" }}>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:4 }}>
                  <div style={{ fontSize:11, fontWeight:900, textTransform:"uppercase", letterSpacing:"0.08em", color:C.muted }}>{tr("交易紀錄（共")} {st.trades.length} {tr("筆）")}</div>
                  <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                    <button onClick={() => setTradeMonth(tMonths[curIdx+1])} disabled={curIdx>=tMonths.length-1} style={{ background:"none", border:"none", cursor:curIdx>=tMonths.length-1?"default":"pointer", color:C.textSub, fontSize:16, opacity:curIdx>=tMonths.length-1?0.3:1 }}>‹</button>
                    <span style={{ fontSize:12, fontWeight:700, color:C.text, minWidth:50, textAlign:"center" }}>{curYm.slice(0,4)}/{curYm.slice(5,7)}</span>
                    <button onClick={() => setTradeMonth(tMonths[curIdx-1])} disabled={curIdx<=0} style={{ background:"none", border:"none", cursor:curIdx<=0?"default":"pointer", color:C.textSub, fontSize:16, opacity:curIdx<=0?0.3:1 }}>›</button>
                  </div>
                </div>
                <div style={{ fontSize:10, color:C.muted, marginBottom:8 }}>{tr("點一筆可以編輯股數/單價；編輯或刪除都不會自動調整帳戶餘額，需要的話請自行到錢包調整")}</div>
                <div style={{ display:"flex", flexDirection:"column", gap:1 }}>
                  {monthTrades.map((t, i) => (
                  <div key={t.id||i}>
                  {editingTrade === t.id ? (
                    <div style={{ padding:"10px 4px", borderTop:i>0?`1px solid ${C.border}`:undefined, background:`${C.accent}08` }}>
                      <div style={{ display:"flex", gap:8, marginBottom:6 }}>
                        <div style={{ flex:1 }}>
                          <div style={{ fontSize:10, color:C.textSub, marginBottom:2 }}>{tr("股數")}</div>
                          <input type="number" value={tradeDraft.shares} onChange={e => setTradeDraft(d => {
                            const shares = e.target.value;
                            if (d.price && +d.price > 0) return { ...d, shares, totalCost:String(Math.round(+shares*+d.price+(t.fee||0))) };
                            return { ...d, shares };
                          })} style={{ ...iSt, padding:"6px 8px" }} />
                        </div>
                        <div style={{ flex:1 }}>
                          <div style={{ fontSize:10, color:C.textSub, marginBottom:2 }}>{tr("單價")}</div>
                          <input type="number" value={tradeDraft.price} onChange={e => setTradeDraft(d => {
                            const price = e.target.value;
                            if (d.shares && +d.shares > 0) return { ...d, price, totalCost:String(Math.round(+d.shares*+price+(t.fee||0))) };
                            return { ...d, price };
                          })} style={{ ...iSt, padding:"6px 8px" }} />
                        </div>
                      </div>
                      {t.type === "buy" && <div style={{ marginBottom:6 }}>
                        <div style={{ fontSize:10, color:C.textSub, marginBottom:2 }}>{tr("總成本")}</div>
                        <input type="number" value={tradeDraft.totalCost} onChange={e => setTradeDraft(d => {
                          // 只改總成本的話，股數/單價保持原樣不動——這個是刻意讓你可以單獨修正總成本用的，不會連動改掉其他欄位
                          const totalCost = e.target.value;
                          if (d.shares && +d.shares > 0) return { ...d, totalCost, price:String((((+totalCost)-(t.fee||0))/+d.shares).toFixed(2)) };
                          return { ...d, totalCost };
                        })} style={{ ...iSt, padding:"6px 8px" }} />
                        <div style={{ fontSize:9, color:C.muted, marginTop:2 }}>{tr("直接改這裡只會更新總成本，股數/單價不會跟著變")}</div>
                      </div>}
                      {stCur === "USD" && <div style={{ marginBottom:6 }}>
                        <div style={{ fontSize:10, color:C.textSub, marginBottom:2 }}>{tr("匯率（1 美元 = ? 台幣）")}</div>
                        <input type="number" value={tradeDraft.fxRate} placeholder={usdNow.toFixed(2)} onChange={e => setTradeDraft(d => ({ ...d, fxRate:e.target.value }))} style={{ ...iSt, padding:"6px 8px" }} />
                        <div style={{ fontSize:9, color:C.muted, marginTop:2 }}>{tr("舊紀錄沒有匯率的可以在這裡補，才算得出這筆的匯率損益（不會改動帳戶餘額）")}</div>
                      </div>}
                      <div style={{ display:"flex", gap:6 }}>
                        <button onClick={() => {
                          const newShares = +tradeDraft.shares||0, newPrice = +tradeDraft.price||0, newTotalCost = +tradeDraft.totalCost||0;
                          const newFx = stCur === "USD" && +tradeDraft.fxRate > 0 ? +tradeDraft.fxRate : (t.fxRate ?? null);
                          if (newShares === t.shares && newPrice === t.price && (t.type!=="buy" || newTotalCost === (t.totalCost||0)) && newFx === (t.fxRate ?? null)) { setEditingTrade(null); return; }
                          confirm(`${tr("確定修改這筆")}${t.type==="buy"?tr("買進"):tr("賣出")}${tr("紀錄？會影響這檔股票的總股數/成本/總資產顯示")}`, () => {
                            upd("stocks", p => p.map(s => s.id===st.id ? { ...s, trades:s.trades.map(x => x.id===t.id ? { ...x, shares:newShares, price:newPrice, totalCost: x.type==="buy" ? newTotalCost : x.totalCost, ...(newFx != null ? { fxRate:newFx } : {}) } : x) } : s));
                            setEditingTrade(null);
                          }, "確認編輯");
                        }} style={{ flex:1, padding:8, borderRadius:8, background:C.accent, color:"#fff", border:"none", fontWeight:700, fontSize:12, cursor:"pointer" }}>{tr("完成")}</button>
                        <button onClick={() => setEditingTrade(null)} style={{ padding:"8px 16px", borderRadius:8, background:C.card, color:C.text, border:`1px solid ${C.border}`, fontWeight:700, fontSize:12, cursor:"pointer" }}>{tr("取消")}</button>
                      </div>
                    </div>
                  ) : (
                    <SwipeRow onDelete={() => confirm(t.linkedTxnId ? `${tr("刪除這筆")}${t.type==="buy"?tr("買進"):tr("賣出")}${tr("紀錄？帳戶餘額會一併退回")}` : `${tr("刪除這筆")}${t.type==="buy"?tr("買進"):tr("賣出")}${tr("紀錄？（這筆是舊資料，沒有連動帳戶，不會自動退回帳戶餘額）")}`, () => deleteTrade(st.id, t.id))} onClick={() => { setEditingTrade(t.id); setTradeDraft({ shares:String(t.shares), price:String(t.price), totalCost:String(t.totalCost || Math.round(t.shares*t.price+(t.fee||0))), fxRate:t.fxRate ? String(t.fxRate) : "" }); }}>
                      <div style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 4px", borderTop:i>0?`1px solid ${C.border}`:undefined }}>
                        <div style={{ width:32, height:32, borderRadius:9, background:t.type==="buy"?`${C.income}15`:`${C.expense}15`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:14, fontWeight:900, color:t.type==="buy"?C.income:C.expense, flexShrink:0 }}>{t.type==="buy"?tr("買"):tr("賣")}</div>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontSize:12, color:C.text, fontWeight:700 }}>{t.shares} {tr("股")} ＠ {fmtPrice(t.price, stCur)}</div>
                          <div style={{ fontSize:11, color:C.muted }}>{t.date}{stCur === "USD" && t.fxRate ? ` · ${tr("匯率")} ${t.fxRate}` : ""}{t.emotion ? `・${EMOTIONS.find(e=>e.key===t.emotion)?.icon||""}${EMOTIONS.find(e=>e.key===t.emotion)?.label||""}` : ""}</div>
                        </div>
                        <div style={{ textAlign:"right", flexShrink:0 }}>
                          <div style={{ fontWeight:900, fontSize:13, color:C.text }}>{fmt(Math.round(t.type==="buy" ? (t.totalCost||(t.shares*t.price+(t.fee||0))) : (t.shares*t.price-(t.fee||0))), stCur)}</div>
                          {t.type==="sell" && t.pnl != null && <div style={{ fontSize:11, color:pnlColor(t.pnl,C) }}>{t.pnl>=0?"+":"−"}{fmt(Math.abs(Math.round(t.pnl)), t.pnlCur || stCur)}</div>}
                        </div>
                        <span style={{ color:C.muted, fontSize:12 }}>✏️</span>
                      </div>
                    </SwipeRow>
                  )}
                  </div>
                ))}
                </div>
              </div>;
            })()}

            <div style={{ display:"flex", gap:8, marginTop:12 }}>
              <Btn v="warn" style={{ flex:1 }} onClick={() => {
                const proceeds=hasPrice?String(Math.round(st.curPrice*st.totalSh)):"";
                const pnlTWD=st.market==="US"?(hasPrice?st.upnlTWD:0):pnl; // 美股損益用台幣記（含匯率影響）
                const autoPnl=hasPrice?String(Math.round(Math.abs(pnlTWD))):"";
                setSellF({stockId:st.id,shares:String(st.totalSh),totalProceeds:proceeds,fee:"",pnl:autoPnl,pnlType:pnlTWD>=0?"income":"expense",returnAcc:"",fxRate:""});
                setModal("sellStock");
              }}>{tr("賣出")} {st.ticker}</Btn>
            </div>
            <Btn v="danger" style={{ width:"100%", marginTop:8 }} onClick={() => confirm(`${tr("確定刪除")} ${st.ticker}？（${tr("不會自動退回帳戶餘額，需要的話請自行到錢包調整")}）`,()=>{upd("stocks",p=>p.filter(s=>s.id!==st.id));close();})}>🗑 {tr("刪除此持股")}</Btn>
          </Sheet>;
        })()}
    </>
  );
}
