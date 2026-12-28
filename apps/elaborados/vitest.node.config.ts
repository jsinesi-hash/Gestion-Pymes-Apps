import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@ferreteria/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
      '@core/db': path.resolve(__dirname, '../../packages/core-db/src/index.ts'),
      '@core/stock/schema': path.resolve(__dirname, '../../packages/core-stock/src/schema.ts'),
      '@core/stock': path.resolve(__dirname, '../../packages/core-stock/src/index.ts'),
      '@core/hub': path.resolve(__dirname, '../../packages/core-hub/src/index.ts'),
      '@core/main': path.resolve(__dirname, '../../packages/core-main/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/main/**/*.test.ts'],
    // Ningún test sale a internet (ADR-162).
    setupFiles: [path.resolve(__dirname, '../../packages/core-main/src/testing/sin-red.ts')],
  },
});
