import { Injectable, effect, signal } from '@angular/core';

const THEME_KEY = 'winnotes.theme';
const HAND_KEY = 'winnotes.handwriting';

/**
 * Appearance preferences (UI-only, so stored in localStorage rather than SQLite).
 * - dark: toggles `.dark-theme` on <body> (Material dark colours + dark paper tokens)
 * - handwriting: toggles `.handwriting` on <body> (note body font -> Patrick Hand)
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly dark = signal(localStorage.getItem(THEME_KEY) === 'dark');
  readonly handwriting = signal(localStorage.getItem(HAND_KEY) === 'on');

  constructor() {
    effect(() => {
      const dark = this.dark();
      document.body.classList.toggle('dark-theme', dark);
      localStorage.setItem(THEME_KEY, dark ? 'dark' : 'light');
    });
    effect(() => {
      const on = this.handwriting();
      document.body.classList.toggle('handwriting', on);
      localStorage.setItem(HAND_KEY, on ? 'on' : 'off');
    });
  }

  toggle(): void {
    this.dark.update((d) => !d);
  }
}
