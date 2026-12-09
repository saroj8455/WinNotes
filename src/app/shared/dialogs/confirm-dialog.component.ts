import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { PaperclipComponent } from '../components/paperclip.component';

export interface ConfirmDialogData {
  title: string;
  message: string;
  /** Optional second paragraph, e.g. "You have unsaved changes". */
  detail?: string;
  confirmText?: string;
  cancelText?: string;
  /** Destructive action: red confirm button, and focus starts on Cancel. */
  danger?: boolean;
  icon?: string;
}

/** Yes/No confirmation. Resolves true only when the confirm button is clicked. */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, PaperclipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-paperclip [accent]="!!data.danger" />
    <h2 mat-dialog-title class="d-flex align-items-center gap-2">
      <mat-icon aria-hidden="true" [style.color]="data.danger ? 'var(--wn-danger)' : 'var(--wn-accent)'">
        {{ data.icon ?? (data.danger ? 'delete_forever' : 'help') }}
      </mat-icon>
      {{ data.title }}
    </h2>
    <mat-dialog-content>
      <p class="m-0">{{ data.message }}</p>
      @if (data.detail) {
        <p class="mt-2 mb-0 fw-semibold" style="color: var(--wn-danger)">{{ data.detail }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end" class="pb-3 px-4 gap-2">
      <!-- Initial focus is set by DialogService (autoFocus selector): Cancel for danger, else Confirm -->
      <button mat-stroked-button class="wn-btn-cancel" [mat-dialog-close]="false">
        {{ data.cancelText ?? 'Cancel' }}
      </button>
      <button mat-flat-button class="wn-btn-confirm" [color]="data.danger ? 'warn' : 'primary'" [mat-dialog-close]="true">
        {{ data.confirmText ?? 'OK' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmDialogComponent {
  readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
