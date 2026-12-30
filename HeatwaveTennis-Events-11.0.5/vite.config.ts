import { defineConfig } from 'vitest/config';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { jerseyAsset } from './tools/jerseys.mjs';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  base: './',
  server: { watch: { ignored: ['**/qa-output/**', '**/review-*/**', '**/dist-server/**'] } },
  plugins: [
    {
      // Match the portable build during local preview. Dozens of concurrent
      // audio fetches can otherwise occupy every connection before the splash.
      name: 'tennis-preview-audio',
      apply: (_, env) => env.command === 'serve' && env.mode === 'development',
      enforce: 'pre',
      async load(id) {
        const path = id.split('?')[0];
        if (!/\/src\/assets\/sounds\/[^/]+\.wav$/.test(path) || id.includes('?url')) return;
        const bytes = await readFile(path);
        return 'export default "data:audio/wav;base64,' + bytes.toString('base64') + '";';
      },
    },
    {
      name: 'tennis-web-atlases',
      enforce: 'pre',
      apply: (_, env) => env.command === 'build' && env.mode !== 'online',
      async load(id) {
        const path = id.split('?')[0];
        if (/\/src\/assets\/jerseys\/\d+\.png$/.test(path)) {
          const { buffer, mime } = await jerseyAsset(path, true);
          return 'export default "data:' + mime + ';base64,' + buffer.toString('base64') + '";';
        }
        // Keep the original raster size and alpha channel. The native pack reads PNG directly.
        if (!/\/src\/assets\/[^/]+\.png$/.test(id)) return;
        if (/\/(m1(?:nav|faces)05|m1(?:sk|goods)04|gear|ranks|chestEntry|surfWin|surfLoss|vinylHeads|icons|stickers|islandUI|club|blue|book|kits|looks)\.png$/.test(id)) return;
        const data = await sharp(id)
          .webp({
            quality: /\/(players|looks)\.png$/.test(id) ? 96 : 91,
            alphaQuality: 100,
            smartSubsample: true,
            effort: 5,
          })
          .toBuffer();
        return 'export default "data:image/webp;base64,' + data.toString('base64') + '";';
      },
    },
    viteSingleFile(),
  ],
  define: { __ROOM_URL__: JSON.stringify(process.env.TENNIS_ROOM_URL || '') },
  build: {
    target: 'es2020',
    ...(mode === 'studio' ? { outDir: 'dist-studio', rollupOptions: { input: 'studio.html' } } : {}),
  },
  test: { testTimeout: 60000, hookTimeout: 30000, fileParallelism: false },
}));
