/**
 * Clean integer ticks from 0 up to a "nice" maximum that covers `max`
 * (steps of 1, 2, 5, 10, 20, 50 …), about `count` intervals.
 */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((f) => f * pow).find((s) => s >= raw) ?? 10 * pow);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v));
  return ticks;
}

/** Full numbers under 10,000 (1,284); compact above (12.9K). */
export function formatCount(n: number): string {
  return n < 10_000
    ? n.toLocaleString()
    : new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

/** Parses YYYY-MM-DD as a LOCAL date (new Date('2026-12-09') would be UTC midnight). */
export function parseLocalDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}
