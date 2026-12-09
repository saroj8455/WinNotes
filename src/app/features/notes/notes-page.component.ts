import { DatePipe } from '@angular/common';
import { Component, OnInit, effect, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatListModule } from '@angular/material/list';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NotesStore } from '@core/services/notes.store';

/** Sample feature: notes list (left) + editor (right). Demonstrates the full UI -> IPC -> SQLite loop. */
@Component({
  selector: 'app-notes-page',
  standalone: true,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatListModule,
    MatProgressBarModule,
    MatSlideToggleModule,
    MatSnackBarModule,
    MatTooltipModule,
  ],
  templateUrl: './notes-page.component.html',
  styles: `
    :host { display: block; height: 100%; }
    .list-pane { width: 320px; border-right: 1px solid rgba(128,128,128,.25); }
    .content-area { resize: none; }
  `,
})
export class NotesPageComponent implements OnInit {
  readonly store = inject(NotesStore);
  private readonly fb = inject(FormBuilder);
  private readonly snack = inject(MatSnackBar);

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    content: [''],
    pinned: [false],
  });

  constructor() {
    // Load the selected note into the editor whenever selection changes.
    effect(() => {
      const note = this.store.selected();
      this.form.reset(
        note ? { title: note.title, content: note.content, pinned: note.pinned } : undefined,
        { emitEvent: false },
      );
    });
  }

  ngOnInit(): void {
    void this.store.load();
  }

  onSearch(term: string): void {
    void this.store.setSearch(term);
  }

  async newNote(): Promise<void> {
    await this.store.create({ title: 'Untitled note' });
  }

  async save(): Promise<void> {
    const note = this.store.selected();
    if (!note || this.form.invalid) return;
    await this.store.update({ id: note.id, ...this.form.getRawValue() });
    this.form.markAsPristine();
    this.snack.open('Saved', undefined, { duration: 1500 });
  }

  async remove(): Promise<void> {
    const note = this.store.selected();
    if (!note || !confirm(`Delete "${note.title}"?`)) return;
    await this.store.remove(note.id);
    this.snack.open('Deleted', undefined, { duration: 1500 });
  }
}
