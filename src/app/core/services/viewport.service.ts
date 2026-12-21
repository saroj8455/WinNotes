import { BreakpointObserver } from '@angular/cdk/layout';
import { Injectable, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

/** Phones in portrait, and phones on their side (wide but very low). */
const HANDSET = ['(max-width: 767.98px)', '(max-height: 500px) and (orientation: landscape) and (pointer: coarse)'];

/**
 * One switch for the phone layout. Templates read `handset()`; styles use the `.handset` class on <body>
 * (`:host-context(.handset)` in components), so both always agree.
 */
@Injectable({ providedIn: 'root' })
export class ViewportService {
  readonly handset = toSignal(inject(BreakpointObserver).observe(HANDSET).pipe(map((r) => r.matches)), {
    requireSync: true,
  });

  constructor() {
    effect(() => document.body.classList.toggle('handset', this.handset()));
  }
}
