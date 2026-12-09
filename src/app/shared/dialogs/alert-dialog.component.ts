import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { PaperclipComponent } from '../components/paperclip.component';

export type AlertKind = 'success' | 'error' | 'info' | 'warning';

export interface AlertDialogData {
  kind: AlertKind;
  title: string;
  message: string;
  okText?: string;
}

const ICONS: Record<AlertKind, string> = {
  success: 'check_circle',
  error: 'error',
  info: 'info',
  warning: 'warning',
};

/** Message dialog with a single OK button (success / error / info). Open via DialogService. */
@Component({
  selector: 'app-alert-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, PaperclipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-paperclip [accent]="data.kind === 'error'" />
    <h2 mat-dialog-title class="d-flex align-items-center gap-2">
      <mat-icon [style.color]="iconColor" aria-hidden="true">{{ icon }}</mat-icon>
      {{ data.title }}
    </h2>
    <mat-dialog-content>
      <p class="m-0">{{ data.message }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end" class="pb-3 px-4">
      <button mat-flat-button color="primary" class="wn-btn-ok" [mat-dialog-close]="true">
        {{ data.okText ?? 'OK' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class AlertDialogComponent {
  readonly data = inject<AlertDialogData>(MAT_DIALOG_DATA);
  readonly icon = ICONS[this.data.kind];
  readonly iconColor = {
    success: 'var(--wn-success)',
    error: 'var(--wn-danger)',
    info: 'var(--wn-accent)',
    warning: 'var(--wn-accent)',
  }[this.data.kind];
}
