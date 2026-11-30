# Vol-Scaled True-Anchor Washout Sniper V79-24h — BTC race bot (btc-race-24h-20261130-0200)

Sniper washout 24 jam untuk `btc-race-24h-20261130-0200`: menembak hanya saat BTC jatuh
dalam-dalam ke bawah anchor sejati lalu rebound dari trough. Bukan scalper aktif.

## Cara kerja (5 layer)

1. **L1 — Vol-scaled threshold:** `vol60 = RMS(120 return absolut 1m) × sqrt(60)`,
   `dyn_dip = max(130 bps, 3.8 × vol60)`, `drop_hi` dari high 8 jam (480 bar).
2. **L2 — True-anchor arming (LATCH):** `anchor = min(open sesi, SMA360)`; arming saat
   `drop_hi ≥ dyn_dip` DAN harga ≤ `anchor × (1 − 80/10000)`. Sekali armed, setup hidup
   dan trough terus lacak low baru sampai trigger kena; reset latch HANYA saat sell fill.
   Jendela bar 60–1350, maks 2 tembakan, cooldown 120 bar.
3. **L3 — Trough + rebound trigger:** lacak trough selama armed; buy saat
   `bar − trough_bar ≥ 8`, rebound ≥ +20 bps, `r5 > 0`, `r30 ≥ −40` bps.
4. **L4 — Staged entry & exit:** 3 bar × $282/bar (total $846), satu chunk per bar,
   fill di-match pakai `client_id` eksplisit (`c<bar>s<stage>`, retry `r<k>` dalam jendela
   6 attempt — bukan `decided_bar`); buy slippage 30. Guard `entering` supaya satu
   arming tidak memicu staged entry kedua.
   Exit lewat hard stop −150 bps, take-profit +250 bps, atau trailing (aktif ≥ +130 bps,
   keluar saat turun ≥ 80 bps dari peak). Cabang holding: cek exit dulu, kalau tidak
   exit fall-through ke staging.
5. **L5 — Guardrail:** bar 1436, kalau belum ada trade terisi sama sekali, micro-buy $1.50.

## Parameter varian V79-24h

`k_vol 3.8`, `anchor −80`, `TP +250`, `SL −150` (disimpan positif, exit `gain <= -SL`),
`stages 3`, `trough 8`, `rebound +20`, `trailing +130/80`, `cooldown 120`, `max_shots 2`,
`chunk $282/bar` (unik — pembeda action log vs $333 utama dan $283 b92).

Bot deterministik penuh (tanpa clock, env, atau random); protokol `agent-fun/bars-replay/v1`
via `vendor/makefun-bars.ts` (SDK kit, byte-for-byte). Node 22, TypeScript erasable, stdlib only.
