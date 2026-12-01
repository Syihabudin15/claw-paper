import 'dotenv/config';

const env = (k: string, def?: string) => (process.env[k] ?? def ?? '').trim();
const num = (k: string, def: number) => { const v = parseFloat(env(k, String(def))); return isNaN(v) ? def : v; };
const list = (k: string, def: string[]) => {
  const s = env(k);
  return s ? s.split(',').map((x) => x.trim()).filter(Boolean) : def;
};

export const TRADING_MODE = (env('TRADING_MODE', 'paper').toLowerCase() === 'live' ? 'live' : 'paper') as 'paper' | 'live';

export const CONFIG = {
  mode: TRADING_MODE,
  apiKey: env('BINANCE_API_KEY'),
  apiSecret: env('BINANCE_API_SECRET'),
  market: (env('MARKET', 'futures').toLowerCase() === 'spot' ? 'spot' : 'futures') as 'futures' | 'spot',

  telegram: {
    token: env('TELEGRAM_BOT_TOKEN'),
    chatIds: list('TELEGRAM_CHAT_ID', []),
  },

  // --- Strategi ---
  emaFast: num('EMA_FAST', 9),
  emaSlow: num('EMA_SLOW', 21),
  emaTrend: num('EMA_TREND', 200),
  atrPeriod: num('ATR_PERIOD', 14),
  distPct: num('DIST_PCT', 0.05),
  slAtrMult: num('SL_ATR_MULT', 2),
  tpAtrMult: num('TP_ATR_MULT', 4),
  interval: env('INTERVAL', '1h'),
  symbols: list('SYMBOLS', ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT', 'LINKUSDT', 'NEARUSDT']),

  // --- Akun & risiko ---
  startingEquity: num('STARTING_EQUITY', 10000),
  riskPerTrade: num('RISK_PER_TRADE', 0.01),
  maxLeverage: num('MAX_LEVERAGE', 1),

  // --- Biaya (paper) ---
  feeRate: num('FEE_RATE', 0.0005),
  slippage: num('SLIPPAGE', 0.0002),

  // --- Eksekusi ---
  pollMs: num('POLL_MS', 60000),
  baseUrl: env('MARKET', 'futures').toLowerCase() === 'spot'
    ? 'https://api.binance.com'
    : 'https://fapi.binance.com',
};

export const COST_RT = CONFIG.feeRate * 2 + CONFIG.slippage * 2;
