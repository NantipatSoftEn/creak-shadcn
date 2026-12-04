import type { KnipConfig } from 'knip'

const config: KnipConfig = {
  ignore: [
    'src/components/ui/**',
    'src/components/layout/app-title.tsx',
    'src/tanstack-table.d.ts',
  ],
  // Only referenced from url() in src/styles/fonts.css, which knip doesn't trace.
  ignoreDependencies: ['@fontsource/sarabun'],
}

export default config