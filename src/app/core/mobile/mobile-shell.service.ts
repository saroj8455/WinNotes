import { Injectable, NgZone, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { App } from '@capacitor/app';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { ElectronApiService } from '../services/electron-api.service';
import { LoadingService } from '../services/loading.service';
import { ThemeService } from '../services/theme.service';
import { Native } from './mobile-api';

/** Return true when the handler used the back press (e.g. it closed something). */
type BackHandler = () => boolean;

/** Android-only behaviour: system bar icons follow the theme, the back button, and saving when the app is left. */
@Injectable({ providedIn: 'root' })
export class MobileShellService {
  private readonly isMobile = inject(ElectronApiService).isMobile;
  private readonly theme = inject(ThemeService);
  private readonly loading = inject(LoadingService);
  private readonly router = inject(Router);
  private readonly zone = inject(NgZone);
  private readonly backHandlers: BackHandler[] = [];
  private readonly pauseHandlers = new Set<() => void>();

  constructor() {
    if (!this.isMobile) return;
    effect(() => {
      const dark = this.theme.dark();
      // The bars are transparent over the app's own surface colour; only their icons need to flip.
      void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
      void Native.setDark({ dark });
    });
    void App.addListener('backButton', () => this.zone.run(() => this.back()));
    void App.addListener('pause', () => this.zone.run(() => this.pauseHandlers.forEach((fn) => fn())));
  }

  /** Last registered is asked first. Returns an unregister function. */
  onBack(handler: BackHandler): () => void {
    this.backHandlers.push(handler);
    return () => void this.backHandlers.splice(this.backHandlers.indexOf(handler), 1);
  }

  /** The app is going to the background: Android may end it without another warning. */
  onPause(handler: () => void): () => void {
    this.pauseHandlers.add(handler);
    return () => void this.pauseHandlers.delete(handler);
  }

  private back(): void {
    if (this.loading.active()) return;
    // Open editor dialog (link, code sample…), then menus/dialogs/calendar, then the page's own handlers.
    const editor = (window as { tinymce?: { activeEditor?: { windowManager: { close(): void } } } }).tinymce
      ?.activeEditor;
    if (document.querySelector('.tox-dialog')) return editor?.windowManager.close();
    if (document.querySelector('.cdk-overlay-container .cdk-overlay-pane:not(.mat-mdc-tooltip-panel) > *')) {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true } as KeyboardEventInit),
      );
      return;
    }
    if ([...this.backHandlers].reverse().some((fn) => fn())) return;
    if (!this.router.url.startsWith('/overview')) void this.router.navigateByUrl('/overview');
    else void App.minimizeApp();
  }
}
