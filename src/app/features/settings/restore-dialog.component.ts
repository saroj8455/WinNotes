import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatRadioModule } from '@angular/material/radio';
import type { RemoteBackup } from '@shared/contracts';
import { formatBytes, formatWhen } from '@core/utils/format';
import { PaperclipComponent } from '../../shared/components/paperclip.component';

/** Pick one Google Drive backup to restore (newest first, newest preselected). Closes with the backup or undefined. */
@Component({
  selector: 'app-restore-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, MatRadioModule, PaperclipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-paperclip />
    <h2 mat-dialog-title class="d-flex align-items-center gap-2">
      <mat-icon aria-hidden="true" style="color: var(--wn-accent)">settings_backup_restore</mat-icon>
      Restore from Google Drive
    </h2>
    <mat-dialog-content>
      <p id="restore-hint" class="mt-0 mb-2">Choose the backup to restore. The newest is selected.</p>
      <mat-radio-group class="backups d-flex flex-column" aria-describedby="restore-hint" [value]="picked()" (change)="picked.set($event.value)">
        @for (b of data; track b.id; let first = $first) {
          <mat-radio-button class="backup" [value]="b">
            <span class="d-flex flex-column">
              <span class="when">
                {{ when(b.createdAt) }}
                @if (first) { <span class="tag">latest</span> }
              </span>
              <span class="meta">
                {{ b.noteCount === null ? '' : b.noteCount + ' notes · ' }}{{ b.device ? b.device + ' · ' : '' }}{{ bytes(b.sizeBytes) }}
                @if (b.encrypted) { · <mat-icon class="lock" aria-hidden="true">lock</mat-icon> encrypted }
              </span>
            </span>
          </mat-radio-button>
        }
      </mat-radio-group>
    </mat-dialog-content>
    <mat-dialog-actions align="end" class="pb-3 px-4 gap-2">
      <button mat-stroked-button class="wn-btn-cancel" mat-dialog-close>Cancel</button>
      <button mat-flat-button color="primary" class="wn-btn-confirm" [disabled]="!picked()" [mat-dialog-close]="picked()">
        Restore…
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .backups { max-height: 46vh; overflow: auto; gap: 2px; }
    .backup { padding: 4px 0; border-bottom: 1px solid var(--wn-line); }
    .when { font-weight: 600; color: var(--wn-ink); }
    .meta { font-size: 13px; color: var(--wn-ink-muted); display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
    .lock { font-size: 15px; width: 15px; height: 15px; }
    .tag { margin-left: 6px; font-size: 12px; font-weight: 600; padding: 1px 8px; border-radius: 10px;
           background: var(--wn-accent-soft); color: var(--wn-ink); }
  `,
})
export class RestoreDialogComponent {
  readonly data = inject<RemoteBackup[]>(MAT_DIALOG_DATA);
  readonly picked = signal<RemoteBackup | undefined>(this.data[0]);
  readonly when = formatWhen;
  readonly bytes = formatBytes;
}
