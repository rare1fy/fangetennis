// Keep the original project's test run separate from the standalone Events game.
import { defineConfig, mergeConfig } from 'vitest/config';
import game from './vite.config';

export default defineConfig(async (env) => {
  const base = await (typeof game === 'function' ? game(env) : game);
  return mergeConfig(base, { test: { include: ['tests/**/*.test.ts'] } });
});
