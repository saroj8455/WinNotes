import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** WinNotes mark: a sheet of lined paper with a folded corner and a terracotta paperclip. */
@Component({
  selector: 'app-logo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', style: 'display:inline-flex' },
  template: `
    <svg [attr.width]="size" [attr.height]="size" viewBox="0 0 64 64">
      <path d="M12 8h30l10 10v38H12z" fill="#FFFDF8" stroke="#1F1E1D" stroke-width="2.5" stroke-linejoin="round" />
      <path d="M42 8v10h10" fill="#E9E4D8" stroke="#1F1E1D" stroke-width="2.5" stroke-linejoin="round" />
      <path d="M19 28h26M19 36h26M19 44h18" stroke="#C9BFAE" stroke-width="2.5" stroke-linecap="round" />
      <path d="M20 14v-2" stroke="#E8A598" stroke-width="2" />
      <path
        d="M27 18V6.5a4 4 0 0 1 8 0V22a6 6 0 0 1-12 0V9"
        fill="none" stroke="#C96442" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"
      />
    </svg>
  `,
})
export class AppLogoComponent {
  @Input() size = 36;
}
