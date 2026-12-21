import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ElectronApiService } from '@core/services/electron-api.service';
import { SyncService } from '@core/services/sync.service';
import { formatBytes, formatWhen } from '@core/utils/format';
import { UiActionService } from '@core/services/ui-action.service';
import { KEEP_DEFAULT, KEEP_MAX, KEEP_MIN } from '@shared/backup';
import type { SyncSettingsUpdate } from '@shared/contracts';

const GUIDE_URL = 'https://github.com/saroj8455/WinNotes/blob/main/docs/google-sync.md';

/**
 * Settings → Google Drive backup: setup steps, connection settings, Back up now, Restore.
 * Secrets are write-only here: the main process stores them encrypted and only reports "set / not set".
 */
@Component({
  selector: 'app-google-backup-card',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    MatTooltipModule,
  ],
  template: `
    <mat-card class="backup-card">
      <mat-card-header>
        <mat-icon mat-card-avatar class="card-icon" aria-hidden="true">cloud_sync</mat-icon>
        <mat-card-title>Google Drive backup</mat-card-title>
        <mat-card-subtitle>Back up your notes to your own Google account and restore them on any {{ mobile ? 'device' : 'computer' }}.</mat-card-subtitle>
      </mat-card-header>
      <mat-card-content class="pt-3">
        <div class="row g-4">
          <!-- Status + actions -->
          <div class="col-12 col-lg-7">
            <div class="status d-flex align-items-start gap-2 mb-3" role="status" data-sync-status>
              @if (sync.settings(); as s) {
                @if (!s.configured) {
                  <mat-icon class="st-icon muted" aria-hidden="true">cloud_off</mat-icon>
                  <span>Not set up yet. Follow the steps, then save.</span>
                } @else if (s.lastBackup) {
                  <mat-icon class="st-icon ok" aria-hidden="true">cloud_done</mat-icon>
                  <span>
                    Last backup {{ when(s.lastBackup.at) }} · {{ s.lastBackup.noteCount }} notes ·
                    {{ bytes(s.lastBackup.sizeBytes) }}{{ s.lastBackup.encrypted ? ' · encrypted' : '' }}
                  </span>
                } @else {
                  <mat-icon class="st-icon muted" aria-hidden="true">cloud_queue</mat-icon>
                  <span>{{ mobile ? 'Connected. Tap "Get notes…" to bring your notes to this phone.' : 'Ready. No backup yet: use "Back up now".' }}</span>
                }
              }
            </div>

            <form [formGroup]="form" (ngSubmit)="save()" class="d-flex flex-column" autocomplete="off">
              <mat-form-field appearance="outline">
                <mat-label>Apps Script web app URL</mat-label>
                <input matInput formControlName="url" data-field="url" spellcheck="false"
                       placeholder="https://script.google.com/macros/s/…/exec" />
                <mat-hint>From Deploy → Manage deployments. It ends with /exec.</mat-hint>
              </mat-form-field>

              <div class="d-flex gap-2 align-items-start mt-2">
                <mat-form-field appearance="outline" class="flex-grow-1">
                  <mat-label>Secret key</mat-label>
                  <input matInput formControlName="secret" data-field="secret" spellcheck="false"
                         [type]="showSecret() ? 'text' : 'password'"
                         [placeholder]="mobile ? 'From your Apps Script' : 'Generate one, then save'" autocapitalize="none" />
                  <button mat-icon-button matSuffix type="button" (click)="showSecret.set(!showSecret())"
                          [attr.aria-label]="showSecret() ? 'Hide secret key' : 'Show secret key'"
                          [matTooltip]="showSecret() ? 'Hide' : 'Show'">
                    <mat-icon>{{ showSecret() ? 'visibility_off' : 'visibility' }}</mat-icon>
                  </button>
                  <mat-hint data-hint="secret">
                    @if (sync.settings()?.hasSecret) { Saved (hidden). Leave empty to keep it. } @else { Only your app and your script know it. Never share it. }
                  </mat-hint>
                </mat-form-field>
                @if (!mobile) {
                <button mat-stroked-button type="button" class="gen-btn" data-action="generate" (click)="generate()">
                  <mat-icon>key</mat-icon> Generate
                </button>
                }
              </div>

              <mat-slide-toggle color="primary" formControlName="encrypt" class="mt-3" data-field="encrypt">
                Encrypt backups with a passphrase (recommended)
              </mat-slide-toggle>
              @if (encryptOn()) {
                <div class="row g-2 mt-1">
                  <div class="col-12 col-md-6">
                    <mat-form-field appearance="outline" class="w-100">
                      <mat-label>Passphrase</mat-label>
                      <input matInput type="password" formControlName="passphrase" data-field="passphrase" />
                      <mat-hint>{{ sync.settings()?.hasPassphrase ? 'Saved (hidden). Leave empty to keep it.' : 'At least 8 characters.' }}</mat-hint>
                    </mat-form-field>
                  </div>
                  <div class="col-12 col-md-6">
                    <mat-form-field appearance="outline" class="w-100">
                      <mat-label>Repeat passphrase</mat-label>
                      <input matInput type="password" formControlName="passphrase2" data-field="passphrase2" />
                    </mat-form-field>
                  </div>
                </div>
                <p class="warn small d-flex gap-1 mt-3">
                  <mat-icon aria-hidden="true">warning</mat-icon>
                  <span>Write it down. Without it, encrypted backups can't be opened, not even by you, Google or us.</span>
                </p>
              }

              @if (!mobile) {
                <mat-slide-toggle color="primary" formControlName="autoSyncOnClose" class="mt-2" data-field="auto">
                  Back up automatically when I close WinNotes (only when notes changed)
                </mat-slide-toggle>
              }

              <mat-form-field appearance="outline" class="keep mt-3">
                <mat-label>Backups to keep</mat-label>
                <input matInput type="number" formControlName="keep" [min]="keepMin" [max]="keepMax" data-field="keep" />
                <mat-hint>Older ones go to the Drive bin.</mat-hint>
              </mat-form-field>

              <div class="actions d-flex flex-wrap gap-2 mt-3">
                <button mat-flat-button color="primary" type="submit" data-action="save">
                  <mat-icon>save</mat-icon> Save settings
                </button>
                <button mat-stroked-button type="button" data-action="test" [disabled]="!sync.configured()" (click)="sync.test()">
                  <mat-icon>wifi_tethering</mat-icon> Test connection
                </button>
                <button mat-stroked-button type="button" data-action="backup" [disabled]="!sync.configured()" (click)="sync.backupNow()">
                  <mat-icon>cloud_upload</mat-icon> Back up now
                </button>
                <button mat-stroked-button type="button" data-action="restore" [disabled]="!sync.configured()" (click)="sync.restore()">
                  <mat-icon>{{ mobile ? 'cloud_download' : 'settings_backup_restore' }}</mat-icon> {{ mobile ? 'Get notes…' : 'Restore…' }}
                </button>
              </div>
              @if (sync.lastTest(); as t) {
                <p class="links small mt-2 mb-0">
                  <a [href]="t.folderUrl" target="_blank" rel="noopener">Open the backup folder</a>
                  · <a [href]="t.sheetUrl" target="_blank" rel="noopener">Open the backup log sheet</a>
                </p>
              }
            </form>
          </div>

          <!-- Setup steps -->
          <div class="col-12 col-lg-5" [class.order-first]="mobile && !sync.configured()">
            @if (mobile) {
            <section class="steps wn-paper p-3" aria-labelledby="phone-heading">
              <h3 id="phone-heading" class="wn-hand steps-title">Connect this phone</h3>
              <ol class="m-0 ps-3">
                <li>Paste the <strong>web app URL</strong> you use in WinNotes on your computer.</li>
                <li>Paste the <strong>secret key</strong>: it is in your Google Sheet, <strong>Extensions → Apps Script</strong>,
                  between the quotes after <strong>SYNC_SECRET</strong>.</li>
                <li>Type the <strong>same passphrase</strong> as on your computer, then <strong>Save settings</strong>.</li>
                <li>Tap <strong>Get notes…</strong> and pick the latest backup.</li>
              </ol>
              <p class="small muted mt-2 mb-0">
                Getting notes replaces the notes on this phone. Backing up from the phone adds a new backup you can
                restore on your computer; the two don't merge automatically.
              </p>
            </section>
            } @else {
            <section class="steps wn-paper p-3" aria-labelledby="setup-heading">
              <h3 id="setup-heading" class="wn-hand steps-title">One-time setup (5 minutes)</h3>
              <ol class="m-0 ps-3">
                <li>Click <strong>Generate</strong>, then <strong>Save settings</strong>.</li>
                <li>
                  <button mat-stroked-button type="button" class="inline-btn" data-action="copy-script" (click)="copyScript()">
                    <mat-icon>content_copy</mat-icon> Copy Apps Script code
                  </button>
                  (your secret key is already filled in).
                </li>
                <li>Open <a href="https://sheets.new" target="_blank" rel="noopener">a new Google Sheet</a> →
                  <strong>Extensions → Apps Script</strong>. Replace the code with what you copied and click <strong>Save</strong>.</li>
                <li><strong>Deploy → New deployment</strong> → type <strong>Web app</strong>. Execute as <strong>Me</strong>,
                  Who has access <strong>Anyone</strong> → <strong>Deploy</strong>, and allow access.</li>
                <li>Copy the <strong>Web app URL</strong> into the field on the left, <strong>Save settings</strong>,
                  then <strong>Test connection</strong>.</li>
              </ol>
              <p class="small muted mt-2 mb-0">
                Each person uses their own Google account; nobody else can read your backups.
                <a [href]="guideUrl" target="_blank" rel="noopener">Full guide</a>
              </p>
            </section>
            }
          </div>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .card-icon { color: var(--wn-accent); font-size: 32px; width: 40px; height: 40px; display: grid; place-items: center; }
    .status { color: var(--wn-ink); }
    .st-icon.ok { color: var(--wn-success); }
    .st-icon.muted { color: var(--wn-ink-muted); }
    .gen-btn { margin-top: 8px; height: 48px; }
    .keep { max-width: 260px; }
    .warn { color: var(--wn-ink); align-items: flex-start; }
    .warn mat-icon { color: var(--wn-danger); font-size: 20px; width: 20px; height: 20px; flex-shrink: 0; }
    .muted { color: var(--wn-ink-muted); }
    .steps { border-radius: var(--wn-radius); }
    .steps-title { font-family: var(--wn-font-hand); font-size: 26px; margin: 0 0 8px; font-weight: 400; }
    .steps li { margin-bottom: 8px; line-height: 1.5; }
    .inline-btn { margin: 2px 0; }
    a { color: var(--wn-accent); }
  `,
})
export class GoogleBackupCardComponent implements OnInit {
  readonly sync = inject(SyncService);
  private readonly ui = inject(UiActionService);
  private readonly platform = inject(ElectronApiService);
  private readonly api = this.platform.api;
  readonly mobile = this.platform.isMobile;

  readonly guideUrl = GUIDE_URL;
  readonly keepMin = KEEP_MIN;
  readonly keepMax = KEEP_MAX;
  readonly showSecret = signal(false);
  readonly when = formatWhen;
  readonly bytes = formatBytes;

  readonly form = new FormGroup({
    url: new FormControl('', { nonNullable: true }),
    secret: new FormControl('', { nonNullable: true }),
    encrypt: new FormControl(true, { nonNullable: true }),
    passphrase: new FormControl('', { nonNullable: true }),
    passphrase2: new FormControl('', { nonNullable: true }),
    autoSyncOnClose: new FormControl(true, { nonNullable: true }),
    keep: new FormControl(KEEP_DEFAULT, { nonNullable: true }),
  });
  private readonly encryptValue = toSignal(this.form.controls.encrypt.valueChanges, { initialValue: true });
  readonly encryptOn = computed(() => this.encryptValue());

  async ngOnInit(): Promise<void> {
    const s = await this.ui.run(() => this.sync.load(), { busy: 'Loading backup settings…', errorTitle: "Couldn't read the backup settings" });
    if (s) this.form.reset({ url: s.url, secret: '', encrypt: s.encrypt, passphrase: '', passphrase2: '', autoSyncOnClose: s.autoSyncOnClose, keep: s.keep });
  }

  generate(): void {
    const bytes = crypto.getRandomValues(new Uint8Array(30));
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    this.form.controls.secret.setValue(Array.from(bytes, (b) => alphabet[b % alphabet.length]).join(''));
    this.showSecret.set(true);
  }

  async save(): Promise<void> {
    const v = this.form.getRawValue();
    const current = this.sync.settings();
    const update: SyncSettingsUpdate = { url: v.url, encrypt: v.encrypt, autoSyncOnClose: v.autoSyncOnClose, keep: v.keep };
    if (v.secret.trim()) update.secret = v.secret.trim();
    if (v.encrypt && (v.passphrase || v.passphrase2)) update.passphrase = v.passphrase;

    await this.ui.run(
      async () => {
        if (v.encrypt && (v.passphrase || v.passphrase2) && v.passphrase !== v.passphrase2) {
          throw new Error('The two passphrases are different. Type the same passphrase twice.');
        }
        if (v.encrypt && !update.passphrase && !current?.hasPassphrase) {
          throw new Error('Encryption is on: choose a passphrase (or turn encryption off).');
        }
        const s = await this.sync.save(update);
        // Secrets are write-only: clear them now, so they are already gone behind the success dialog.
        this.form.patchValue({ secret: '', passphrase: '', passphrase2: '', keep: s.keep });
        this.showSecret.set(false);
        return s;
      },
      {
        busy: 'Saving backup settings…',
        errorTitle: "Couldn't save the backup settings",
        success: (s) => ({
          title: 'Backup settings saved',
          message: s.configured
            ? 'Everything is set. Use "Test connection" to check the link to your Apps Script.'
            : 'Saved. Some settings are still missing: see the setup steps.',
        }),
      },
    );
  }

  async copyScript(): Promise<void> {
    await this.ui.run(() => this.api.sync.copyScript(), {
      busy: 'Copying…',
      errorTitle: "Couldn't copy the script",
      success: (r) => ({
        title: 'Apps Script code copied',
        message: r.secretIncluded
          ? 'The code is on your clipboard with your saved secret key filled in. Paste it into the Apps Script editor.'
          : 'The code is on your clipboard. No secret key is saved yet: generate and save one, then copy again, or edit SYNC_SECRET in the script.',
      }),
    });
  }
}
