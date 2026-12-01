/** Indikator teknikal (murni, tanpa efek samping). */
export function ema(src: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = new Array(src.length);
  out[0] = src[0];
  for (let i = 1; i < src.length; i++) out[i] = src[i] * k + out[i - 1] * (1 - k);
  return out;
}

export function atr(highs: number[], lows: number[], closes: number[], period: number): (number | null)[] {
  const n = closes.length;
  const out: (number | null)[] = new Array(n).fill(null);
  const tr = (i: number) =>
    i === 0 ? highs[0] - lows[0]
      : Math.max(highs[i] - lows[i], Math.abs(highs[i] - closes[i - 1]), Math.abs(lows[i] - closes[i - 1]));
  let sum = 0;
  for (let i = 0; i < period && i < n; i++) sum += tr(i);
  if (n >= period) {
    out[period - 1] = sum / period;
    let prev = out[period - 1] as number;
    for (let i = period; i < n; i++) { prev = (prev * (period - 1) + tr(i)) / period; out[i] = prev; }
  }
  return out;
}
