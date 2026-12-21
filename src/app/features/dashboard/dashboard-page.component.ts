import { DatePipe } from '@angular/common';
import { Component, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule, type MatDateRangePicker } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { CategoriesStore } from '@core/services/categories.store';
import { ElectronApiService } from '@core/services/electron-api.service';
import { NotesStore } from '@core/services/notes.store';
import { ViewportService } from '@core/services/viewport.service';
import { UiActionService } from '@core/services/ui-action.service';
import { toUserMessage } from '@core/utils/errors';
import type { CategoryCount, NoteStats, StatsGranularity, StatsQuery } from '@shared/contracts';
import { addDays, localDay, parseLocalDay } from '@shared/stats';
import { PaperclipComponent } from '../../shared/components/paperclip.component';
import { formatCount } from '../../shared/components/charts/chart-utils';
import { ColumnChartComponent, type ColumnDatum } from '../../shared/components/charts/column-chart.component';
import { DialogService } from '../../shared/dialogs/dialog.service';

/** Date-range presets. 'custom' = picked in the calendar. */
export type RangePreset = '7d' | '30d' | '90d' | 'year' | 'all' | 'custom';
const PRESET_KEY = 'winnotes.overview.range';
const PRESETS: RangePreset[] = ['7d', '30d', '90d', 'year', 'all'];

/**
 * Overview (landing page). One filter row (presets + Material date range picker) scopes every panel:
 * KPI tiles, "notes created per day/week/month", "notes created by category" and "recently edited".
 * Data: `notes:stats` with the range (aggregated in the main process by shared/stats.ts).
 * Chart rules follow docs/ui-guidelines.md → "Overview dashboard & charts".
 */
@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatTooltipModule,
    PaperclipComponent,
    ColumnChartComponent,
  ],
  providers: [provideNativeDateAdapter()],
  templateUrl: './dashboard-page.component.html',
  styleUrl: './dashboard-page.component.scss',
})
export class DashboardPageComponent implements OnInit {
  private readonly api = inject(ElectronApiService).api;
  private readonly ui = inject(UiActionService);
  private readonly dialogs = inject(DialogService);
  private readonly router = inject(Router);
  private readonly notes = inject(NotesStore);
  readonly categories = inject(CategoriesStore);
  readonly vp = inject(ViewportService);
  @ViewChild('picker') private picker?: MatDateRangePicker<Date>;

  readonly stats = signal<NoteStats | null>(null);
  /** Inline refresh after a filter change: panels keep their frame, dimmed (no blocking loader). */
  readonly refreshing = signal(false);
  readonly activityTable = signal(false);
  readonly categoryTable = signal(false);

  readonly preset = signal<RangePreset>(this.savedPreset());
  readonly today = parseLocalDay(localDay(new Date()));
  readonly range = new FormGroup({
    start: new FormControl<Date | null>(null),
    end: new FormControl<Date | null>(null),
  });

  readonly fmt = formatCount;

  readonly rangeText = computed(() => {
    const s = this.stats();
    if (!s) return '';
    const a = parseLocalDay(s.from);
    const b = parseLocalDay(s.to);
    const sameYear = a.getFullYear() === b.getFullYear();
    const fa = a.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
    const fb = b.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    return s.from === s.to ? fb : `${fa} – ${fb}`;
  });

  readonly delta = computed(() => {
    const s = this.stats();
    return s ? s.created - s.createdPrev : 0;
  });
  readonly avgWords = computed(() => {
    const s = this.stats();
    return s?.created ? Math.round(s.words / s.created) : 0;
  });

  readonly granularityWord = computed(() => ({ day: 'day', week: 'week', month: 'month' })[this.stats()?.granularity ?? 'day']);

  readonly activity = computed<ColumnDatum[]>(() => {
    const s = this.stats();
    if (!s) return [];
    return s.createdSeries.map((b) => ({ value: b.count, ...this.bucketLabels(b.start, s.granularity) }));
  });
  readonly labelEvery = computed(() => {
    const s = this.stats();
    const n = s?.createdSeries.length ?? 0;
    if (!s || n <= 8) return 1;
    if (s.granularity === 'day') return n <= 31 ? 7 : 14;
    if (s.granularity === 'week') return n <= 26 ? 4 : 8;
    return n <= 24 ? 3 : 12;
  });
  readonly activitySummary = computed(() => {
    const data = this.activity();
    const s = this.stats();
    if (!data.length || !s) return 'No data';
    const peak = data.reduce((a, b) => (b.value > a.value ? b : a));
    return `Notes created per ${this.granularityWord()}, ${this.rangeText()}: ${s.created} in total` +
      (peak.value ? `, most in ${peak.label} (${peak.value})` : '') + '. Use "Show table" for every value.';
  });

  readonly categoryRows = computed(() => {
    const rows = this.stats()?.byCategory ?? [];
    const max = Math.max(1, ...rows.map((r) => r.count));
    return rows.map((r) => ({ ...r, pct: (r.count / max) * 100 }));
  });

  ngOnInit(): void {
    void this.ui.run(() => this.load(this.queryForPreset(this.preset())), {
      busy: 'Loading your overview…',
      errorTitle: "Couldn't load the overview",
    });
  }

  // ── Range ───────────────────────────────

  private savedPreset(): RangePreset {
    const v = localStorage.getItem(PRESET_KEY) as RangePreset | null;
    return v && PRESETS.includes(v) ? v : '30d';
  }

  /** Range for a preset, ending today. "All time" starts at the oldest note. */
  queryForPreset(p: RangePreset): StatsQuery {
    const to = parseLocalDay(localDay(new Date()));
    let from: Date;
    switch (p) {
      case '7d': from = addDays(to, -6); break;
      case '90d': from = addDays(to, -89); break;
      case 'year': from = new Date(to.getFullYear(), 0, 1); break;
      case 'all': {
        const first = this.stats()?.firstNoteDay;
        from = first ? parseLocalDay(first) : to;
        if (from > to) from = to;
        break;
      }
      default: from = addDays(to, -29);
    }
    return { from: localDay(from), to: localDay(to) };
  }

  private async load(query: StatsQuery): Promise<void> {
    let s = await this.api.notes.stats(query);
    // "All time" needs the oldest note's day, which only a first answer tells us.
    if (this.preset() === 'all' && s.firstNoteDay && s.firstNoteDay < s.from) {
      s = await this.api.notes.stats({ from: s.firstNoteDay, to: s.to });
    }
    this.stats.set(s);
    this.range.setValue({ start: parseLocalDay(s.from), end: parseLocalDay(s.to) }, { emitEvent: false });
  }

  /** Filter changes refresh inline; errors still get a dialog. */
  private async reload(query: StatsQuery): Promise<void> {
    this.refreshing.set(true);
    try {
      await this.load(query);
    } catch (err) {
      await this.dialogs.error("Couldn't load the overview", toUserMessage(err));
    } finally {
      this.refreshing.set(false);
    }
  }

  usePreset(p: RangePreset): void {
    if (p === 'custom') return;
    this.preset.set(p);
    localStorage.setItem(PRESET_KEY, p);
    void this.reload(this.queryForPreset(p));
  }

  /**
   * Typed dates apply on change; calendar picks apply when the calendar closes
   * (while it is open the first click only sets the start, and the range is incomplete).
   */
  onDateChange(): void {
    if (this.picker?.opened) return;
    const { start, end } = this.range.value;
    if (!start || !end || this.range.invalid || end < start) return;
    const query = { from: localDay(start), to: localDay(end) };
    const s = this.stats();
    if (s && s.from === query.from && s.to === query.to) return;
    this.preset.set('custom');
    void this.reload(query);
  }

  async refresh(): Promise<void> {
    const s = this.stats();
    const query = this.preset() === 'custom' && s ? { from: s.from, to: s.to } : this.queryForPreset(this.preset());
    await this.ui.run(() => this.load(query), { busy: 'Refreshing…', errorTitle: "Couldn't refresh the overview" });
  }

  private bucketLabels(start: string, g: StatsGranularity): { short: string; label: string } {
    const d = parseLocalDay(start);
    if (g === 'month') {
      return {
        short: d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
        label: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      };
    }
    const short = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const full = d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    return g === 'week' ? { short, label: `Week of ${full}` } : { short, label: full };
  }

  // ── Helpers / navigation ────────────────

  pct(part: number, whole: number): number {
    return whole ? Math.round((part / whole) * 100) : 0;
  }

  categoryName(id: number | null): string {
    return this.categories.get(id)?.name ?? 'Uncategorized';
  }

  categoryColor(id: number | null): string {
    return this.categories.get(id)?.color ?? 'none';
  }

  /** Opens the Notes page filtered to a category (null = Uncategorized). */
  async showCategory(row: CategoryCount): Promise<void> {
    this.notes.category.set(row.id ?? 'none');
    this.notes.search.set('');
    await this.router.navigateByUrl('/notes');
  }

  async openNote(id: number): Promise<void> {
    this.notes.category.set('all');
    this.notes.search.set('');
    if (!(await this.router.navigateByUrl('/notes'))) return;
    try {
      await this.notes.open(id);
    } catch (err) {
      await this.dialogs.error("Couldn't open the note", toUserMessage(err));
    }
  }

  async newNote(): Promise<void> {
    this.notes.category.set('all');
    this.notes.search.set('');
    if (!(await this.router.navigateByUrl('/notes'))) return;
    await this.ui.run(() => this.notes.create({ title: 'Untitled note' }), {
      busy: 'Creating note…',
      success: { title: 'Note created', message: 'A fresh sheet is ready. Give it a title and start writing.' },
      errorTitle: "Couldn't create the note",
    });
  }
}
