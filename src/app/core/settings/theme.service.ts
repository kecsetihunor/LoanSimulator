import { DOCUMENT, Injectable, effect, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark' | 'system';

/** A new key, so everyone starts on the dark default once; the old 'theme' value was saved automatically. */
const KEY = 'theme.v2';

/** Light, dark or follow the operating system; dark by default (HunorLab). Saved in localStorage as 'theme.v2'. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly media = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');

  readonly mode = signal<ThemeMode>(this.load());
  private readonly systemDark = signal(this.media?.matches ?? false);

  constructor() {
    this.media?.addEventListener?.('change', event => this.systemDark.set(event.matches));
    effect(() => {
      const mode = this.mode();
      const dark = mode === 'dark' || (mode === 'system' && this.systemDark());
      this.document.documentElement.classList.toggle('dark', dark);
      try {
        localStorage.setItem(KEY, mode);
      } catch { /* storage can be blocked; the theme still applies for this visit */ }
    });
  }

  private load(): ThemeMode {
    try {
      const saved = localStorage.getItem(KEY);
      return saved === 'light' || saved === 'system' ? saved : 'dark';
    } catch {
      return 'dark';
    }
  }
}
