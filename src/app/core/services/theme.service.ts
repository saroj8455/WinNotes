import { Injectable, effect, signal } from '@angular/core';

const KEY = 'winnotes.theme';

/** Light/dark toggle. Persists the UI preference in localStorage (not SQLite: it is UI-only). */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly dark = signal(localStorage.getItem(KEY) === 'dark');

  constructor() {
    effect(() => {
      const dark = this.dark();
      document.body.classList.toggle('dark-theme', dark);
      localStorage.setItem(KEY, dark ? 'dark' : 'light');
    });
  }

  toggle(): void {
    this.dark.update((d) => !d);
  }
}
