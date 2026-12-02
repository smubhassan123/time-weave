import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const fromRoot = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: '@/shared', replacement: fromRoot('./src/shared') },
      { find: '@/server', replacement: fromRoot('./src/server') },
      { find: '@/client', replacement: fromRoot('./src/client') },
      // `server-only` throws outside the Next.js server bundle, so tests use an empty stand-in.
      { find: /^server-only$/, replacement: fromRoot('./tests/server-only-stub.ts') },
    ],
  },
  test: {
    environment: 'node',
    include: ['**/*.test.ts', '**/*.test.tsx'],
    exclude: ['node_modules/**', '.next/**'],
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}', 'eslint-rules/**/*.mjs'],
      exclude: ['**/*.test.{ts,tsx}', 'src/**/testing/**', 'src/shared/types/database.ts'],
      reporter: ['text', 'lcov'],
    },
  },
});
