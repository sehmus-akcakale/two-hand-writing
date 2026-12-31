// Lets TypeScript know CSS modules before `next typegen` has run.
/// <reference types="next" />

import 'react';

declare module 'react' {
  interface CSSProperties {
    /** Custom properties, used to pass numbers to a style sheet. */
    [property: `--${string}`]: string | number | undefined;
  }
}
