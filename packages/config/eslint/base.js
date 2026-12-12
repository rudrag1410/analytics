import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Vendor analytics SDKs may only be imported inside packages/analytics/src/destinations.
 * Everything else goes through the typed track() API (docs/ANALYTICS.md §2).
 */
export const vendorSdkRestriction = {
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        { group: ['@next/third-parties/*'], message: 'Load GA4 via @habitloop/analytics only.' },
      ],
    },
  ],
};

export default defineConfig(
  { ignores: ['**/dist/**', '**/.next/**', '**/coverage/**', '**/next-env.d.ts'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      ...vendorSdkRestriction,
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
    },
  },
  {
    files: ['**/destinations/**'],
    rules: { 'no-restricted-imports': 'off' },
  },
  prettier,
);
