import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ElectronApiService } from '@core/services/electron-api.service';
import { ThemeService } from '@core/services/theme.service';

/** App frame: toolbar + side navigation + routed content. */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
  ],
  template: `
    <div class="d-flex flex-column h-100vh">
      <mat-toolbar color="primary" class="flex-shrink-0">
        <button mat-icon-button (click)="nav.toggle()" matTooltip="Toggle menu">
          <mat-icon>menu</mat-icon>
        </button>
        <span class="ms-2">WinNotes</span>
        @if (!electron.isElectron) {
          <span class="ms-3 small opacity-75">(browser mock — data not saved to SQLite)</span>
        }
        <span class="flex-grow-1"></span>
        <button mat-icon-button (click)="theme.toggle()" matTooltip="Toggle theme">
          <mat-icon>{{ theme.dark() ? 'light_mode' : 'dark_mode' }}</mat-icon>
        </button>
      </mat-toolbar>

      <mat-sidenav-container class="flex-grow-1 min-h-0">
        <mat-sidenav #nav mode="side" opened class="sidenav">
          <mat-nav-list>
            @for (item of navItems; track item.path) {
              <a mat-list-item [routerLink]="item.path" routerLinkActive #rla="routerLinkActive"
                 [activated]="rla.isActive">
                <mat-icon matListItemIcon>{{ item.icon }}</mat-icon>
                <span matListItemTitle>{{ item.label }}</span>
              </a>
            }
          </mat-nav-list>
        </mat-sidenav>
        <mat-sidenav-content>
          <router-outlet />
        </mat-sidenav-content>
      </mat-sidenav-container>
    </div>
  `,
  styles: `.sidenav { width: 220px; }`,
})
export class ShellComponent {
  readonly theme = inject(ThemeService);
  readonly electron = inject(ElectronApiService);

  readonly navItems = [
    { path: '/notes', label: 'Notes', icon: 'sticky_note_2' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];
}
