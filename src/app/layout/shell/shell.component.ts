import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CategoriesStore } from '@core/services/categories.store';
import { CategoryActionsService } from '@core/services/category-actions.service';
import { ElectronApiService } from '@core/services/electron-api.service';
import { NotesStore, type CategoryFilter } from '@core/services/notes.store';
import { SyncService } from '@core/services/sync.service';
import { ThemeService } from '@core/services/theme.service';
import { toUserMessage } from '@core/utils/errors';
import { AppLogoComponent } from '../../shared/components/app-logo.component';
import { DialogService } from '../../shared/dialogs/dialog.service';

/** App frame: branded header + sidebar (pages + searchable categories) + routed content. */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatListModule,
    MatMenuModule,
    MatIconModule,
    MatButtonModule,
    MatTooltipModule,
    AppLogoComponent,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent implements OnInit {
  readonly theme = inject(ThemeService);
  readonly electron = inject(ElectronApiService);
  readonly categories = inject(CategoriesStore);
  readonly notes = inject(NotesStore);
  readonly catActions = inject(CategoryActionsService);
  readonly sync = inject(SyncService);
  private readonly dialogs = inject(DialogService);
  private readonly router = inject(Router);

  readonly navItems = [
    { path: '/overview', label: 'Overview', icon: 'insights' },
    { path: '/notes', label: 'Notes', icon: 'sticky_note_2' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];

  readonly catSearch = signal('');
  readonly visibleCategories = computed(() => this.categories.filter(this.catSearch()));
  /** Offer "Create <text>" when the search has no exact match. */
  readonly canCreateFromSearch = computed(() => {
    const t = this.catSearch().trim();
    return !!t && !this.categories.findExact(t);
  });

  async ngOnInit(): Promise<void> {
    void this.sync.load().catch(() => undefined); // header "Back up" button; Settings shows real errors
    try {
      await this.categories.load();
    } catch (err) {
      await this.dialogs.error("Couldn't load categories", toUserMessage(err));
    }
  }

  isActive(filter: CategoryFilter): boolean {
    return this.notes.category() === filter && this.router.url.startsWith('/notes');
  }

  async show(filter: CategoryFilter): Promise<void> {
    if (!this.router.url.startsWith('/notes')) {
      const ok = await this.router.navigateByUrl('/notes');
      if (!ok) return;
    }
    try {
      await this.notes.setCategory(filter);
    } catch (err) {
      await this.dialogs.error("Couldn't load notes", toUserMessage(err));
    }
  }

  async createCategory(): Promise<void> {
    const created = await this.catActions.create(this.canCreateFromSearch() ? this.catSearch() : '');
    if (created) {
      this.catSearch.set('');
      await this.show(created.id);
    }
  }
}
