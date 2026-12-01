# 🧭 CLAW — Paper & Live Trading Bot

Bot trading otomatis (Node.js + TypeScript) untuk strategi futures Binance USDⓈ-M yang sudah divalidasi lewat backtest multi-periode.

## Strategi

**EMA 9/21 Crossover + EMA200 Trend Filter + Jarak-EMA200 (Regime Filter)**

- **Long** saat: EMA9 memotong ke atas EMA21 **dan** harga > EMA200 **dan** jarak harga ke EMA200 ≥ `DIST_PCT`
- **Short** saat: EMA9 memotong ke bawah EMA21 **dan** harga < EMA200 **dan** jarak harga ke EMA200 ≥ `DIST_PCT`
- **Stop Loss** = 2 × ATR, **Take Profit** = 4 × ATR (Risk:Reward 1:2)
- Timeframe default: **H1**

### Kenapa strategi ini?
Hasil backtest (90/180/365 hari) menunjukkan varian **jarak dari EMA200** paling menguntungkan & paling tahan uji lintas rezim pasar:

| Varian | PF (365h) | Return 365h | Bulan Positif |
|---|---|---|---|
| Tanpa filter | 0.98 | −1.45% | 5/12 |
| Jarak ≥ 3% | 1.26 | +9.24% | 9/12 |
| **Jarak ≥ 5%** | **1.54** | **+12.52%** | **10/12** |

> ⚠️ Angka backtest bukan jaminan profit masa depan.

## Instalasi

```powershell
cd E:\claw
npm install
npm run build
```

## Konfigurasi via `.env`

Salin `.env.example` jadi `.env`, lalu edit:

```powershell
copy .env.example .env
```

| Variabel | Keterangan |
|---|---|
| `TRADING_MODE` | `paper` (simulasi) atau `live` (order nyata Binance) |
| `BINANCE_API_KEY` / `BINANCE_API_SECRET` | Wajib untuk mode `live` |
| `MARKET` | `futures` (USDⓈ-M, default) atau `spot` |
| `TELEGRAM_BOT_TOKEN` | Token dari @BotFather |
| `TELEGRAM_CHAT_ID` | Chat ID tujuan laporan (beberapa: pisah koma) |
| `DIST_PCT` | `0.05` paling menguntungkan / `0.03` lebih sering |

### Setup Telegram
1. Chat **@BotFather** → `/newbot` → simpan **token** ke `TELEGRAM_BOT_TOKEN`.
2. Chat bot kamu, kirim pesan apa pun.
3. Buka `https://api.telegram.org/bot<TOKEN>/getUpdates` → cari `"chat":{"id":...}`.
4. Isi angka id itu ke `TELEGRAM_CHAT_ID`.
5. Restart bot → laporan masuk otomatis.

## Menjalankan

**Tes sekali jalan:**
```powershell
npm run once
```

**Mode kontinu** (cek tiap `POLL_MS`):
```powershell
npm start
```

> ⚠️ **Mode live** mengirim order NYATA. Uji dulu di `paper`, dan pastikan API key hanya punya izin trading + batasi IP.

## Menjalankan dengan PM2 (production)

Build dan jalankan melalui ecosystem:

```powershell
npm install
npm run pm2:start
```

Perintah PM2 lainnya:

```powershell
npm run pm2:restart
npm run pm2:stop
npm run pm2:delete
npm run pm2:logs
pm2 save
```

## Laporan Telegram
Saat Telegram dikonfigurasi, bot mengirim:
- 🟦 **Posisi dibuka** — pair, arah, entry, SL, TP, ukuran.
- 🟢/🔴 **Trade ditutup** — SL/TP, hasil %, PnL, ekuitas.
- 📊 **Laporan harian** — PnL hari ini, jumlah trade, win rate, PF, max DD, posisi terbuka (dikirim sekali/hari, ganti tanggal Asia/Jakarta).

## Output
- `state.json` — ekuitas, posisi terbuka, statistik (persist antar restart)
- `trades.jsonl` — riwayat setiap trade tertutup
- `bot.log` — log aktivitas

## ⚙️ Konfigurasi cepat
Ubah di `.env` tanpa kompilasi ulang. Yang paling berpengaruh:
- `DIST_PCT=0.05` → paling menguntungkan & selektif. `0.03` → lebih sering trading.
- `SYMBOLS` → daftar pair (default major likuid, realistis untuk eksekusi).
- `RISK_PER_TRADE` → risiko per trade (default 1% ekuitas).
- `STARTING_EQUITY` → modal awal simulasi (default $10.000).

`.env` **tidak** ikut ke git (lihat `.gitignore`) — jaga kerahasiaan API key.

## ⚠️ Disclaimer
Ini alat **trading otomatis** (paper & live). Bukan nasihat keuangan. Trading crypto berisiko tinggi — bisa kehilangan modal. Gunakan API key terbatas, batasi IP, dan mulai dari modal kecil.
