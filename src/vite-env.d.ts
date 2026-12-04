/// <reference types="vite/client" />

/** package.json version, injected at build time (vite.config.ts). */
declare const __APP_VERSION__: string
/** Short git commit SHA of the build, or 'dev'. */
declare const __APP_COMMIT__: string
/** ISO time the bundle was built. */
declare const __APP_BUILD_TIME__: string
