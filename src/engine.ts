import fs from 'fs';
import path from 'path';
import { CONFIG, COST_RT } from './config';
import { Candle, fetchKlines, closedCandles, placeMarketOrder, placeStopMarket, placeTakeProfitMarket, cancelAllOrders, getAccountEquity } from './binance';
import { evaluate, checkExit, Side } from './strategy';
import { loadState, saveState, logTrade, readTrades, log, round, Position, Trade } from './state';
import { notify } from './notifier';
import { reportTrade, reportOpen, sendDailyReport } from './reports';

async function processSymbol(sym: string, state: ReturnType<typeof loadState>): Promise<void> {
  const raw = await fetchKlines(sym, CONFIG.interval, 400);
  const candles: Candle[] = closedCandles(raw);
  if (candles.length < 210) { log(`${sym}: data belum cukup (${candles.length} candle)`); return; }

  const last = candles[candles.length - 1];
  const pos = state.positions[sym];

  // 1) Kelola posisi terbuka (SL/TP berdasarkan candle berjalan).
  if (pos) {
    const running: Candle = { openTime: last.openTime, open: last.open, high: last.high, low: last.low, close: last.close, volume: last.volume };
    const ex = checkExit(pos, running);
    if (ex) {
      const gross = pos.side === 'long' ? (ex.price - pos.entry) / pos.entry : (pos.entry - ex.price) / pos.entry;
      const net = gross - COST_RT;
      const pnl = net * pos.margin;
      state.equity += pnl;
      if (pnl > 0) state.wins++; else state.losses++;
      state.peakEquity = Math.max(state.peakEquity, state.equity);
      state.maxDD = Math.max(state.maxDD, (state.peakEquity - state.equity) / state.peakEquity);
      const trade: Trade = { symbol: sym, side: pos.side, entry: round(pos.entry, 6), exit: round(ex.price, 6), qty: round(pos.qty, 6), pnl: round(pnl, 2), retPct: round(net * 100, 3), reason: ex.reason, openedAt: pos.openedAt, closedAt: Date.now() };
      logTrade(trade);
      log(`✅ CLOSE ${sym} ${pos.side.toUpperCase()} @ ${ex.price} (${ex.reason}) net=${round(net * 100, 2)}% PnL=$${round(pnl, 2)} equity=$${round(state.equity, 2)}`);
      delete state.positions[sym];
      saveState(state);

      // Live: hapus sisa pending order (SL/TP) karena posisi sudah tertutup.
      if (CONFIG.mode === 'live') await cancelAllOrders(sym);
      // Telegram: notif trade ditutup.
      await reportTrade(trade, state.equity);
    }
  }

  // 2) Cek sinyal baru.
  if (!state.positions[sym]) {
    const { sig } = evaluate(candles);
    if (sig && state.lastSignalBar[sym] !== sig.refIdx) {
      const riskAmt = state.equity * CONFIG.riskPerTrade;
      const distToSl = Math.abs(sig.entry - sig.sl) / sig.entry;
      const notional = riskAmt / distToSl;
      const margin = notional / CONFIG.maxLeverage;
      if (margin <= state.equity) {
        const qty = notional / sig.entry;
        const p: Position = { side: sig.side, symbol: sym, entry: sig.entry, sl: sig.sl, tp: sig.tp, qty, margin, openedAt: Date.now(), entryIdxRef: sig.refIdx };
        state.positions[sym] = p;
        state.lastSignalBar[sym] = sig.refIdx;
        log(`🟢 OPEN ${sym} ${sig.side.toUpperCase()} @ ${round(sig.entry, 6)} SL=${round(sig.sl, 6)} TP=${round(sig.tp, 6)} qty=${round(qty, 6)} margin=$${round(margin, 2)}`);
        saveState(state);

        // Live: kirim order nyata ke Binance.
        if (CONFIG.mode === 'live') {
          try {
            const closeSide = sig.side === 'long' ? 'SELL' : 'BUY';
            await placeMarketOrder(sym, sig.side === 'long' ? 'BUY' : 'SELL', round(qty, 3));
            log(`   → order MARKET terkirim (live)`);
            // Tempatkan SL & TP (closePosition=true utk futures agar menutup penuh).
            await placeStopMarket(sym, closeSide, round(qty, 3), round(sig.sl, 6));
            await placeTakeProfitMarket(sym, closeSide, round(qty, 3), round(sig.tp, 6));
            log(`   → SL & TP terpasang (live)`);
          } catch (e: any) {
            log(`❌ LIVE ORDER GAGAL ${sym}: ${e.message}`);
            delete state.positions[sym];
            saveState(state);
          }
        }
        await reportOpen(p, state.equity);
      } else {
        log(`⚠️ ${sym}: margin $${round(margin, 2)} > ekuitas, sinyal dilewati`);
        state.lastSignalBar[sym] = sig.refIdx;
      }
    }
  }
}

export async function runOnce(): Promise<void> {
  const state = loadState();
  log(`--- Siklus mulai [${CONFIG.mode.toUpperCase()}] | equity=$${round(state.equity, 2)} | posisi=${Object.keys(state.positions).length} ---`);

  // Live: sinkronkan ekuitas dari akun Binance nyata.
  if (CONFIG.mode === 'live') {
    const live = await getAccountEquity();
    if (live != null) { state.equity = live; log(`   ekuitas live Binance: $${round(live, 2)}`); }
  }

  for (const sym of CONFIG.symbols) {
    try { await processSymbol(sym, state); }
    catch (e: any) { log(`❌ ${sym} error: ${e.message}`); }
  }
  log(`--- Siklus selesai | equity=$${round(state.equity, 2)} | W=${state.wins} L=${state.losses} | maxDD=${round(state.maxDD * 100, 2)}% ---`);
}

/** Periksa & kirim laporan harian bila berganti tanggal (Asia/Jakarta). */
export async function maybeDailyReport(state: ReturnType<typeof loadState>): Promise<void> {
  const tz = 'Asia/Jakarta';
  const today = new Date().toLocaleDateString('en-CA', { timeZone: tz }); // YYYY-MM-DD
  if (state.lastDailyReport === today) return; // sudah kirim hari ini

  const trades = readTrades();
  const tradesToday = trades.filter((t) => {
    const d = new Date(t.closedAt).toLocaleDateString('en-CA', { timeZone: tz });
    return d === today;
  });
  const wins = tradesToday.filter((t) => t.pnl > 0).length;
  const losses = tradesToday.length - wins;

  await sendDailyReport({
    equity: state.equity,
    positions: Object.values(state.positions),
    tradesToday,
    wins,
    losses,
    maxDD: state.maxDD,
  });
  state.lastDailyReport = today;
  saveState(state);
  log(`📅 Laporan harian terkirim (${today})`);
}

export function printSummary(): void {
  const trades = readTrades();
  const state = loadState();
  const wins = trades.filter((t) => t.pnl > 0).length;
  const gw = trades.filter((t) => t.pnl > 0).reduce((s, t) => s + t.pnl, 0);
  const gl = trades.filter((t) => t.pnl <= 0).reduce((s, t) => s + t.pnl, 0);
  const pf = gl === 0 ? (gw > 0 ? Infinity : 0) : gw / Math.abs(gl);
  console.log('================ RINGKASAN ================');
  console.log(`Mode          : ${CONFIG.mode.toUpperCase()}`);
  console.log(`Ekuitas awal  : $${CONFIG.startingEquity.toFixed(2)}`);
  console.log(`Ekuitas kini  : $${state.equity.toFixed(2)}  (${((state.equity / CONFIG.startingEquity - 1) * 100).toFixed(2)}%)`);
  console.log(`Posisi terbuka: ${Object.keys(state.positions).length}`);
  console.log(`Trade tertutup: ${trades.length}  |  W=${wins} L=${trades.length - wins}  (WR=${((wins / Math.max(1, trades.length)) * 100).toFixed(1)}%)`);
  console.log(`Profit Factor : ${pf === Infinity ? '∞' : pf.toFixed(2)}`);
  console.log(`Max Drawdown  : ${(state.maxDD * 100).toFixed(2)}%`);
  console.log('===========================================');
}
