import { TestBed } from '@angular/core/testing';
import { LoadingService } from './loading.service';

describe('LoadingService', () => {
  let service: LoadingService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LoadingService);
  });

  it('is active while work runs and shows the message', async () => {
    let seenActive = false;
    await service.run(async () => {
      seenActive = service.active();
      expect(service.message()).toBe('Saving…');
    }, 'Saving…');
    expect(seenActive).toBeTrue();
    expect(service.active()).toBeFalse();
  });

  it('stays visible for the minimum time so it does not flicker', async () => {
    const start = performance.now();
    await service.run(async () => undefined);
    expect(performance.now() - start).toBeGreaterThanOrEqual(LoadingService.MIN_VISIBLE_MS - 20);
  });

  it('clears the active state when work throws', async () => {
    await expectAsync(service.run(async () => { throw new Error('x'); })).toBeRejected();
    expect(service.active()).toBeFalse();
  });
});
