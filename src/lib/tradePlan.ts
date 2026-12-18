// Linear contracts in quote currency. One quantity unit equals one base unit.
export type Plan = {
  side: 1 | -1; entry: number; stop: number; target: number;
  equity: number; mode: 'percent' | 'fixed' | 'kelly'; risk: number;
  winPct: number; payoff: number; feeBps: number; step: number; minimum: number;
  staged: boolean; beR: number; trailR: number;
};
export const defaults: Plan = {
  side: 1, entry: 100, stop: 98, target: 104, equity: 10000, mode: 'percent',
  risk: 1, winPct: 0, payoff: 0, feeBps: 5, step: 0.0001, minimum: 0.0001, staged: false, beR: 1, trailR: 1,
};
export function sizePlan(p: Plan) {
  const {side, entry, stop, target, equity, minimum, step, risk, winPct, payoff} = p;
  const fee = p.feeBps / 10000;
  const distance = side * (entry - stop);
  if (![entry, stop, target, equity, minimum, step, risk].every(x => Number.isFinite(x) && x > 0) ||
      ![fee, p.beR, p.trailR].every(x => Number.isFinite(x) && x >= 0) || fee >= 1)
    return {error: 'Check prices, equity, size, costs and exit settings.'} as const;
  if (distance <= 0 || side * (target - entry) <= 0)
    return {error: 'Place stop and target on opposite sides of entry in the trade direction.'} as const;
  let budget = p.mode === 'fixed' ? risk : equity * risk / 100;
  if (p.mode === 'kelly') {
    if (!(winPct > 0 && winPct <= 100 && payoff > 0 && Number.isFinite(payoff)))
      return {error: 'Enter historical win rate and average win / loss.'} as const;
    const edgePct = winPct - (100 - winPct) / payoff;
    budget = Math.min(budget, equity * edgePct / 400);
  }
  if (!(budget > 0 && budget <= equity)) return {error: 'No positive budget within equity.'} as const;
  const loss = distance + fee * (entry + stop);
  const gain = side * (target - entry) - fee * (entry + target);
  if (gain <= 0) return {error: 'Fees exceed the target reward.'} as const;
  const units = Math.floor(Math.min(budget / loss, equity / (entry * (1 + fee))) / step);
  if (!Number.isSafeInteger(units)) return {error: 'Quantity step out of range.'} as const;
  let steps = units;
  let qty = steps * step;
  if (qty * loss > budget || qty * entry * (1 + fee) > equity) qty = --steps * step;
  if (qty < minimum || qty <= 0) return {error: 'Minimum quantity exceeds risk or capital. No trade.'} as const;
  const part = Math.floor(steps / 4) * step;
  if (p.staged && (part < minimum || !p.trailR))
    return {error: 'Three partials and a runner require four valid portions and a positive trail.'} as const;
  const targets = (p.staged ? [1/3, 2/3, 1] : [1]).map(f => f === 1 ? target : entry + f * (target-entry));
  if (side * (targets[0]-entry) <= fee * (entry+targets[0]))
    return {error: 'First target does not cover fees.'} as const;
  return {qty, part, targets, budget, loss: qty * loss, gain: qty * gain, rr: gain / loss,
    breakEven: entry * (1 + side * fee) / (1 - side * fee)} as const;
}

export type Bar = {timestamp: number; high: number; low: number; open: number; close: number};
export function replay(p: Plan, bars: Bar[]) {
  const s = sizePlan(p);
  if ('error' in s) return null;
  let active = false;
  let filled = 0;
  let realized = 0;
  let remaining = s.qty;
  const net = (price:number, qty:number) =>
    qty * (p.side * (price - p.entry) - (p.entry + price) * p.feeBps / 10000);
  const takeTargets = (price:number) => {
    while (filled < s.targets.length && p.side * (price - s.targets[filled]) >= 0) {
      realized += net(s.targets[filled], p.staged ? s.part : s.qty);
      filled++;
      remaining = p.staged ? s.qty - s.part * filled : 0;
    }
  };
  let stop = p.stop;
  const {side, entry, target} = p;
  const distance = Math.abs(entry - stop);
  for (const b of bars) {
    const favorable = side === 1 ? b.high : b.low;
    const adverse = side === 1 ? b.low : b.high;
    const justEntered = !active;
    if (!active && !(b.low <= entry && entry <= b.high)) continue;
    active = true;
    const gapStop = !justEntered && side * (b.open - stop) <= 0;
    // A gap through targets fills them before the intrabar range is tested.
    if (!justEntered && !gapStop) takeTargets(b.open);
    const stopped = remaining > 0 && side * (adverse - stop) <= 0;
    // On the touch bar, only the close is known to follow entry.
    const best = justEntered ? b.close : favorable;
    if (!stopped) takeTargets(best);
    if (stopped || remaining === 0) {
      const price = gapStop ? b.open : stopped ? stop : target;
      return {state: stopped ? 'Stop' : 'Target', stop, price, timestamp: b.timestamp,
        filled, remaining: 0, pnl: realized + net(price, remaining)};
    }
    // Updated stops are effective on the next bar only.
    let next = side * stop;
    if (p.beR && side * (best - entry) >= p.beR * distance && side * (best - s.breakEven) >= 0)
      next = Math.max(next, side * s.breakEven);
    if (p.trailR) next = Math.max(next, side * best - p.trailR * distance);
    stop = side * next;
  }
  return {state: active ? 'Open' : 'Waiting for entry', stop, filled, remaining, realized};
}
