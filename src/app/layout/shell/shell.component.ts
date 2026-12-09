import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ElectronApiService } from '@core/services/electron-api.service';
import { ThemeService } from '@core/services/theme.service';
import { AppLogoComponent } from '../../shared/components/app-logo.component';

/** App frame: branded header + side navigation + routed content. */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    AppLogoComponent,
  ],
  template: `
    <div class="d-flex flex-column h-100vh">
      <header class="app-header d-flex align-items-center gap-2 px-2 flex-shrink-0">
        <button mat-icon-button (click)="nav.toggle()" matTooltip="Toggle menu" aria-label="Toggle navigation menu">
          <mat-icon>menu</mat-icon>
        </button>
        <app-logo [size]="36" />
        <span class="brand wn-hand">WinNotes</span>
        @if (!electron.isElectron) {
          <span class="ms-2 small text-muted-ink">(browser preview: notes are not saved to the database)</span>
        }
        <span class="flex-grow-1"></span>
        <button
          mat-icon-button
          (click)="theme.toggle()"
          [matTooltip]="theme.dark() ? 'Switch to light theme' : 'Switch to dark theme'"
          [attr.aria-label]="theme.dark() ? 'Switch to light theme' : 'Switch to dark theme'"
        >
          <mat-icon>{{ theme.dark() ? 'light_mode' : 'dark_mode' }}</mat-icon>
        </button>
      </header>

      <mat-sidenav-container class="flex-grow-1 min-h-0">
        <mat-sidenav #nav mode="side" opened class="sidenav">
          <nav aria-label="Main">
            <mat-nav-list>
              @for (item of navItems; track item.path) {
                <a mat-list-item [routerLink]="item.path" routerLinkActive #rla="routerLinkActive"
                   [activated]="rla.isActive" [attr.aria-current]="rla.isActive ? 'page' : null">
                  <mat-icon matListItemIcon>{{ item.icon }}</mat-icon>
                  <span matListItemTitle>{{ item.label }}</span>
                </a>
              }
            </mat-nav-list>
          </nav>
        </mat-sidenav>
        <mat-sidenav-content>
          <main class="h-100">
            <router-outlet />
          </main>
        </mat-sidenav-content>
      </mat-sidenav-container>
    </div>
  `,
  styles: `
    .app-header {
      height: var(--wn-header-h);
      background: var(--wn-surface);
      color: var(--wn-ink);
      border-bottom: 1px solid var(--wn-border);
    }
    .brand { font-size: 34px; line-height: 1; color: var(--wn-ink); }
    .sidenav { width: 220px; padding-top: 8px; }
    .mat-mdc-list-item.mdc-list-item--activated {
      --mdc-list-list-item-selected-container-color: var(--wn-accent-soft);
    }
    .mdc-list-item--activated .mat-icon { color: var(--wn-accent); }
  `,
})
export class ShellComponent {
  readonly theme = inject(ThemeService);
  readonly electron = inject(ElectronApiService);

  readonly navItems = [
    { path: '/notes', label: 'Notes', icon: 'sticky_note_2' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];
}
