import { defineConfig, globalIgnores } from 'eslint/config'
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypeScript from 'eslint-config-next/typescript'

// core-web-vitals brings the Next.js, React, React hooks, import and jsx-a11y rules.
// Rules are not switched off here to make the count smaller: fix the code, or explain a single line where it is.
export default defineConfig([
  ...nextCoreWebVitals,
  ...nextTypeScript,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'extension/dist/**',
    // The Android app has its own packages and checks.
    'mobile/**',
    'playwright-report/**',
    'test-results/**',
    'tests/e2e/.auth/**',
  ]),
])
