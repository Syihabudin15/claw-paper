import { Candle } from './binance';
import { ema, atr } from './indicators';
import { CONFIG } from './config';

export type Side = 'long' | 'short';
// (diekspor agar state.ts & lainnya memakai tipe yang sama)

export interface Signal {
  side: Side;
  entry: number;   // harga entry yang dipakai
  sl: number;      // stop loss
  tp: number;      // take profit
  refIdx: number;  // index candle referensi (yang baru tertutup)
}

export interface Eval {
  ef: number; es: number; et: number; a: number;
  dist: number;         // |close - ema200| / ema200
  gateOpen: boolean;    // jarak cukup -> regime filter lolos
  longSig: boolean;     // cross up + trend up
  shortSig: boolean;    // cross down + trend down
}

/**
 * Evaluasi kondisi pasar pada candle TERAKHIR yang SUDAH TERTUTUP.
 * Sinyal dihitung dari candle referensi `a` (index terakhir), dieksekusi di candle berikutnya
 * (open berikutnya) -> tidak ada lookahead.
 */
export function evaluate(candles: Candle[]): { sig: Signal | null; eval: Eval | null } {
  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);

  const ef = ema(closes, CONFIG.emaFast);
  const es = ema(closes, CONFIG.emaSlow);
  const et = ema(closes, CONFIG.emaTrend);
  const A = atr(highs, lows, closes, CONFIG.atrPeriod);

  const i = candles.length - 1; // candle terakhir (sudah tertutup) = referensi
  const a = i - 1;              // candle sebelumnya untuk deteksi cross
  if (a < 2 || A[i] == null) return { sig: null, eval: null };

  const dist = Math.abs(closes[i] - et[i]) / et[i];
  const gateOpen = dist >= CONFIG.distPct;

  const longSig = gateOpen && ef[i] > es[i] && closes[i] > et[i] && ef[a] <= es[a];
  const shortSig = gateOpen && ef[i] < es[i] && closes[i] < et[i] && ef[a] >= es[a];

  let sig: Signal | null = null;
  const ATR = A[i] as number;
  if (longSig) {
    const entry = closes[i];
    sig = { side: 'long', entry, sl: entry - CONFIG.slAtrMult * ATR, tp: entry + CONFIG.tpAtrMult * ATR, refIdx: i };
  } else if (shortSig) {
    const entry = closes[i];
    sig = { side: 'short', entry, sl: entry + CONFIG.slAtrMult * ATR, tp: entry - CONFIG.tpAtrMult * ATR, refIdx: i };
  }

  return { sig, eval: { ef: ef[i], es: es[i], et: et[i], a: ATR, dist, gateOpen, longSig, shortSig } };
}

/**
 * Periksa apakah posisi terbuka kena SL/TP memakai candle BERJALAN saat ini.
 * Konservatif: jika SL & TP keduanya tersentuh dalam satu candle, anggap SL kena.
 */
export function checkExit(pos: { side: Side; entry: number; sl: number; tp: number }, c: Candle):
  { exited: boolean; price: number; reason: 'SL' | 'TP' } | null {
  if (pos.side === 'long') {
    if (c.low <= pos.sl) return { exited: true, price: pos.sl, reason: 'SL' };
    if (c.high >= pos.tp) return { exited: true, price: pos.tp, reason: 'TP' };
  } else {
    if (c.high >= pos.sl) return { exited: true, price: pos.sl, reason: 'SL' };
    if (c.low <= pos.tp) return { exited: true, price: pos.tp, reason: 'TP' };
  }
  return null;
}
