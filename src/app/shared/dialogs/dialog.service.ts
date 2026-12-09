import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { AlertDialogComponent, type AlertDialogData } from './alert-dialog.component';
import { ConfirmDialogComponent, type ConfirmDialogData } from './confirm-dialog.component';
import { PromptDialogComponent, type PromptDialogData } from './prompt-dialog.component';

const PANEL = 'wn-dialog-panel';

/**
 * The only way the app shows messages and confirmations.
 * - success/error/info → AlertDialog (single OK button, role="alertdialog")
 * - confirm → ConfirmDialog (resolves true/false)
 * - prompt → PromptDialog (one text field; resolves text or null)
 */
@Injectable({ providedIn: 'root' })
export class DialogService {
  private readonly dialog = inject(MatDialog);

  success(title: string, message: string): Promise<void> {
    return this.alert({ kind: 'success', title, message });
  }

  error(title: string, message: string): Promise<void> {
    return this.alert({ kind: 'error', title, message });
  }

  info(title: string, message: string): Promise<void> {
    return this.alert({ kind: 'info', title, message });
  }

  async alert(data: AlertDialogData): Promise<void> {
    const ref = this.dialog.open(AlertDialogComponent, {
      data,
      width: '440px',
      maxWidth: '92vw',
      panelClass: PANEL,
      role: 'alertdialog',
      autoFocus: '.wn-btn-ok',
      restoreFocus: true,
    });
    await firstValueFrom(ref.afterClosed());
  }

  /** Text input dialog. Resolves the trimmed text, or null when cancelled. */
  async prompt(data: PromptDialogData): Promise<string | null> {
    const ref = this.dialog.open(PromptDialogComponent, {
      data,
      width: '440px',
      maxWidth: '92vw',
      panelClass: PANEL,
      role: 'dialog',
      autoFocus: '.wn-prompt-input',
      restoreFocus: true,
    });
    return (await firstValueFrom(ref.afterClosed())) ?? null;
  }

  async confirm(data: ConfirmDialogData): Promise<boolean> {
    const ref = this.dialog.open(ConfirmDialogComponent, {
      data,
      width: '460px',
      maxWidth: '92vw',
      panelClass: PANEL,
      role: 'alertdialog',
      // Destructive: start on the safe choice so Enter doesn't destroy anything.
      autoFocus: data.danger ? '.wn-btn-cancel' : '.wn-btn-confirm',
      restoreFocus: true,
    });
    return (await firstValueFrom(ref.afterClosed())) === true;
  }
}
