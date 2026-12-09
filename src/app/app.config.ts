import { ApplicationConfig } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter, withHashLocation } from '@angular/router';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    // Hash routing is REQUIRED: the packaged app loads index.html via file://,
    // where path-based URLs cannot be resolved on reload.
    provideRouter(routes, withHashLocation()),
    provideAnimationsAsync(),
  ],
};
