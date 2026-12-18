'use client';
import React, { useRef, useState } from 'react';
import { defaults, replay, sizePlan, type Bar, type Plan } from '../lib/tradePlan';

const lines = {entry: 'cyan', stop: 'red', target: 'green'} as const;
type Level = keyof typeof lines;
const fmt = (n: number) => Number(n.toPrecision(7)).toString();
const date = (n: number) => new Date(n).toISOString().slice(0,16).replace('T',' ');
function prices(entry: number, side: 1 | -1) {
  return {entry, side, stop: +fmt(entry * (1 - side * .02)), target: +fmt(entry * (1 + side * .04))};
}

export function TradeManager({initialSymbol}: {initialSymbol: string}) {
  const [p, set] = useState(defaults);
  const [symbol, setSymbol] = useState(initialSymbol);
  const [tf, setTf] = useState('1h');
  const [source, setSource] = useState('Manual example · quote currency');
  const [bars, setBars] = useState<Bar[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [count, setCount] = useState(0);
  const drag = useRef<{key: Level; top: number; span: number} | null>(null);
  const horizon = Math.floor(bars.length / 3);
  const start = bars.length - horizon;
  const visible = bars.slice(0, start + count);
  const s = sizePlan(p);
  const result = replay(p, bars.slice(start, start + count));
  const levels = [p.entry,p.stop,p.target].filter(Number.isFinite);
  const low = Math.min(...levels, ...visible.map(b => b.low));
  const high = Math.max(...levels, ...visible.map(b => b.high));
  const range = (high - low) || 1;
  const top = drag.current?.top ?? high + range * .12;
  const span = drag.current?.span ?? range * 1.24;
  const y = (price: number) => (top - price) / span * 340;
  const dx = 690 / Math.max(1, bars.length);
  async function load() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/candles?' + new URLSearchParams({symbol, timeframe: tf, limit:'120', benchmark:'false'}));
      const data = await res.json();
      const rows: Bar[] = data.candles;
      if (!res.ok || !rows?.length || rows.length < 6) throw Error(data.error || 'No market history. Previous plan unchanged.');
      setSource([data.symbol, data.timeframe, data.mode, data.venue].join(' · '));
      setBars(rows);
      setCount(0);
      set(old => ({...old, ...prices(rows[rows.length - Math.floor(rows.length/3) - 1].close, old.side)}));
    } catch (e) { setError(e instanceof Error ? e.message : 'Load failed'); }
    finally { setBusy(false); }
  }
  function field(key: Exclude<keyof Plan, 'mode'|'side'|'staged'>, label: string) {
    return <label className="field">{label}
      <input type="number" step="any" min="0" value={Number.isFinite(p[key]) ? p[key] : ''}
        onChange={e => set({...p, [key]: e.target.valueAsNumber})}/>
    </label>;
  }
  return <section className="panel planner">
    <div className="panel-head"><div><div className="panel-title">F9 / Preview only · No orders</div>
      <h2 className="panel-h2">Trade Manager</h2></div>
      <div className="form-row">
        <input aria-label="Market" value={symbol} onChange={e => setSymbol(e.target.value.toUpperCase())}/>
        <select aria-label="Timeframe" value={tf} onChange={e => setTf(e.target.value)}>
          {['1m','5m','15m','30m','1h','4h','1d'].map(x => <option key={x}>{x}</option>)}
        </select>
        <button className="btn btn-primary" disabled={busy} onClick={load}>{busy ? 'Loading…' : 'Load & reset levels'}</button>
      </div>
    </div>
    {error && <div role="alert" className="banner-warn">{error}</div>}
    <div className="plan-body">
      <div>
        <strong>{source}</strong>
        <p>Drag the three lines or edit the prices. Linear, unlevered exposure. Verify quantity limits for each market.</p>
        <svg viewBox="0 0 840 340" width="100%" aria-label="Trade levels" style={{background:'var(--bg)'}}
          onPointerMove={e => {
            const d = drag.current;
            if (!d) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const price = d.top - d.span * (e.clientY - rect.top) / rect.height;
            if (price > 0) set(old => ({...old, [d.key]: +fmt(price)}));
          }}
          onLostPointerCapture={() => {drag.current = null; set(old => ({...old}));}}>
          {[1,2,3,4,5].map(i => <path key={i} d={'M0 '+i*56+'h840'} stroke="var(--line)"/>)}
          {levels.length === 3 && Number.isFinite(y(p.entry)) && <>
            {visible.map((b,i) => <g key={i} transform={'translate('+(i+.5)*dx+',0)'}
              stroke={b.close >= b.open ? 'var(--green)' : 'var(--red)'}>
              <line y1={y(b.low)} y2={y(b.high)}/>
              <line y1={y(b.open)} y2={y(b.close)} strokeWidth={dx*.68}/>
            </g>)}
            {horizon > 0 && <line x1={start*dx} x2={start*dx} y2="340" stroke="var(--muted)" strokeDasharray="3 5"/>}
            {result?.state === 'Open' && <line x1={start*dx} x2="690" y1={y(result.stop)} y2={y(result.stop)} stroke="var(--amber)" strokeDasharray="5 3"/>}
            {p.staged && s.targets?.slice(0,2).map((price,i) => <g key={i} transform={'translate(0,'+y(price)+')'}>
              <path d="M0 0H690" stroke="var(--green)" strokeDasharray="4 5"/>
              <text x="8" y="-3" fill="var(--green)" fontSize="12">TP{i+1} {fmt(price)}</text>
            </g>)}
            {(Object.keys(lines) as Level[]).map(key => <g key={key} transform={'translate(0,'+y(p[key])+')'}
              style={{cursor:'ns-resize',touchAction:'none',userSelect:'none',color:'var(--'+lines[key]+')'}}
              onPointerDown={e => {
                if (drag.current) return;
                drag.current = {key, top, span};
                e.currentTarget.setPointerCapture(e.pointerId);
              }}>
              <rect width="840" y="-10" height="20" fill="transparent"/>
              <path d="M0 0H690" stroke="currentColor" strokeWidth="1.5"/>
              <text x="698" y="5" fill="currentColor" fontSize="13">{key.toUpperCase()} {fmt(p[key])}</text>
            </g>)}
          </>}
        </svg>
        <div aria-live="polite">
          {s.error ? <div className="banner-warn">{s.error}</div> :
            <div className="plan-stats">{Object.entries({'Quantity':s.qty,'Budget':s.budget,'Stop loss':s.loss,
              [p.staged?'Full size at TP3':'Net reward']:s.gain,[p.staged?'TP3 R/R':'Net R/R']:s.rr,'Break-even':s.breakEven}).map(([k,v]) =>
              <div key={k}>{k}<strong>{fmt(v!)}</strong></div>)}</div>}
        </div>
        {p.staged && s.targets && <p>TP1 / TP2 / TP3 · {s.targets.map(fmt).join(' / ')} · {fmt(s.part)} each · Runner {fmt(s.qty-3*s.part)}. TP3 metrics assume a single full exit for comparison.</p>}
        {horizon > 0 && <>
          <p>Replay · {date(visible[visible.length-1].timestamp)} UTC · {count} / {horizon}</p>
          <div className="form-row">
            <button className="btn" onClick={()=>setCount(0)}>Reset</button>
            <input aria-label="Replay bars" type="range" min="0" max={horizon} value={count} onChange={e=>setCount(+e.target.value)}/>
            <button className="btn" disabled={count===horizon} onClick={()=>setCount(count+1)}>Next bar</button>
          </div>
          {result && <strong>{result.state} · Stop {fmt(result.stop)}
            {p.staged && ' · Targets '+result.filled+'/3 · Remaining '+fmt(result.remaining)}
            {result.realized !== undefined && ' · Realized '+fmt(result.realized)}
            {result.pnl !== undefined && ' · Fill '+fmt(result.price)+' · Net '+fmt(result.pnl)+' · '+date(result.timestamp)+' UTC'}</strong>}
          <p>Entry on touch. Stop first when ambiguous. New stops apply next bar. Editing inputs recalculates the entire replay.</p>
        </>}
        <p>Amounts in quote currency. Fees included. Gaps and slippage can exceed planned loss.</p>
      </div>
      <div className="plan-fields">
        <label className="field">Direction
          <select value={p.side} onChange={e=>set({...p,...prices(p.entry, Number(e.target.value) as 1|-1)})}>
            <option value="1">Long</option><option value="-1">Short</option>
          </select>
        </label>
        {field('entry','Entry')}{field('stop','Stop')}{field('target','Target')}
        {field('equity','Equity')}{field('feeBps','Fee / side (bps)')}
        <label className="field">Sizing
          <select value={p.mode} onChange={e=>set({...p,mode:e.target.value as Plan['mode'],risk:1})}>
            <option value="percent">Risk %</option><option value="fixed">Fixed amount</option><option value="kelly">Quarter Kelly</option>
          </select>
        </label>
        {field('risk',p.mode==='fixed'?'Risk amount':p.mode==='kelly'?'Risk cap %':'Risk %')}
        {p.mode==='kelly' && <>{field('winPct','Past win %')}{field('payoff','Avg win / loss')}</>}
        {field('minimum','Min quantity')}{field('step','Quantity step')}
        {field('beR','BE trigger (R)')}{field('trailR','Trail distance (R)')}
        <label style={{gridColumn:'1/-1'}}><input type="checkbox" checked={p.staged} onChange={e=>set({...p,staged:e.target.checked})}/> TP1 / TP2 / TP3 + runner</label>
        <p>1R = initial stop distance. Zero disables each exit rule.</p>
      </div>
    </div>
  </section>;
}
