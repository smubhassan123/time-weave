import { build } from 'vite';
import type { Rollup } from 'vite';
import { describe, expect, it } from 'vitest';

/**
 * The engine runs in the browser for live checking (plan 8.4 step 6, M29): client components
 * import `@/shared/timing` directly, and solve on every edit with no server round trip. This
 * bundles that entry point the way a browser build does and fails when any file it reaches needs
 * a Node built-in (vite replaces those with an empty stand-in and warns, which would crash in the
 * browser), so a Node-only import in `src/shared/timing` or what it imports is caught here.
 */

const pathOf = (relative: string): string =>
  decodeURIComponent(new URL(relative, import.meta.url).pathname);

describe('the browser bundle of the timing engine', () => {
  it('bundles `src/shared/timing/index.ts` with no Node built-in', async () => {
    const warnings: string[] = [];
    const output = await build({
      configFile: false,
      logLevel: 'silent',
      customLogger: {
        info: () => undefined,
        warn: (message) => void warnings.push(message),
        warnOnce: (message) => void warnings.push(message),
        error: (message) => void warnings.push(message),
        clearScreen: () => undefined,
        hasErrorLogged: () => false,
        hasWarned: false,
      },
      resolve: { alias: [{ find: '@/shared', replacement: pathOf('..') }] },
      build: {
        write: false,
        minify: false,
        target: 'es2022',
        lib: { entry: pathOf('./index.ts'), formats: ['es'], fileName: 'timing' },
      },
    });

    const outputs = (Array.isArray(output) ? output : [output]).flatMap((one) =>
      'output' in one ? one.output : [],
    );
    const chunk = outputs.find((file): file is Rollup.OutputChunk => file.type === 'chunk');
    expect(chunk).toBeDefined();
    // The engine and the code it shares with the server are all in the bundle, and no built-in.
    const modules = Object.keys(chunk?.modules ?? {});
    expect(modules.some((id) => id.endsWith('/src/shared/timing/solve.ts'))).toBe(true);
    expect(modules.some((id) => id.endsWith('/src/shared/calendar/index.ts'))).toBe(true);
    expect(modules.filter((id) => id.includes('__vite-browser-external'))).toEqual([]);
    expect(warnings.filter((message) => message.includes('externalized'))).toEqual([]);
    expect(chunk?.code).not.toMatch(/\bfrom ['"]node:/);
  });
});
