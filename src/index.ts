import { CONFIG } from './config';
import { runOnce, maybeDailyReport, printSummary } from './engine';
import { notify } from './notifier';
import { loadState, log, round } from './state';

const args = process.argv.slice(2);

async function main() {
  console.log('🧭 CLAW Paper/Live Trade — EMA9/21 + EMA200 trend + jarak EMA200');
  console.log(`   Mode=${CONFIG.mode.toUpperCase()} | TF=${CONFIG.interval} | dist≥${(CONFIG.distPct * 100).toFixed(1)}% | SL=${CONFIG.slAtrMult}×ATR TP=${CONFIG.tpAtrMult}×ATR`);
  console.log(`   Pair: ${CONFIG.symbols.join(', ')}`);
  console.log(`   Telegram: ${CONFIG.telegram.token && CONFIG.telegram.chatIds.length ? 'AKTIF' : 'OFF (isi .env)'}\n`);

  // Kirim pesan sambutan Telegram saat bot start.
  await notify(`🤖 <b>CLAW Bot mulai</b>\nMode: ${CONFIG.mode.toUpperCase()}\nPair: ${CONFIG.symbols.length} | TF: ${CONFIG.interval}\nEkuitas: $${round(loadState().equity, 2)}`);

  if (args.includes('--once')) {
    await runOnce();
    await maybeDailyReport(loadState());
    printSummary();
    return;
  }

  console.log(`Mode kontinu: cek tiap ${CONFIG.pollMs / 1000}s. Tekan Ctrl+C untuk berhenti.\n`);
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await runOnce();
      await maybeDailyReport(loadState());
    } catch (e: any) { log(`Siklus error: ${e.message}`); }
    busy = false;
  };

  await tick();
  const timer = setInterval(tick, CONFIG.pollMs);
  process.on('SIGINT', async () => {
    console.log('\nBerhenti...');
    clearInterval(timer);
    await notify('🛑 <b>CLAW Bot berhenti</b>');
    printSummary();
    process.exit(0);
  });
}

main().catch((e) => { console.error('Fatal:', e); process.exit(1); });
