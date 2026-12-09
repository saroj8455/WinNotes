import { Injectable, computed, signal } from '@angular/core';

/**
 * Global blocking loader. While `active()` is true the app shows a centred circular
 * spinner and the page underneath is `inert` (no clicks, no keyboard focus).
 *
 * Use through UiActionService.run() for user actions (save/delete/create).
 * Do NOT use for background refreshes like search-as-you-type.
 */
@Injectable({ providedIn: 'root' })
export class LoadingService {
  /** Shortest time the overlay stays visible, so fast operations don't flicker. */
  static readonly MIN_VISIBLE_MS = 400;

  private readonly pending = signal(0);
  readonly message = signal('Please wait…');
  readonly active = computed(() => this.pending() > 0);

  async run<T>(work: () => Promise<T>, message = 'Please wait…'): Promise<T> {
    this.message.set(message);
    this.pending.update((n) => n + 1);
    const started = performance.now();
    try {
      return await work();
    } finally {
      const elapsed = performance.now() - started;
      if (elapsed < LoadingService.MIN_VISIBLE_MS) {
        await new Promise((r) => setTimeout(r, LoadingService.MIN_VISIBLE_MS - elapsed));
      }
      this.pending.update((n) => Math.max(0, n - 1));
    }
  }

  /** Resolves when nothing is loading (used before showing dialogs). */
  async whenIdle(): Promise<void> {
    while (this.active()) await new Promise((r) => setTimeout(r, 50));
  }
}
