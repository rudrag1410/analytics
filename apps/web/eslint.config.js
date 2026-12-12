import base from '@habitloop/config/eslint';
import { defineConfig } from 'eslint/config';
import globals from 'globals';

export default defineConfig(base, {
  languageOptions: { globals: { ...globals.browser } },
});
