/**
 * Overview dashboard aggregation: a PURE function with no imports except types, so the
 * main process (electron/db/notes.repository.ts), the browser mock and unit tests share it.
 * Do NOT import this from electron/preload.ts (the sandboxed preload can only import 'electron').
 */
import type { CategoryColor, CategoryCount, DayCount, NoteStats, NoteSummary } from './contracts';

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

const DAY_MS = 86_400_000;

/** YYYY-MM-DD in the local time zone. */
export function localDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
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
  now: Date = new Date(),
  days = 30,
): NoteStats {
  const nowMs = now.getTime();
  const ageMs = (iso: string) => nowMs - new Date(iso).getTime();

  // Zero-filled day buckets, oldest -> newest (local calendar days).
  const createdByDay: DayCount[] = [];
  const index = new Map<string, DayCount>();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const bucket = { date: localDay(d), count: 0 };
    createdByDay.push(bucket);
    index.set(bucket.date, bucket);
  }

  const perCategory = new Map<number | null, number>();
  let pinned = 0;
  let withCode = 0;
  let words = 0;
  let createdLast7 = 0;
  let createdPrev7 = 0;
  let editedLast7 = 0;

  for (const r of rows) {
    if (r.pinned) pinned++;
    if (r.hasCode) withCode++;
    words += countWords(r.text);
    const created = ageMs(r.createdAt);
    if (created < 7 * DAY_MS) createdLast7++;
    else if (created < 14 * DAY_MS) createdPrev7++;
    if (ageMs(r.updatedAt) < 7 * DAY_MS) editedLast7++;
    const bucket = index.get(localDay(new Date(r.createdAt)));
    if (bucket) bucket.count++;
    perCategory.set(r.categoryId, (perCategory.get(r.categoryId) ?? 0) + 1);
  }

  const byCategory: CategoryCount[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    color: c.color,
    count: perCategory.get(c.id) ?? 0,
  }));
  const uncategorized = perCategory.get(null) ?? 0;
  if (uncategorized > 0) byCategory.push({ id: null, name: 'Uncategorized', color: null, count: uncategorized });
  byCategory.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const recent: NoteSummary[] = [...rows]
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
    total: rows.length,
    pinned,
    withCode,
    words,
    categories: categories.length,
    uncategorized,
    createdLast7,
    createdPrev7,
    editedLast7,
    createdByDay,
    byCategory,
    recent,
    generatedAt: now.toISOString(),
  };
}
