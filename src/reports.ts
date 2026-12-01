import { Trade } from './state';
import { round } from './state';
import { CONFIG } from './config';
import { notify, esc } from './notifier';

/** Kirim laporan satu trade (entry/exit) ke Telegram. */
export async function reportTrade(t: Trade, equity: number): Promise<void> {
  const emoji = t.pnl >= 0 ? '🟢' : '🔴';
  const msg =
    `${emoji} <b>TRADE CLOSED</b> — ${esc(CONFIG.mode.toUpperCase())}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `<b>${esc(t.symbol)}</b>  ${t.side.toUpperCase()}\n` +
    `Alasan   : ${t.reason === 'TP' ? '✅ Take Profit' : '🛑 Stop Loss'}\n` +
    `Entry    : ${t.entry}\n` +
    `Exit     : ${t.exit}\n` +
    `Hasil    : <b>${t.pnl >= 0 ? '+' : ''}${t.retPct}%</b>  (PnL ${t.pnl >= 0 ? '+' : ''}$${t.pnl})\n` +
    `Ekuitas  : $${round(equity, 2)}\n` +
    `Waktu    : ${new Date(t.closedAt).toLocaleString('id-ID')}`;
  await notify(msg);
}

/** Kirim laporan posisi baru dibuka. */
export async function reportOpen(p: { symbol: string; side: string; entry: number; sl: number; tp: number; qty: number; margin: number }, equity: number): Promise<void> {
  const msg =
    `🟦 <b>POSISI BARU</b> — ${esc(CONFIG.mode.toUpperCase())}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `<b>${esc(p.symbol)}</b>  ${p.side.toUpperCase()}\n` +
    `Entry    : ${round(p.entry, 6)}\n` +
    `Stop Loss: ${round(p.sl, 6)}\n` +
    `Take Prof: ${round(p.tp, 6)}\n` +
    `Ukuran   : ${round(p.qty, 6)}  (margin $${round(p.margin, 2)})\n` +
    `Ekuitas  : $${round(equity, 2)}`;
  await notify(msg);
}

/** Laporan harian: rekap PnL, jumlah trade, equity, dan open positions. */
export async function sendDailyReport(opts: {
  equity: number; positions: any[]; tradesToday: Trade[]; wins: number; losses: number; maxDD: number;
}): Promise<void> {
  const { equity, positions, tradesToday, wins, losses, maxDD } = opts;
  const pnlToday = tradesToday.reduce((s, t) => s + t.pnl, 0);
  const total = tradesToday.length;
  const wr = total ? ((wins / total) * 100).toFixed(0) : '-';
  const pf = (() => {
    const gw = tradesToday.filter((t) => t.pnl > 0).reduce((s, t) => s + t.pnl, 0);
    const gl = tradesToday.filter((t) => t.pnl <= 0).reduce((s, t) => s + t.pnl, 0);
    return gl === 0 ? (gw > 0 ? '∞' : '0.00') : (gw / Math.abs(gl)).toFixed(2);
  })();

  const openLines = positions.length
    ? positions.map((p) => `  • ${esc(p.symbol)} ${p.side.toUpperCase()} @ ${round(p.entry, 6)}`).join('\n')
    : '  (tidak ada)';

  const msg =
    `📊 <b>LAPORAN HARIAN</b> — ${esc(CONFIG.mode.toUpperCase())}\n` +
    `🗓 ${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `Ekuitas    : <b>$${round(equity, 2)}</b> (${equity >= CONFIG.startingEquity ? '+' : ''}${(((equity / CONFIG.startingEquity) - 1) * 100).toFixed(2)}% total)\n` +
    `PnL hari ini: <b>${pnlToday >= 0 ? '+' : ''}$${round(pnlToday, 2)}</b>\n` +
    `Trade hari ini: ${total}  |  W=${wins} L=${losses} (WR=${wr}%)\n` +
    `Profit Factor hari ini: ${pf}\n` +
    `Max DD     : ${(maxDD * 100).toFixed(2)}%\n` +
    `Posisi terbuka:\n${openLines}\n` +
    `━━━━━━━━━━━━━━━━━━\n` +
    `🤖 CLAW Bot`;
  await notify(msg);
}
