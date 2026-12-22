import { VitePlugin } from '@electron-forge/plugin-vite';
import type { ForgeConfig } from '@electron-forge/shared-types';

// Alcanza para `pnpm dev`. El empaquetado e instalador se agregan con la versión 1.0.0 (ADR-163).
const config: ForgeConfig = {
  packagerConfig: { name: 'Gestión de Servicios', executableName: 'servicios' },
  plugins: [
    new VitePlugin({
      build: [
        { entry: 'src/main/index.ts',    config: 'vite.main.config.mts',   target: 'main' },
        { entry: 'src/preload/index.ts', config: 'vite.preload.config.ts', target: 'preload' },
      ],
      renderer: [{ name: 'main_window', config: 'vite.renderer.config.ts' }],
    }),
  ],
};

export default config;
