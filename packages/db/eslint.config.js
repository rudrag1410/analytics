import base from '@habitloop/config/eslint';
import { defineConfig } from 'eslint/config';

export default defineConfig({ ignores: ['src/generated/**'] }, base);
