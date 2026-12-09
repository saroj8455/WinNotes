import { Routes } from '@angular/router';
import { ShellComponent } from './layout/shell/shell.component';

export const routes: Routes = [
  {
    path: '',
    component: ShellComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      {
        path: 'overview',
        title: 'Overview · WinNotes',
        loadComponent: () =>
          import('./features/dashboard/dashboard-page.component').then((m) => m.DashboardPageComponent),
      },
      {
        path: 'notes',
        title: 'Notes · WinNotes',
        loadComponent: () =>
          import('./features/notes/notes-page.component').then((m) => m.NotesPageComponent),
        // Ask before leaving with unsaved edits.
        canDeactivate: [(page: { canLeave(): Promise<boolean> }) => page.canLeave()],
      },
      {
        path: 'settings',
        title: 'Settings · WinNotes',
        loadComponent: () =>
          import('./features/settings/settings-page.component').then((m) => m.SettingsPageComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
