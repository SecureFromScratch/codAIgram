import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@codaigram/bridge-protocol/test-flow': resolve(import.meta.dirname, 'bridge-protocol/src/testFlow.ts'),
    },
  },
});
