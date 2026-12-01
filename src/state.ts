import fs from 'fs';
import path from 'path';
import { CONFIG } from './config';
import { Side } from './strategy';

export interface Position {
  side: Side; symbol: string; entry: number; sl: number; tp: number;
  qty: number; margin: number; openedAt: number; entryIdxRef: number;
}

export interface Trade {
  symbol: string; side: Side; entry: number; exit: number; qty: number;
  pnl: number; retPct: number; reason: 'SL' | 'TP';
  openedAt: number; closedAt: number;
}

interface State {
  equity: number;
  positions: Record<string, Position>;
  peakEquity: number;
  maxDD: number;
  wins: number; losses: number;
  lastSignalBar: Record<string, number>;
  lastDailyReport: string;   // tanggal (YYYY-MM-DD) laporan harian terakhir
}

const dataDir = __dirname;
const stateFile = path.join(dataDir, '..', 'state.json');
const tradesFile = path.join(dataDir, '..', 'trades.jsonl');
const logFile = path.join(dataDir, '..', 'bot.log');

export function loadState(): State {
  if (fs.existsSync(stateFile)) return JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  return {
    equity: CONFIG.startingEquity, positions: {}, peakEquity: CONFIG.startingEquity,
    maxDD: 0, wins: 0, losses: 0, lastSignalBar: {}, lastDailyReport: '',
  };
}

export function saveState(s: State): void {
  fs.writeFileSync(stateFile, JSON.stringify(s, null, 2));
}

export function logTrade(t: Trade): void { fs.appendFileSync(tradesFile, JSON.stringify(t) + '\n'); }
export function readTrades(): Trade[] {
  if (!fs.existsSync(tradesFile)) return [];
  return fs.readFileSync(tradesFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
}
export function log(msg: string): void {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  fs.appendFileSync(logFile, line + '\n');
}
export function round(v: number, d = 2): number { return Math.round(v * 10 ** d) / 10 ** d; }
