import { VitePlugin } from '@electron-forge/plugin-vite';
import type { ForgeConfig } from '@electron-forge/shared-types';
import fs from 'node:fs';
import path from 'node:path';

const MODULOS = path.join(__dirname, '..', '..', 'node_modules');

// Mismo armado que Elaborados (ADR-111), sin la entrada del hub: Servicios 1.0 es de una sola PC.
const config: ForgeConfig = {
  hooks: {
    // electron-packager no sigue las junctions de pnpm: el módulo nativo y lo que usa se copian desde la raíz.
    packageAfterCopy: async (_forgeConfig, buildPath, electronVersion, _platform, arch) => {
      for (const pkg of ['better-sqlite3', 'bindings', 'file-uri-to-path']) {
        const destino = path.join(buildPath, 'node_modules', pkg);
        if (!fs.existsSync(destino)) fs.cpSync(path.join(MODULOS, pkg), destino, { recursive: true, dereference: true });
      }
      // Ya está compilado para Electron (`pnpm rebuild:electron`); la marca evita que forge intente compilarlo acá.
      // Si fuera de otra versión, `pnpm smoke` falla.
      const marca = path.join(buildPath, 'node_modules', 'better-sqlite3', 'build', 'Release', '.forge-meta');
      if (fs.existsSync(path.dirname(marca)) && !fs.existsSync(marca)) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { getAbi } = require(require.resolve('node-abi', { paths: [path.join(MODULOS, '@electron', 'rebuild')] }));
        fs.writeFileSync(marca, `${arch}--${getAbi(electronVersion, 'electron')}`);
      }
    },
  },
  packagerConfig: {
    name: 'Gestión de Servicios',
    executableName: 'servicios',
    icon: path.join(__dirname, 'assets/icon'),
    // startup.ts lo lee de resources/geo-cache. electron-builder no copia extraResources con --prepackaged.
    extraResource: [path.join(__dirname, '..', '..', 'packages', 'core-main', 'geo-cache')],
    // Ni el módulo nativo ni las migraciones se pueden leer comprimidos.
    asar: { unpack: '**/*.node', unpackDir: '**/migrations' },
  },
  rebuildConfig: { extraModules: ['better-sqlite3'] },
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
