import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** Decorative paperclip (SVG). Purely visual: hidden from assistive tech. */
@Component({
  selector: 'app-paperclip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'wn-clip' },
  template: `
    <svg [attr.width]="size * 0.4" [attr.height]="size" viewBox="0 0 22 56" fill="none">
      <path
        d="M16 12 v30 a5 5 0 0 1 -10 0 V8 a7.5 7.5 0 0 1 15 0 v36 a10 10 0 0 1 -20 0 V16"
        [attr.stroke]="accent ? 'var(--wn-clip-accent)' : 'var(--wn-clip)'"
        stroke-width="2.2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `,
})
export class PaperclipComponent {
  /** Height in px. */
  @Input() size = 48;
  /** Terracotta clip (e.g. pinned notes). */
  @Input() accent = false;
}
