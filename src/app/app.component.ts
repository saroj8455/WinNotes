import { Component, DestroyRef, NgZone, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MobileShellService } from '@core/mobile/mobile-shell.service';
import { ElectronApiService } from '@core/services/electron-api.service';
import { LoadingService } from '@core/services/loading.service';
import { NotesStore } from '@core/services/notes.store';
import { SyncService } from '@core/services/sync.service';
import { ViewportService } from '@core/services/viewport.service';
import { LoadingOverlayComponent } from './shared/components/loading-overlay.component';
import { DialogService } from './shared/dialogs/dialog.service';

/**
 * Root: routed app + global blocking loader.
 * Also answers the main process' "close requested" event with a Yes/No dialog,
 * then (when set up) backs up to Google Drive before the window closes.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, LoadingOverlayComponent],
  template: `
    <!-- inert = no clicks and no keyboard focus while something is in progress -->
    <div class="h-100" [attr.inert]="loading.active() ? '' : null" [attr.aria-busy]="loading.active()">
      <router-outlet />
    </div>
    <app-loading-overlay />
  `,
})
export class AppComponent {
  readonly loading = inject(LoadingService);
  private readonly electron = inject(ElectronApiService);
  private readonly dialogs = inject(DialogService);
  private readonly notes = inject(NotesStore);
  private readonly sync = inject(SyncService);
  private readonly zone = inject(NgZone);
  private closeDialogOpen = false;

  constructor() {
    inject(ViewportService);
    inject(MobileShellService);
    // Callback arrives from the preload (outside Angular's zone).
    const off = this.electron.api.app.onCloseRequested(() => this.zone.run(() => void this.confirmClose()));
    inject(DestroyRef).onDestroy(off);
  }

  private async confirmClose(): Promise<void> {
    if (this.closeDialogOpen) return;
    this.closeDialogOpen = true;
    try {
      await this.loading.whenIdle(); // let a running save finish first
      const unsaved = this.notes.unsavedTitle();
      const yes = await this.dialogs.confirm({
        title: 'Close WinNotes?',
        message: 'Are you sure you want to close the application?',
        detail: unsaved ? `"${unsaved}" has unsaved changes that will be lost.` : undefined,
        confirmText: 'Yes',
        cancelText: 'No',
        icon: 'logout',
        danger: !!unsaved,
      });
      if (!yes) return;
      if (!(await this.sync.beforeClose())) return; // backup failed and the user chose to stay
      await this.electron.api.app.confirmClose();
    } finally {
      this.closeDialogOpen = false;
    }
  }
}
