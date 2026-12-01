import https from 'https';
import crypto from 'crypto';
import { CONFIG } from './config';

export interface Candle { openTime: number; open: number; high: number; low: number; close: number; volume: number; }

function getJson<T>(path: string): Promise<T> {
  return new Promise((resolve, reject) => {
    https.get(CONFIG.baseUrl + path, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}: ${d.slice(0, 200)}`));
        try { resolve(JSON.parse(d)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

export async function fetchKlines(symbol: string, interval: string, limit = 400): Promise<Candle[]> {
  const endpoint = CONFIG.market === 'spot' ? '/api/v3/klines' : '/fapi/v1/klines';
  const raw = await getJson<any[]>(`${endpoint}?symbol=${symbol}&interval=${interval}&limit=${Math.min(limit, 1500)}`);
  return raw.map((k) => ({ openTime: k[0], open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
}

export function closedCandles(candles: Candle[]): Candle[] {
  const now = Date.now();
  return candles.filter((c) => c.openTime + intervalMs() <= now);
}

export function intervalMs(): number {
  const map: Record<string, number> = { '1m': 60e3, '5m': 300e3, '15m': 900e3, '1h': 3600e3, '4h': 14400e3, '1d': 86400e3 };
  return map[CONFIG.interval] ?? 3600e3;
}

// ---------------- Signed (live trading) ----------------
function sign(query: string): string {
  return crypto.createHmac('sha256', CONFIG.apiSecret).update(query).digest('hex');
}

/** Request bertanda tangan (HMAC SHA256) untuk order/akun. */
function signedRequest(endpoint: string, params: Record<string, any>, method: 'GET' | 'POST' | 'DELETE' = 'POST'): Promise<any> {
  return new Promise((resolve, reject) => {
    const q = new URLSearchParams({ ...params, timestamp: Date.now().toString(), recvWindow: '5000' }).toString();
    const sig = sign(q);
    const full = `${q}&signature=${sig}`;
    const path = endpoint + (method === 'GET' ? `?${full}` : '');
    const body = method === 'GET' ? undefined : full;
    const req = https.request({
      hostname: new URL(CONFIG.baseUrl).hostname,
      path,
      method,
      headers: { 'X-MBX-APIKEY': CONFIG.apiKey, 'Content-Type': 'application/x-www-form-urlencoded' },
    }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 400) return reject(new Error(`Binance ${res.statusCode}: ${d.slice(0, 300)}`));
        try { resolve(d ? JSON.parse(d) : {}); } catch { resolve({}); }
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

const orderEndpoint = () => CONFIG.market === 'spot' ? '/api/v3/order' : '/fapi/v1/order';

export async function placeMarketOrder(symbol: string, side: 'BUY' | 'SELL', quantity: number): Promise<any> {
  if (!CONFIG.apiKey || !CONFIG.apiSecret) throw new Error('API key/secret belum diisi di .env');
  const params: Record<string, any> = { symbol, side, type: 'MARKET', quantity: quantity.toString() };
  if (CONFIG.market === 'futures') params.reduceOnly = false;
  return signedRequest(orderEndpoint(), params, 'POST');
}

export async function placeStopMarket(symbol: string, side: 'BUY' | 'SELL', quantity: number, stopPrice: number): Promise<any> {
  if (!CONFIG.apiKey || !CONFIG.apiSecret) throw new Error('API key/secret belum diisi di .env');
  const params: Record<string, any> = {
    symbol, side, type: 'STOP_MARKET', quantity: quantity.toString(),
    stopPrice: stopPrice.toString(), closePosition: CONFIG.market === 'futures' ? 'true' : undefined,
  };
  return signedRequest(orderEndpoint(), params, 'POST');
}

export async function placeTakeProfitMarket(symbol: string, side: 'BUY' | 'SELL', quantity: number, stopPrice: number): Promise<any> {
  if (!CONFIG.apiKey || !CONFIG.apiSecret) throw new Error('API key/secret belum diisi di .env');
  const params: Record<string, any> = {
    symbol, side, type: 'TAKE_PROFIT_MARKET', quantity: quantity.toString(),
    stopPrice: stopPrice.toString(), closePosition: CONFIG.market === 'futures' ? 'true' : undefined,
  };
  return signedRequest(orderEndpoint(), params, 'POST');
}

/** Hapus semua order terbuka utk simbol (saat posisi ditutup manual/TP). */
export async function cancelAllOrders(symbol: string): Promise<void> {
  if (!CONFIG.apiKey || !CONFIG.apiSecret) return;
  try {
    if (CONFIG.market === 'futures') await signedRequest('/fapi/v1/cancelAllOpenOrders', { symbol }, 'DELETE');
  } catch (e: any) { console.error(`cancelAllOrders ${symbol}: ${e.message}`); }
}

/** Ambil saldo USDT (futures wallet / spot). */
export async function getAccountEquity(): Promise<number | null> {
  if (!CONFIG.apiKey || !CONFIG.apiSecret) return null;
  try {
    if (CONFIG.market === 'futures') {
      const r = await signedRequest('/fapi/v2/account', {}, 'GET');
      return parseFloat(r.totalMarginBalance);
    } else {
      const r = await signedRequest('/api/v3/account', {}, 'GET');
      const usdt = r.balances?.find((b: any) => b.asset === 'USDT');
      return usdt ? parseFloat(usdt.free) : null;
    }
  } catch (e: any) { console.error(`getAccountEquity: ${e.message}`); return null; }
}
