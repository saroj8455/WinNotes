import {
  bucketStart,
  checkStatsQuery,
  computeStats,
  countWords,
  granularityFor,
  localDay,
  parseLocalDay,
  type StatsNoteRow,
} from '@shared/stats';
import { formatCount, niceTicks } from './chart-utils';

const NOW = new Date(2026, 11, 9, 15, 0, 0); // Wed Dec 9, 2026, 3 pm local
const daysAgo = (d: number, hour = 10) => new Date(2026, 11, 9 - d, hour).toISOString();
const range = (fromDaysAgo: number, toDaysAgo = 0) => ({
  from: localDay(new Date(2026, 11, 9 - fromDaysAgo)),
  to: localDay(new Date(2026, 11, 9 - toDaysAgo)),
});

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
    row(4, { createdAt: daysAgo(40), updatedAt: daysAgo(2) }),
  ];

  it('scopes counts to the 7-day period and compares with the 7 days before', () => {
    const s = computeStats(rows, cats, range(6), NOW);
    expect(s.days).toBe(7);
    expect(s.totalNotes).toBe(4);
    expect(s.created).toBe(2); // notes 1 and 2
    expect(s.createdPrev).toBe(1); // note 3 (10 days ago)
    expect(s.edited).toBe(3); // last edits of 1, 2, 4
    expect(s.words).toBe(6);
    expect(s.withCode).toBe(1);
    expect(s.categoriesUsed).toBe(1);
    expect(s.firstNoteDay).toBe(localDay(new Date(2026, 11, 9 - 40)));
  });

  it('uses daily buckets covering the range, zero-filled', () => {
    const s = computeStats(rows, cats, range(29), NOW);
    expect(s.granularity).toBe('day');
    expect(s.createdSeries.length).toBe(30);
    expect(s.createdSeries[29]).toEqual({ start: '2026-12-09', count: 1 });
    expect(s.createdSeries.reduce((a, b) => a + b.count, 0)).toBe(3); // the 40-day-old note is outside
  });

  it('ranks categories by notes created in the period, adds Uncategorized only when used', () => {
    const s = computeStats(rows, cats, range(29), NOW);
    expect(s.byCategory.map((c) => `${c.name}:${c.count}`)).toEqual(['Docker:2', 'Java:1', 'Empty:0']);
    const all = computeStats(rows, cats, range(60), NOW);
    expect(all.byCategory.map((c) => c.name)).toContain('Uncategorized');
  });

  it('lists notes last edited in the period, newest first', () => {
    expect(computeStats(rows, cats, range(6), NOW).recent.map((n) => n.id)).toEqual([1, 2, 4]);
    expect(computeStats(rows, cats, range(30, 20), NOW).recent).toEqual([]);
  });

  it('uses week buckets (Mondays) for ranges up to 2 years and months beyond', () => {
    const weeks = computeStats(rows, cats, range(179), NOW);
    expect(weeks.granularity).toBe('week');
    expect(weeks.createdSeries.every((b) => parseLocalDay(b.start).getDay() === 1)).toBeTrue();
    expect(weeks.createdSeries.reduce((a, b) => a + b.count, 0)).toBe(4);
    const months = computeStats(rows, cats, { from: '2020-01-01', to: '2026-12-09' }, NOW);
    expect(months.granularity).toBe('month');
    expect(months.createdSeries[0].start).toBe('2020-01-01');
    expect(months.createdSeries.length).toBe(84);
  });

  it('handles an empty database', () => {
    const e = computeStats([], [], range(29), NOW);
    expect(e.created).toBe(0);
    expect(e.firstNoteDay).toBeNull();
    expect(e.createdSeries.every((d) => d.count === 0)).toBeTrue();
  });
});

describe('stats helpers', () => {
  it('validates date ranges', () => {
    expect(checkStatsQuery({ from: '2026-12-01', to: '2026-12-09' })).toEqual({ from: '2026-12-01', to: '2026-12-09' });
    expect(() => checkStatsQuery({ from: '2026-12-10', to: '2026-12-09' })).toThrowError(/start date/);
    expect(() => checkStatsQuery({ from: '2026-02-30', to: '2026-03-01' })).toThrowError(/Invalid/);
    expect(() => checkStatsQuery({ from: 'yesterday', to: '2026-03-01' })).toThrowError(/Invalid/);
    expect(() => checkStatsQuery(null)).toThrowError(/Invalid/);
  });

  it('picks the bucket size from the range length', () => {
    expect(granularityFor(30)).toBe('day');
    expect(granularityFor(92)).toBe('day');
    expect(granularityFor(365)).toBe('week');
    expect(granularityFor(1000)).toBe('month');
  });

  it('starts weeks on Monday', () => {
    expect(localDay(bucketStart(new Date(2026, 11, 9), 'week'))).toBe('2026-12-07'); // Wed -> Mon
    expect(localDay(bucketStart(new Date(2026, 11, 13), 'week'))).toBe('2026-12-07'); // Sun -> Mon
  });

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
