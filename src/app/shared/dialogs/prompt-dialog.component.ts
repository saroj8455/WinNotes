import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { PaperclipComponent } from '../components/paperclip.component';

export interface PromptDialogData {
  title: string;
  label: string;
  value?: string;
  hint?: string;
  maxLength?: number;
  confirmText?: string;
  icon?: string;
}

/** Single text field dialog (e.g. new/rename category). Resolves the trimmed text, or null if cancelled. */
@Component({
  selector: 'app-prompt-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, ReactiveFormsModule, PaperclipComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-paperclip />
    <h2 mat-dialog-title class="d-flex align-items-center gap-2">
      <mat-icon aria-hidden="true" style="color: var(--wn-accent)">{{ data.icon ?? 'edit' }}</mat-icon>
      {{ data.title }}
    </h2>
    <form [formGroup]="form" (ngSubmit)="submit()">
      <mat-dialog-content>
        <mat-form-field appearance="outline" class="w-100 mt-1">
          <mat-label>{{ data.label }}</mat-label>
          <input matInput class="wn-prompt-input" [formControl]="text" [attr.maxlength]="max" autocomplete="off" />
          <mat-hint align="end">{{ text.value.length }} / {{ max }}</mat-hint>
          @if (data.hint) {
            <mat-hint>{{ data.hint }}</mat-hint>
          }
          @if (text.hasError('required') && text.touched) {
            <mat-error>Please enter a name.</mat-error>
          }
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end" class="pb-3 px-4 gap-2">
        <button mat-stroked-button type="button" class="wn-btn-cancel" [mat-dialog-close]="null">Cancel</button>
        <button mat-flat-button color="primary" type="submit" class="wn-btn-confirm">{{ data.confirmText ?? 'Save' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class PromptDialogComponent {
  readonly data = inject<PromptDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PromptDialogComponent, string | null>);
  readonly max = this.data.maxLength ?? 40;
  readonly text = new FormControl(this.data.value ?? '', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/.*\S.*/)],
  });
  /** The form must be bound to a FormGroup, or a native submit reloads the page. */
  readonly form = new FormGroup({ text: this.text });

  submit(): void {
    this.text.markAsTouched();
    if (this.text.invalid) return;
    this.ref.close(this.text.value.replace(/\s+/g, ' ').trim());
  }
}
