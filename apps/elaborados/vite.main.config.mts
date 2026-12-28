import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import path from 'node:path';

export default defineConfig({
  plugins: [
    viteStaticCopy({
      targets: [
        {
          src: 'src/main/db/migrations/*',
          dest: 'migrations',
        },
        // F2 PR6: las migraciones propias del hub, para la entrada del hub (`cli.js`) en el build.
        {
          src: '../../packages/core-hub/migrations/*',
          dest: 'hub-migrations',
        },
      ],
    }),
  ],
  build: {
    rollupOptions: {
      external: ['better-sqlite3'],
    },
  },
  resolve: {
    alias: {
      '@ferreteria/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
      '@core/db': path.resolve(__dirname, '../../packages/core-db/src/index.ts'),
      '@core/stock/schema': path.resolve(__dirname, '../../packages/core-stock/src/schema.ts'),
      '@core/stock': path.resolve(__dirname, '../../packages/core-stock/src/index.ts'),
      '@core/main': path.resolve(__dirname, '../../packages/core-main/src/index.ts'),
    },
  },
});
