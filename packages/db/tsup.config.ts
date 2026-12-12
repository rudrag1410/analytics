import { defineConfig } from 'tsup';

export default defineConfig((options) => ({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  // Never in watch mode: wiping dist/ while `pnpm dev` starts leaves the apps' type-checkers
  // without the .d.ts files, and their watch mode does not recover.
  clean: !options.watch,
  sourcemap: true,
  // The generated Prisma client reads import.meta.url; shim it for the CJS build.
  shims: true,
}));
