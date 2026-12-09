import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { LoadingService } from '@core/services/loading.service';

/**
 * Full-screen blocking loader with a centred circular spinner.
 * Rendered once in AppComponent; the rest of the app is made `inert` while active.
 */
@Component({
  selector: 'app-loading-overlay',
  standalone: true,
  imports: [MatProgressSpinnerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading.active()) {
      <div class="wn-loading-overlay" role="alert" aria-live="assertive" aria-busy="true">
        <div class="wn-loading-card">
          <mat-progress-spinner mode="indeterminate" diameter="56" strokeWidth="5" aria-hidden="true" />
          <p>{{ loading.message() }}</p>
        </div>
      </div>
    }
  `,
})
export class LoadingOverlayComponent {
  readonly loading = inject(LoadingService);
}
