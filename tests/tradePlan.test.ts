import test from 'node:test';
import assert from 'node:assert/strict';
import { defaults, sizePlan, replay } from '../src/lib/tradePlan';

const p = {...defaults, feeBps:0, step:1, minimum:1};
const bar = (open:number,high:number,low:number,close:number) => ({timestamp:1,open,high,low,close});
const entry = bar(100,101,99,100);
test('risk sizing follows stop distance and fixed amount',()=>{
  assert.equal(sizePlan(p).qty,50);
  assert.equal(sizePlan({...p,stop:96}).qty,25);
  assert.equal(sizePlan({...p,mode:'fixed',risk:11}).qty,5);
});
test('reject below minimum and invalid inputs',()=>{
  assert.ok(sizePlan({...p,minimum:51}).error);
  assert.ok(sizePlan({...p,stop:101}).error);
  assert.ok(sizePlan({...p,entry:NaN}).error);
  assert.ok(sizePlan({...p,feeBps:300}).error);
});
test('quarter Kelly requires an edge and respects cap',()=>{
  assert.ok(sizePlan({...p,mode:'kelly',winPct:30,payoff:1}).error);
  assert.equal(sizePlan({...p,mode:'kelly',winPct:60,payoff:2}).budget,100);
  assert.equal(sizePlan({...p,mode:'kelly',winPct:60,payoff:2,risk:20}).budget,1000);
});
test('short and long round down after costs',()=>{
  for (const side of [1,-1] as const) {
    const s = sizePlan({...p,side,stop:100-side*2,target:100+side*4,feeBps:10});
    assert.ok(s.qty && s.qty < 50 && s.loss <= 100 && s.rr < 2);
    assert.ok(side*(s.breakEven-100)>0);
  }
});
test('wait for touch, resolve ambiguity stop first and respect gaps',()=>{
  assert.equal(replay(p,[bar(110,112,107,109)])?.state,'Waiting for entry');
  assert.equal(replay(p,[entry,bar(100,105,97,103)])?.pnl,-100);
  assert.equal(replay(p,[entry,bar(95,102,94,101)])?.pnl,-250);
  assert.equal(replay(p,[entry,bar(105,107,97,103)])?.pnl,200);
});
test('no retroactive stop on the candle that raises the trail',()=>{
  const bars = [entry,bar(100,103,99,102)];
  assert.equal(replay(p,bars)?.state,'Open');
  assert.equal(replay(p,bars)?.stop,101);
  assert.equal(replay(p,[...bars,bar(102,103,100,101)])?.pnl,50);
  assert.equal(replay({...p,trailR:0},bars)?.stop,100);
});
test('short target nets both fees',()=>{
  const r = replay({...p,side:-1,stop:102,target:96,feeBps:10},[entry,bar(100,101,95,96)]);
  assert.equal(r?.state,'Target');
  assert.equal(r?.pnl,45*(4-.196));
});
test('three partial exits preserve the step remainder for the runner',()=>{
  const plan = {...p,staged:true,target:106};
  const bars = [entry,bar(100,106,99,106)];
  const r = replay(plan,bars);
  assert.equal(r?.filled,3);
  assert.equal(r?.remaining,14);
  assert.equal(r?.realized,12*(2+4+6));
  assert.equal(replay(plan,[...bars,bar(106,107,103,105)])?.pnl,144+14*4);
  assert.ok(sizePlan({...plan,minimum:13}).error);
});
test('short gap through TP1 before reversal fills the partial first',()=>{
  const plan = {...p,side:-1 as const,stop:102,target:94,staged:true};
  const r = replay(plan,[entry,bar(97,103,95,101)]);
  assert.equal(r?.filled,1);
  assert.equal(r?.pnl,12*2-38*2);
});
