/**
 * Overview dashboard aggregation: PURE functions with no imports except types, so the
 * main process (electron/db/notes.repository.ts), the browser mock and unit tests share them.
 * Do NOT import this from electron/preload.ts (the sandboxed preload can only import 'electron').
 *
 * All dates are LOCAL calendar days ("YYYY-MM-DD"); stored timestamps are UTC ISO strings.
 */
import type {
  CategoryColor,
  CategoryCount,
  NoteStats,
  NoteSummary,
  StatsBucket,
  StatsGranularity,
  StatsQuery,
} from './contracts';

export interface StatsNoteRow {
  id: number;
  title: string;
  /** Plain text of the note (no HTML). */
  text: string;
  hasCode: boolean;
  pinned: boolean;
  categoryId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface StatsCategory {
  id: number;
  name: string;
  color: CategoryColor;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Longest range accepted (keeps month buckets bounded). */
export const MAX_RANGE_DAYS = 366 * 30;

/** YYYY-MM-DD in the local time zone. */
export function localDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Parses YYYY-MM-DD as LOCAL midnight (new Date('2026-12-09') would be UTC midnight). */
export function parseLocalDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Whole calendar days from a to b (DST-safe). */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
    Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000);
}

/** Validates and normalises a query; throws a user-readable error. */
export function checkStatsQuery(q: unknown): StatsQuery {
  const { from, to } = (q ?? {}) as Partial<StatsQuery>;
  if (typeof from !== 'string' || typeof to !== 'string' || !DAY_RE.test(from) || !DAY_RE.test(to)) {
    throw new Error('Invalid date range');
  }
  const a = parseLocalDay(from);
  const b = parseLocalDay(to);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || localDay(a) !== from || localDay(b) !== to) {
    throw new Error('Invalid date range');
  }
  if (b < a) throw new Error('The start date must be on or before the end date');
  if (daysBetween(a, b) + 1 > MAX_RANGE_DAYS) throw new Error('The date range is too long');
  return { from, to };
}

export function granularityFor(days: number): StatsGranularity {
  return days <= 92 ? 'day' : days <= 731 ? 'week' : 'month';
}

/** First day of the bucket that contains `d` (weeks start on Monday). */
export function bucketStart(d: Date, g: StatsGranularity): Date {
  if (g === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (g === 'month') return new Date(d.getFullYear(), d.getMonth(), 1);
  const mondayOffset = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - mondayOffset);
}

function nextBucket(d: Date, g: StatsGranularity): Date {
  if (g === 'day') return addDays(d, 1);
  if (g === 'week') return addDays(d, 7);
  return new Date(d.getFullYear(), d.getMonth() + 1, 1);
}

export function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

function excerpt(text: string, max = 160): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}

export function computeStats(
  rows: StatsNoteRow[],
  categories: StatsCategory[],
  query: StatsQuery,
  now: Date = new Date(),
): NoteStats {
  const { from, to } = checkStatsQuery(query);
  const start = parseLocalDay(from);
  const endExcl = addDays(parseLocalDay(to), 1);
  const days = daysBetween(start, endExcl);
  const prevStart = addDays(start, -days);
  const t = (iso: string) => new Date(iso).getTime();
  const inRange = (ms: number) => ms >= start.getTime() && ms < endExcl.getTime();

  const granularity = granularityFor(days);
  const createdSeries: StatsBucket[] = [];
  const index = new Map<string, StatsBucket>();
  for (let b = bucketStart(start, granularity); b < endExcl; b = nextBucket(b, granularity)) {
    const bucket = { start: localDay(b), count: 0 };
    createdSeries.push(bucket);
    index.set(bucket.start, bucket);
  }

  const perCategory = new Map<number | null, number>();
  let created = 0;
  let createdPrev = 0;
  let edited = 0;
  let words = 0;
  let withCode = 0;
  let firstMs = Infinity;
  const editedRows: StatsNoteRow[] = [];

  for (const r of rows) {
    const c = t(r.createdAt);
    const u = t(r.updatedAt);
    if (c < firstMs) firstMs = c;
    if (inRange(u)) {
      edited++;
      editedRows.push(r);
    }
    if (c >= prevStart.getTime() && c < start.getTime()) createdPrev++;
    if (!inRange(c)) continue;
    created++;
    words += countWords(r.text);
    if (r.hasCode) withCode++;
    perCategory.set(r.categoryId, (perCategory.get(r.categoryId) ?? 0) + 1);
    const bucket = index.get(localDay(bucketStart(new Date(c), granularity)));
    if (bucket) bucket.count++;
  }

  const byCategory: CategoryCount[] = categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    color: cat.color,
    count: perCategory.get(cat.id) ?? 0,
  }));
  const uncategorized = perCategory.get(null) ?? 0;
  if (uncategorized > 0) byCategory.push({ id: null, name: 'Uncategorized', color: null, count: uncategorized });
  byCategory.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const recent: NoteSummary[] = editedRows
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5)
    .map((r) => ({
      id: r.id,
      title: r.title,
      excerpt: excerpt(r.text),
      pinned: r.pinned,
      categoryId: r.categoryId,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

  return {
    from,
    to,
    days,
    totalNotes: rows.length,
    firstNoteDay: Number.isFinite(firstMs) ? localDay(new Date(firstMs)) : null,
    created,
    createdPrev,
    edited,
    words,
    withCode,
    categories: categories.length,
    categoriesUsed: byCategory.filter((x) => x.id !== null && x.count > 0).length,
    granularity,
    createdSeries,
    byCategory,
    recent,
    generatedAt: now.toISOString(),
  };
}
