import { Component, OnInit, inject, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatListModule } from '@angular/material/list';
import { ElectronApiService } from '@core/services/electron-api.service';
import type { AppInfo } from '@shared/contracts';

/** Shows runtime + database info. Handy for debugging installs. */
@Component({
  selector: 'app-settings-page',
  standalone: true,
  imports: [MatCardModule, MatListModule],
  template: `
    <div class="container-fluid p-3">
      <div class="row">
        <div class="col-12 col-lg-8">
          <mat-card>
            <mat-card-header><mat-card-title>About</mat-card-title></mat-card-header>
            <mat-card-content>
              @if (info(); as i) {
                <mat-list>
                  <mat-list-item><span matListItemTitle>App</span><span matListItemLine>{{ i.name }} {{ i.version }}</span></mat-list-item>
                  <mat-list-item><span matListItemTitle>Electron / Node / Chrome</span><span matListItemLine>{{ i.electron }} / {{ i.node }} / {{ i.chrome }}</span></mat-list-item>
                  <mat-list-item><span matListItemTitle>Database file</span><span matListItemLine class="text-break">{{ i.dbPath }}</span></mat-list-item>
                </mat-list>
              }
            </mat-card-content>
          </mat-card>
        </div>
      </div>
    </div>
  `,
})
export class SettingsPageComponent implements OnInit {
  private readonly api = inject(ElectronApiService).api;
  readonly info = signal<AppInfo | null>(null);

  async ngOnInit(): Promise<void> {
    this.info.set(await this.api.app.info());
  }
}
