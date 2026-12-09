import { computeStats, countWords, localDay, type StatsNoteRow } from '@shared/stats';
import { formatCount, niceTicks, parseLocalDay } from './chart-utils';

const NOW = new Date(2026, 11, 9, 15, 0, 0); // Dec 9, 2026, 3 pm local
const daysAgo = (d: number, hour = 10) => new Date(2026, 11, 9 - d, hour).toISOString();

const row = (id: number, over: Partial<StatsNoteRow> = {}): StatsNoteRow => ({
  id,
  title: `Note ${id}`,
  text: 'one two three',
  hasCode: false,
  pinned: false,
  categoryId: null,
  createdAt: daysAgo(0),
  updatedAt: daysAgo(0),
  ...over,
});

describe('computeStats (shared/stats.ts)', () => {
  const cats = [
    { id: 1, name: 'Docker', color: 'sky' as const },
    { id: 2, name: 'Java', color: 'clay' as const },
    { id: 3, name: 'Empty', color: 'sage' as const },
  ];
  const rows = [
    row(1, { categoryId: 1, hasCode: true, pinned: true, createdAt: daysAgo(0), updatedAt: daysAgo(0) }),
    row(2, { categoryId: 1, createdAt: daysAgo(3), updatedAt: daysAgo(1) }),
    row(3, { categoryId: 2, createdAt: daysAgo(10), updatedAt: daysAgo(10), text: '' }),
    row(4, { createdAt: daysAgo(40), updatedAt: daysAgo(2) }), // older than the 30-day window
  ];
  const s = computeStats(rows, cats, NOW, 30);

  it('counts totals, pinned, code and words', () => {
    expect(s.total).toBe(4);
    expect(s.pinned).toBe(1);
    expect(s.withCode).toBe(1);
    expect(s.words).toBe(9); // 3 notes × 3 words, one empty
    expect(s.categories).toBe(3);
    expect(s.uncategorized).toBe(1);
  });

  it('counts this week vs the week before, and edits this week', () => {
    expect(s.createdLast7).toBe(2);
    expect(s.createdPrev7).toBe(1);
    expect(s.editedLast7).toBe(3);
  });

  it('builds 30 zero-filled local days ending today', () => {
    expect(s.createdByDay.length).toBe(30);
    expect(s.createdByDay[29]).toEqual({ date: '2026-12-09', count: 1 });
    expect(s.createdByDay[26]).toEqual({ date: '2026-12-06', count: 1 });
    expect(s.createdByDay.reduce((a, d) => a + d.count, 0)).toBe(3); // the 40-day-old note is outside
  });

  it('ranks categories largest first, keeps empty ones, adds Uncategorized', () => {
    expect(s.byCategory.map((c) => `${c.name}:${c.count}`)).toEqual([
      'Docker:2',
      'Java:1',
      'Uncategorized:1',
      'Empty:0',
    ]);
  });

  it('lists the most recently edited notes first', () => {
    expect(s.recent.map((n) => n.id)).toEqual([1, 2, 4, 3]);
  });

  it('handles an empty database', () => {
    const e = computeStats([], [], NOW);
    expect(e.total).toBe(0);
    expect(e.byCategory).toEqual([]);
    expect(e.createdByDay.every((d) => d.count === 0)).toBeTrue();
  });
});

describe('chart utils', () => {
  it('makes clean integer ticks', () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(130)).toEqual([0, 50, 100, 150]);
  });

  it('formats counts in full under 10,000 and compact above', () => {
    expect(formatCount(1284)).toBe((1284).toLocaleString());
    expect(formatCount(12900)).toMatch(/12[.,]9\s?K/i);
  });

  it('parses and formats local days without a UTC shift', () => {
    expect(localDay(parseLocalDay('2026-03-01'))).toBe('2026-03-01');
    expect(countWords('  a  b\nc ')).toBe(3);
  });
});
