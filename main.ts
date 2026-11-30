import { runBars } from './vendor/makefun-bars.ts';
// Vol-Scaled True-Anchor Washout Sniper V79-24h — BTC race bot (btc-race-24h-20261130-0200)
// L1 vol-scaled dip gate, L2 true-anchor LATCH arming, L3 trough+rebound trigger,
// L4 staged entry 1 chunk/bar ($282 x3, fill-match via explicit client_id),
// L5 insurance micro-buy. All money math is BigInt-vs-BigInt (suffix n on literals).
const MIC = 1_000_000n, KV = 3.8, OFF = 80, TP = 250, SL = 150, CHUNK = 282n * MIC;
const STAGES = 3, COOL = 120, MAXSHOT = 2, WIN_LO = 60, WIN_HI = 1350, INS_BAR = 1436;
let SYM = ''; const closes: number[] = [];
let open0 = 0, armed = false, trough = 0, troughBar = -1, entering = false, stage = 0;
let trigBar = -1, pendId = '', pendAttempt = 0, lastFillBar = -1, shots = 0, lastSell = -1e9;
let peak = 0, trades = 0, doneIns = false;
const sma = (n: number) => { const a = closes.slice(-n); return a.reduce((s, x) => s + x, 0) / a.length; };
const mx = (n: number) => Math.max(...closes.slice(-n));
function vol60(): number { const a = closes.slice(-121); let s = 0, n = 0; for (let k = 1; k < a.length; k++) { const r = a[k] / a[k - 1] - 1; s += r * r; n++; } return Math.sqrt(s / (n || 1)) * Math.sqrt(60) * 10000; }
function sendStage(i: number) {
  if (!entering || stage >= STAGES || pendId !== '') return [];
  if (stage > 0 && lastFillBar < 0) return [];
  if (pendAttempt >= 6) { entering = false; stage = 0; pendId = ''; return []; }
  const id = pendAttempt === 0 ? `c${trigBar}s${stage}` : `c${trigBar}s${stage}r${pendAttempt}`;
  pendId = id; pendAttempt++;
  return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: 30, client_id: id }];
}
await runBars({
  onHello(s) { const ks = [...s.symbols.keys()]; SYM = ks.find((k) => k.includes('BTC')) ?? ks[0] ?? ''; },
  onBatch(s, b) {
    const bar = s.latest.get(SYM); if (!bar || !SYM) return [];
    const pos = s.seq, i = pos - s.warmupBars, c = Number(bar.c);
    if (closes.length === 0) open0 = Number(bar.o);
    closes.push(c);
    for (const f of b.fills) {
      if (f.status !== 'filled') { if (f.client_id === pendId) pendId = ''; continue; }
      trades++;
      if (f.side === 'sell') { armed = false; entering = false; stage = 0; pendId = ''; lastSell = i; peak = 0; }
      else if (f.client_id === pendId) { stage++; lastFillBar = pos; pendId = ''; }
    }
    if (s.warmingUp || i < 0) return [];
    const held = s.positions.get(SYM); const qty = held?.qty ?? 0n;
    if (qty > 0n && held && held.cost > 0n) {
      const val = s.value(SYM, qty); const g = Number(((val - held.cost) * 10000n) / held.cost);
      if (g > peak) peak = g;
      if (g <= -SL || g >= TP || (peak >= 130 && g <= peak - 80)) return [{ side: 'sell', symbol: SYM, qty, max_slippage_bps: 100, client_id: `x${i}` }];
    }
    if (entering) { const o = sendStage(i); if (o.length) return o; if (stage >= STAGES && qty === 0n) { entering = false; stage = 0; } else if (entering) return []; }
    if (qty === 0n && !entering && i >= WIN_LO && i <= WIN_HI && shots < MAXSHOT && i - lastSell >= COOL && closes.length >= 480) {
      const v = vol60(); const hi = mx(480); const anch = Math.min(open0, sma(360));
      const dynDip = Math.max(130, KV * v); const dropHi = ((hi - c) / hi) * 10000;
      if (!armed) { if (dropHi >= dynDip && c <= anch * (1 - OFF / 10000)) { armed = true; trough = c; troughBar = i; } }
      else {
        if (c < trough) { trough = c; troughBar = i; }
        if (i - troughBar >= 8) {
          const reb = ((c - trough) / trough) * 10000;
          const r5 = closes.length >= 6 ? c > closes[closes.length - 6] : false;
          const r30 = closes.length >= 31 ? ((c - closes[closes.length - 31]) / closes[closes.length - 31]) * 10000 : -Infinity;
          if (reb >= 20 && r5 && r30 >= -40) { armed = false; entering = true; stage = 0; trigBar = i; pendAttempt = 0; lastFillBar = -1; shots++; return sendStage(i); }
        }
      }
    }
    if (i === INS_BAR && trades === 0 && s.cash >= 2n * MIC && !doneIns) { doneIns = true; return [{ side: 'buy', symbol: SYM, notional_quote_units: 1500000n, max_slippage_bps: 100, client_id: 'm' }]; }
    return [];
  },
});
