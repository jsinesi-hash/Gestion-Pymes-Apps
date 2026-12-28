// F4 PR4 (ADR-161): build del hub en la nube de Elaborados, un solo archivo para Node (sin Electron). Todo va adentro salvo
// `pg` y `better-sqlite3`, que se instalan en el servidor con el package.json que arma `armar-nube.mjs`.
import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig({
  build: {
    ssr: 'src/main/hub/nube.ts',
    outDir: 'dist-nube',
    emptyOutDir: true,
    target: 'node20',
    minify: false,
    rollupOptions: {
      external: ['pg', 'better-sqlite3'],
      output: { format: 'cjs', entryFileNames: 'hub-nube.cjs', inlineDynamicImports: true },
    },
  },
  ssr: { noExternal: true, external: ['pg', 'better-sqlite3'] },
  resolve: {
    alias: {
      '@ferreteria/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
      '@core/db': path.resolve(__dirname, '../../packages/core-db/src/index.ts'),
      '@core/stock/schema': path.resolve(__dirname, '../../packages/core-stock/src/schema.ts'),
    },
  },
});
