import { Component, OnInit, inject, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ElectronApiService } from '@core/services/electron-api.service';
import { ThemeService } from '@core/services/theme.service';
import { UiActionService } from '@core/services/ui-action.service';
import type { AppInfo } from '@shared/contracts';
import { GoogleBackupCardComponent } from './google-backup-card.component';

/** Appearance preferences, Google Drive backup, runtime/database info. */
@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [MatCardModule, MatSlideToggleModule, GoogleBackupCardComponent],
  template: `
    <div class="page container-fluid p-4">
      <h1 class="wn-hand page-title mb-3">Settings</h1>
      <div class="row g-4">
        <div class="col-12 col-xl-6">
          <mat-card class="h-100">
            <mat-card-header><mat-card-title>Appearance</mat-card-title></mat-card-header>
            <mat-card-content class="pt-3 d-flex flex-column gap-3">
              <mat-slide-toggle color="primary" [checked]="theme.dark()" (change)="theme.dark.set($event.checked)">
                Dark theme
              </mat-slide-toggle>
              <mat-slide-toggle color="primary" [checked]="theme.handwriting()" (change)="theme.handwriting.set($event.checked)">
                Handwritten note text
              </mat-slide-toggle>
              <div class="sample wn-paper wn-ruled" aria-label="Preview">
                <span class="wn-hand sample-title">Shopping list</span>
                <span class="sample-body">Milk, coffee beans, and paperclips.</span>
              </div>
            </mat-card-content>
          </mat-card>
        </div>
        <div class="col-12 col-xl-6">
          <mat-card class="h-100">
            <mat-card-header><mat-card-title>About</mat-card-title></mat-card-header>
            <mat-card-content>
              @if (info(); as i) {
                <dl class="about m-0 pt-2">
                  <dt>App</dt><dd>{{ i.name }} {{ i.version }}</dd>
                  @if (mobile) {
                    <dt>Android WebView</dt><dd>{{ i.chrome }}</dd>
                  } @else {
                    <dt>Electron / Node / Chrome</dt><dd>{{ i.electron }} / {{ i.node }} / {{ i.chrome }}</dd>
                  }
                  <dt>{{ mobile ? 'Notes are stored' : 'Database file' }}</dt><dd class="text-break">{{ i.dbPath }}</dd>
                </dl>
              }
            </mat-card-content>
          </mat-card>
        </div>
        <div class="col-12" [class.order-first]="mobile">
          <app-google-backup-card />
        </div>
      </div>
    </div>
  `,
  styles: `
    :host-context(.handset) .page { padding: 16px !important; }
    .page-title { font-family: var(--wn-font-hand); font-weight: 700; font-size: 44px; line-height: 52px; margin: 0; }
    .about dt { font-weight: 600; margin-top: 12px; }
    .about dd { margin: 0; color: var(--wn-ink-muted); }
    .sample { display: flex; flex-direction: column; padding: 14px 18px 14px 56px; line-height: 28px; }
    .sample-title { font-size: 28px; }
    .sample-body { font-family: var(--wn-font-note); font-size: 17px; }
    :host-context(.handwriting) .sample-body { font-size: 20px; }
  `,
})
export class SettingsPageComponent implements OnInit {
  private readonly platform = inject(ElectronApiService);
  private readonly api = this.platform.api;
  readonly mobile = this.platform.isMobile;
  private readonly ui = inject(UiActionService);
  readonly theme = inject(ThemeService);
  readonly info = signal<AppInfo | null>(null);

  async ngOnInit(): Promise<void> {
    const info = await this.ui.run(() => this.api.app.info(), {
      busy: 'Loading…',
      errorTitle: "Couldn't read app information",
    });
    this.info.set(info ?? null);
  }
}
