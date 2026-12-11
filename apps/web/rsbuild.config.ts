import { defineConfig } from '@rsbuild/core';

export default defineConfig({
  html: {
    title: 'Uno',
    favicon: './public/favicon.svg',
    appIcon: { name: 'Uno', icons: [{ src: './public/apple-touch-icon.png', size: 180 }] },
    meta: { viewport: 'width=device-width, initial-scale=1, viewport-fit=cover', 'theme-color': '#0C3523' },
  },
  source: { entry: { index: './src/client/main.ts' } },
  server: { port: 3000 },
});
