import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import type { BackupResult, RemoteBackup, SyncSettings, SyncSettingsUpdate, SyncTestResult } from '@shared/contracts';
import { firstValueFrom } from 'rxjs';
import { RestoreDialogComponent } from '../../features/settings/restore-dialog.component';
import { DialogService } from '../../shared/dialogs/dialog.service';
import { toUserMessage } from '../utils/errors';
import { formatWhen } from '../utils/format';
import { ElectronApiService } from './electron-api.service';
import { LoadingService } from './loading.service';
import { NotesStore } from './notes.store';
import { UiActionService } from './ui-action.service';

/**
 * Google Drive backup + restore (docs/google-sync.md).
 * The network calls run in the main process; this service only drives the UI flows.
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly router = inject(Router);
  private readonly platform = inject(ElectronApiService);
  private readonly api = this.platform.api;
  private readonly ui = inject(UiActionService);
  private readonly dialogs = inject(DialogService);
  private readonly dialog = inject(MatDialog);
  private readonly loading = inject(LoadingService);
  private readonly notes = inject(NotesStore);

  readonly settings = signal<SyncSettings | null>(null);
  readonly configured = computed(() => !!this.settings()?.configured);
  /** Links shown after a successful "Test connection". */
  readonly lastTest = signal<SyncTestResult | null>(null);

  async load(): Promise<SyncSettings> {
    const s = await this.api.sync.getSettings();
    this.settings.set(s);
    return s;
  }

  /** Throws on invalid input; callers wrap it in UiActionService.run(). */
  async save(update: SyncSettingsUpdate): Promise<SyncSettings> {
    const s = await this.api.sync.saveSettings(update);
    this.settings.set(s);
    this.lastTest.set(null);
    return s;
  }

  async test(): Promise<void> {
    await this.ui.run(
      async () => {
        const t = await this.api.sync.test();
        this.lastTest.set(t); // links show behind the success dialog
        return t;
      },
      {
      busy: 'Connecting to your Apps Script…',
      errorTitle: 'Connection failed',
      success: (t) => ({
        title: 'Connected',
        message: `Your Apps Script answered. Backups go to the Google Drive folder "WinNotes Backups" (${t.backups} there now).`,
      }),
      },
    );
  }

  async backupNow(): Promise<BackupResult | undefined> {
    const r = await this.ui.run(() => this.api.sync.backup(), {
      busy: 'Backing up to Google Drive…',
      errorTitle: "Couldn't back up",
      success: (b) => ({
        title: 'Backup complete',
        message: `${b.noteCount} notes and ${b.categoryCount} categories were saved to Google Drive as ${b.fileName}${
          b.encrypted ? ' (encrypted)' : ''
        }.`,
      }),
    });
    await this.load().catch(() => undefined);
    return r;
  }

  /** List → pick → confirm (danger) → restore → refresh the stores. */
  async restore(): Promise<void> {
    const backups = await this.ui.run(() => this.api.sync.list(), {
      busy: 'Loading backups from Google Drive…',
      errorTitle: "Couldn't load the backups",
    });
    if (!backups) return;
    if (!backups.length) {
      await this.dialogs.info('No backups yet', 'There is nothing to restore. Use "Back up now" first.');
      return;
    }

    const ref = this.dialog.open<RestoreDialogComponent, RemoteBackup[], RemoteBackup | undefined>(RestoreDialogComponent, {
      data: backups,
      width: '560px',
      maxWidth: '94vw',
      panelClass: 'wn-dialog-panel',
      autoFocus: '.wn-btn-confirm',
      restoreFocus: true,
    });
    const picked = await firstValueFrom(ref.afterClosed());
    if (!picked) return;

    const ok = await this.dialogs.confirm({
      title: 'Replace all notes?',
      message: `Every note and category on this ${this.platform.isMobile ? 'phone' : 'computer'} will be replaced by the backup from ${formatWhen(picked.createdAt)}${
        picked.noteCount !== null ? ` (${picked.noteCount} notes)` : ''
      }. ${
        this.platform.isMobile
          ? 'Changes made on this phone that are not backed up will be lost.'
          : 'A safety copy of your current notes is saved on this computer first.'
      }`,
      confirmText: 'Restore',
      cancelText: 'Cancel',
      icon: 'settings_backup_restore',
      danger: true,
    });
    if (!ok) return;

    const done = await this.ui.run(
      async () => {
        const r = await this.api.sync.restore(picked.id);
        this.notes.selected.set(null);
        this.notes.unsavedTitle.set(null);
        await this.notes.refresh();
        return r;
      },
      {
        busy: 'Restoring notes…',
        errorTitle: "Couldn't restore",
        success: (r) => ({
          title: 'Notes restored',
          message: `${r.noteCount} notes and ${r.categoryCount} categories were restored from ${r.backupName}.${
            r.safetyCopy ? ` Your previous notes were saved to ${r.safetyCopy}.` : ''
          }`,
        }),
      },
    );
    if (done && this.platform.isMobile) await this.router.navigateByUrl('/notes'); // show what was fetched
  }

  /**
   * Called after the user confirmed closing. Backs up when it is on and something changed.
   * Resolves false when the backup failed and the user chose to stay.
   */
  async beforeClose(): Promise<boolean> {
    let s = this.settings();
    try {
      s = await this.load();
    } catch {
      /* use what we have */
    }
    if (!s?.configured || !s.autoSyncOnClose) return true;
    try {
      await this.loading.run(() => this.api.sync.backup({ onlyIfChanged: true }), 'Backing up to Google Drive…');
      return true;
    } catch (err) {
      return this.dialogs.confirm({
        title: 'Backup failed',
        message: 'Your notes could not be backed up to Google Drive. Close WinNotes anyway?',
        detail: toUserMessage(err),
        confirmText: 'Close anyway',
        cancelText: 'Stay open',
        icon: 'cloud_off',
        danger: true,
      });
    }
  }
}
