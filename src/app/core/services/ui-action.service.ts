import { Injectable, inject } from '@angular/core';
import { DialogService } from '../../shared/dialogs/dialog.service';
import { toUserMessage } from '../utils/errors';
import { LoadingService } from './loading.service';

export interface UiActionOptions<T> {
  /** Text under the spinner, e.g. "Saving note…". */
  busy: string;
  /** Success dialog (omit for silent success). Function form gets the result. */
  success?: { title: string; message: string } | ((result: T) => { title: string; message: string });
  /** Error dialog title, e.g. "Couldn't save the note". */
  errorTitle: string;
}

/**
 * Standard pattern for any user-triggered operation:
 *   blocking loader → run → success dialog (OK) | error dialog (OK).
 * Returns the result, or `undefined` if it failed (the error has already been shown).
 */
@Injectable({ providedIn: 'root' })
export class UiActionService {
  private readonly loading = inject(LoadingService);
  private readonly dialogs = inject(DialogService);

  async run<T>(work: () => Promise<T>, opts: UiActionOptions<T>): Promise<T | undefined> {
    let result: T;
    try {
      result = await this.loading.run(work, opts.busy);
    } catch (err) {
      console.error(err);
      await this.dialogs.error(opts.errorTitle, toUserMessage(err));
      return undefined;
    }
    if (opts.success) {
      const s = typeof opts.success === 'function' ? opts.success(result) : opts.success;
      await this.dialogs.success(s.title, s.message);
    }
    return result;
  }
}
