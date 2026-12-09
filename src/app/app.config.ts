import { ApplicationConfig } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter, withHashLocation } from '@angular/router';
import { TINYMCE_SCRIPT_SRC } from '@tinymce/tinymce-angular';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    // Hash routing is REQUIRED: the packaged app loads index.html via file://,
    // where path-based URLs cannot be resolved on reload.
    provideRouter(routes, withHashLocation()),
    provideAnimationsAsync(),
    // Self-hosted TinyMCE (copied from node_modules by angular.json assets). Relative for file://.
    { provide: TINYMCE_SCRIPT_SRC, useValue: 'tinymce/tinymce.min.js' },
  ],
};
