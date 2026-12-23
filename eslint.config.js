import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'dist-demo', 'dist-live']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // A live build swaps @/demo and @/demo/en for stubs (vite.config.ts); any other path into
    // src/demo would carry the demo's data into it.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/demo/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{
        regex: '^(@/demo/(?!en$)|\\.{1,2}/(.*/)?demo(/|$))',
        message: 'Import the demo only as @/demo or @/demo/en, which a live build replaces.',
      }] }],
    },
  },
])
