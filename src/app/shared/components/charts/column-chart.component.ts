import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';
import { niceTicks } from './chart-utils';

export interface ColumnDatum {
  /** Axis label (shown for some columns only). */
  short: string;
  /** Full label for the tooltip, e.g. "Tue, Dec 2". */
  label: string;
  value: number;
}

const HEIGHT = 280;
const M = { top: 22, right: 8, bottom: 28, left: 36 };
const MAX_BAR = 24; // dataviz: columns ≤ 24px, the rest of the slot is air
const R = 4; // rounded data-end, square at the baseline

/**
 * Single-series column chart (SVG, no chart library; CSP-safe).
 * - Marks: one hue (--wn-chart-mark), 4px rounded caps, hairline grid, one baseline.
 * - Labels: y ticks + every `labelEvery`-th x label (counted from the last column); the max column is direct-labelled.
 * - Hover: each day's full-height slot is the hit target and carries a Material tooltip (value first).
 * Callers provide a table view for keyboard / screen-reader access to every value.
 */
@Component({
  selector: 'app-column-chart',
  standalone: true,
  imports: [MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      class="chart"
      [attr.width]="width()"
      [attr.height]="height"
      role="img"
      [attr.aria-label]="ariaLabel()"
    >
      <!-- grid + y ticks -->
      @for (t of geo().ticks; track t.value) {
        <line class="grid" [attr.x1]="m.left" [attr.x2]="width() - m.right" [attr.y1]="t.y" [attr.y2]="t.y" />
        <text class="tick" [attr.x]="m.left - 8" [attr.y]="t.y" text-anchor="end" dominant-baseline="middle">
          {{ t.value }}
        </text>
      }
      <!-- columns -->
      @for (c of geo().cols; track $index) {
        <g class="col" [class.hover]="hovered() === $index">
          @if (c.h > 0) {
            <path class="mark" [attr.d]="c.path" />
          }
          @if (c.isMax && c.h > 0) {
            <text class="cap" [attr.x]="c.cx" [attr.y]="c.top - 6" text-anchor="middle">{{ c.value }}</text>
          }
          @if (c.showLabel) {
            <text class="tick" [attr.x]="c.cx" [attr.y]="height - 8" text-anchor="middle">{{ c.short }}</text>
          }
          <rect
            class="hit"
            [attr.x]="c.slotX"
            [attr.y]="m.top"
            [attr.width]="c.slotW"
            [attr.height]="plotH"
            [matTooltip]="c.tip"
            matTooltipClass="wn-note-tooltip"
            matTooltipPosition="above"
            (mouseenter)="hovered.set($index)"
            (mouseleave)="hovered.set(-1)"
          />
        </g>
      }
      <line class="baseline" [attr.x1]="m.left" [attr.x2]="width() - m.right" [attr.y1]="baseY" [attr.y2]="baseY" />
    </svg>
  `,
  styles: `
    :host { display: block; width: 100%; }
    .chart { display: block; overflow: visible; font-family: var(--wn-font-ui); }
    .grid { stroke: var(--wn-chart-grid); stroke-width: 1; shape-rendering: crispEdges; }
    .baseline { stroke: var(--wn-ink-muted); stroke-width: 1; shape-rendering: crispEdges; opacity: 0.6; }
    .tick { fill: var(--wn-ink-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
    .cap { fill: var(--wn-ink); font-size: 13px; font-weight: 600; }
    .mark { fill: var(--wn-chart-mark); transition: fill 0.12s ease; }
    .col.hover .mark { fill: var(--wn-chart-mark-hover); }
    .hit { fill: transparent; cursor: default; }
  `,
})
export class ColumnChartComponent implements OnInit, OnDestroy {
  readonly data = input.required<ColumnDatum[]>();
  /** e.g. ['note', 'notes'] for the tooltip text. */
  readonly unit = input<[string, string]>(['note', 'notes']);
  readonly tipSuffix = input('');
  readonly labelEvery = input(7);
  readonly ariaLabel = input('Column chart');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly zone = inject(NgZone);
  private observer?: ResizeObserver;

  readonly m = M;
  readonly height = HEIGHT;
  readonly plotH = HEIGHT - M.top - M.bottom;
  readonly baseY = HEIGHT - M.bottom;
  readonly width = signal(600);
  readonly hovered = signal(-1);

  readonly geo = computed(() => {
    const data = this.data();
    const w = this.width();
    const plotW = Math.max(10, w - M.left - M.right);
    const max = Math.max(0, ...data.map((d) => d.value));
    // Axis reaches at least 4 so a few single-note days don't fill the whole plot.
    const ticks = niceTicks(Math.max(max, 4), 4);
    const top = ticks[ticks.length - 1] || 1;
    const y = (v: number) => this.baseY - (v / top) * this.plotH;
    const slotW = plotW / Math.max(1, data.length);
    const barW = Math.max(2, Math.min(MAX_BAR, slotW - 4)); // ≥ 2px air between columns
    const [one, many] = this.unit();
    const n = data.length;
    const maxIndex = max > 0 ? data.map((d) => d.value).lastIndexOf(max) : -1;
    const cols = data.map((d, i) => {
      const slotX = M.left + i * slotW;
      const cx = slotX + slotW / 2;
      // Non-zero days stay visible (≥ 2px) next to a much taller column.
      const h = d.value > 0 ? Math.max(2, this.baseY - y(d.value)) : 0;
      const x0 = cx - barW / 2;
      const r = Math.min(R, h, barW / 2);
      const topY = this.baseY - h;
      const path =
        `M${x0},${this.baseY} V${topY + r} Q${x0},${topY} ${x0 + r},${topY} ` +
        `H${x0 + barW - r} Q${x0 + barW},${topY} ${x0 + barW},${topY + r} V${this.baseY} Z`;
      return {
        value: d.value,
        short: d.short,
        cx,
        h,
        top: topY,
        path,
        slotX,
        slotW,
        isMax: i === maxIndex,
        showLabel: (n - 1 - i) % this.labelEvery() === 0,
        tip: `${d.value} ${d.value === 1 ? one : many}${this.tipSuffix()}\n${d.label}`,
      };
    });
    return { ticks: ticks.map((v) => ({ value: v, y: y(v) })), cols };
  });

  ngOnInit(): void {
    const el = this.host.nativeElement;
    this.width.set(el.clientWidth || 600);
    this.observer = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width);
      if (w > 0 && w !== this.width()) this.zone.run(() => this.width.set(w));
    });
    this.observer.observe(el);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
