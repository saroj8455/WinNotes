import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { CategoriesStore } from '@core/services/categories.store';
import { ElectronApiService } from '@core/services/electron-api.service';
import { NotesStore } from '@core/services/notes.store';
import { UiActionService } from '@core/services/ui-action.service';
import { toUserMessage } from '@core/utils/errors';
import type { CategoryCount, NoteStats } from '@shared/contracts';
import { PaperclipComponent } from '../../shared/components/paperclip.component';
import { formatCount, parseLocalDay } from '../../shared/components/charts/chart-utils';
import { ColumnChartComponent, type ColumnDatum } from '../../shared/components/charts/column-chart.component';
import { DialogService } from '../../shared/dialogs/dialog.service';

/**
 * Overview (landing page): KPI tiles, "notes created per day" column chart, ranked "notes by category" bars,
 * recently edited notes. Data: one `notes:stats` call (aggregated in the main process by shared/stats.ts).
 * Chart rules follow docs/ui-guidelines.md → "Charts".
 */
@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [DatePipe, MatButtonModule, MatIconModule, MatTooltipModule, PaperclipComponent, ColumnChartComponent],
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

  readonly stats = signal<NoteStats | null>(null);
  readonly activityTable = signal(false);
  readonly categoryTable = signal(false);

  readonly fmt = formatCount;

  /** Weekly change in created notes (this 7 days vs the 7 before). */
  readonly weekDelta = computed(() => {
    const s = this.stats();
    return s ? s.createdLast7 - s.createdPrev7 : 0;
  });

  readonly avgWords = computed(() => {
    const s = this.stats();
    return s?.total ? Math.round(s.words / s.total) : 0;
  });

  readonly activity = computed<ColumnDatum[]>(() =>
    (this.stats()?.createdByDay ?? []).map((d) => {
      const date = parseLocalDay(d.date);
      return {
        value: d.count,
        short: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        label: date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
      };
    }),
  );
  readonly activityTotal = computed(() => this.activity().reduce((sum, d) => sum + d.value, 0));
  readonly activitySummary = computed(() => {
    const data = this.activity();
    if (!data.length) return 'No data';
    const peak = data.reduce((a, b) => (b.value > a.value ? b : a));
    return `Notes created per day over the last ${data.length} days: ${this.activityTotal()} in total` +
      (peak.value ? `, most on ${peak.label} (${peak.value})` : '') + '. Use "Show table" for every value.';
  });

  readonly categoryRows = computed(() => {
    const rows = this.stats()?.byCategory ?? [];
    const max = Math.max(1, ...rows.map((r) => r.count));
    return rows.map((r) => ({ ...r, pct: (r.count / max) * 100 }));
  });
  readonly usedCategories = computed(() => (this.stats()?.byCategory ?? []).filter((c) => c.id !== null && c.count > 0).length);

  ngOnInit(): void {
    void this.ui.run(() => this.load(), { busy: 'Loading your overview…', errorTitle: "Couldn't load the overview" });
  }

  private async load(): Promise<void> {
    this.stats.set(await this.api.notes.stats());
  }

  async refresh(): Promise<void> {
    await this.ui.run(() => this.load(), { busy: 'Refreshing…', errorTitle: "Couldn't refresh the overview" });
  }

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
