import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Lint fixture tests: each case lints a snippet under a path in the real tree with the real
 * ESLint config and checks which rule fires. Type information is switched off on top of the
 * real config so that the snippets do not have to exist on disk; none of the rules under test
 * need types.
 */

const root = fileURLToPath(new URL('..', import.meta.url));
const BOUNDARIES = 'time-weave/module-boundaries';
const GLOBALS = 'no-restricted-globals';
const SYNTAX = 'no-restricted-syntax';

let eslint: ESLint;

beforeAll(() => {
  eslint = new ESLint({
    cwd: root,
    overrideConfig: [
      tseslint.configs.disableTypeChecked,
      { files: ['**/*.{ts,tsx}'], languageOptions: { parserOptions: { projectService: false } } },
      // Needs real files on disk; it is covered by the cycle fixtures below.
      { rules: { 'import/no-cycle': 'off' } },
    ],
  });
});

interface Found {
  ruleId: string | null;
  messageId: string | undefined;
  message: string;
}

async function lint(code: string, filePath: string): Promise<Found[]> {
  const [result] = await eslint.lintText(code, { filePath: `${root}${filePath}` });
  return (result?.messages ?? []).map(({ ruleId, messageId, message }) => ({
    ruleId,
    messageId,
    message,
  }));
}

async function expectViolation(
  code: string,
  filePath: string,
  ruleId: string,
  messageId?: string,
): Promise<void> {
  const found = await lint(code, filePath);
  const hit = found.some(
    (message) =>
      message.ruleId === ruleId && (messageId === undefined || message.messageId === messageId),
  );
  expect(hit, JSON.stringify(found, null, 2)).toBe(true);
}

async function expectClean(code: string, filePath: string): Promise<void> {
  expect(await lint(code, filePath)).toEqual([]);
}

describe('rules that must fail (M2 acceptance)', () => {
  it('fails a timing file that imports next', async () => {
    await expectViolation(
      "import { headers } from 'next/headers';\n\nexport const read = headers;\n",
      'src/shared/timing/next-import.ts',
      BOUNDARIES,
      'forbiddenPackage',
    );
  });

  it('fails a timing file that uses parseFloat', async () => {
    await expectViolation(
      'export const read = (text: string) => parseFloat(text);\n',
      'src/shared/timing/parse-float.ts',
      GLOBALS,
    );
  });

  it('fails a client file that calls new Date()', async () => {
    await expectViolation(
      'export const now = () => new Date();\n',
      'src/client/components/clock.tsx',
      GLOBALS,
    );
  });
});

describe('exact arithmetic in src/shared/timing', () => {
  it.each([
    ['Math.*', 'export const half = (n: bigint) => Math.floor(Number(n) / 2);\n'],
    ['Number(...)', 'export const toNumber = (n: bigint) => Number(n);\n'],
    ['Number.parseFloat', 'export const read = (s: string) => Number.parseFloat(s);\n'],
  ])('bans %s', async (_name, code) => {
    await expectViolation(code, 'src/shared/timing/arithmetic.ts', GLOBALS);
  });

  it('allows BigInt arithmetic', async () => {
    await expectClean(
      'export const half = (n: bigint): bigint => n / 2n;\n',
      'src/shared/timing/half.ts',
    );
  });

  it('allows Math outside timing', async () => {
    await expectClean(
      'export const clamp = (n: number, max: number): number => Math.min(n, max);\n',
      'src/shared/helpers/clamp.ts',
    );
  });
});

describe('global objects do not bypass the bans', () => {
  it('bans globalThis.Math, Number, and parseFloat in timing', async () => {
    for (const name of ['Math.floor(1.5)', 'Number("1")', 'parseFloat("1")']) {
      await expectViolation(
        `export const value = globalThis.${name};\n`,
        'src/shared/timing/bypass.ts',
        SYNTAX,
      );
    }
    await expectViolation(
      'export const value = self.Math.floor(1.5);\n',
      'src/shared/timing/bypass-self.ts',
      SYNTAX,
    );
  });

  it('bans globalThis.Date, Temporal, and Intl.DateTimeFormat outside calendar', async () => {
    await expectViolation(
      'export const now = () => new globalThis.Date();\n',
      'src/client/components/clock.tsx',
      SYNTAX,
    );
    await expectViolation(
      'export const now = () => window.Date.now();\n',
      'src/client/helpers/clock.ts',
      SYNTAX,
    );
    await expectViolation(
      'export const now = () => globalThis.Temporal.Now.instant();\n',
      'src/client/helpers/temporal.ts',
      SYNTAX,
    );
    await expectViolation(
      "export const f = new globalThis.Intl.DateTimeFormat('en');\n",
      'src/client/helpers/format.ts',
      SYNTAX,
    );
  });

  it('allows globalThis.Date in calendar and src/server', async () => {
    await expectClean(
      'export const now = () => globalThis.Date.now();\n',
      'src/shared/calendar/now.ts',
    );
    await expectClean(
      "import 'server-only';\n\nexport const now = () => globalThis.Date.now();\n",
      'src/server/now.ts',
    );
  });
});

describe('dates live in src/shared/calendar', () => {
  it('bans Date in app, shared, and scripts code', async () => {
    await expectViolation('export const d = Date.now();\n', 'src/app/(public)/now.ts', GLOBALS);
    await expectViolation('export const d = Date.now();\n', 'src/shared/model/now.ts', GLOBALS);
    await expectViolation('export const d = Date.now();\n', 'scripts/now.ts', GLOBALS);
  });

  it('bans Intl.DateTimeFormat and Temporal', async () => {
    await expectViolation(
      "export const f = new Intl.DateTimeFormat('en');\n",
      'src/client/helpers/format.ts',
      SYNTAX,
    );
    await expectViolation(
      'export const t = Temporal.Now.instant();\n',
      'src/client/helpers/temporal.ts',
      GLOBALS,
    );
  });

  it.each(['date-fns', 'date-fns/format', 'dayjs', 'moment', 'luxon'])(
    'bans the date library %s',
    async (name) => {
      await expectViolation(
        `import * as lib from '${name}';\n\nexport const exported = lib;\n`,
        'src/client/helpers/lib.ts',
        BOUNDARIES,
        'dateLibrary',
      );
    },
  );

  it('allows Date and Intl.DateTimeFormat in src/shared/calendar', async () => {
    await expectClean(
      "export const make = (ms: number): Date => new Date(ms);\nexport const format = new Intl.DateTimeFormat('en');\n",
      'src/shared/calendar/make.ts',
    );
  });

  it('allows Date, but not Intl.DateTimeFormat, for audit timestamps in src/server', async () => {
    await expectClean(
      "import 'server-only';\n\nexport const stamp = (): string => new Date().toISOString();\n",
      'src/server/stamp.ts',
    );
    await expectViolation(
      "import 'server-only';\n\nexport const f = new Intl.DateTimeFormat('en');\n",
      'src/server/format.ts',
      SYNTAX,
    );
  });
});

describe('src/shared is pure', () => {
  it('bans server, client, and app imports', async () => {
    await expectViolation(
      "import { repo } from '@/server/repo';\n\nexport const exported = repo;\n",
      'src/shared/model/uses-server.ts',
      BOUNDARIES,
      'forbidden',
    );
    await expectViolation(
      "import { widget } from '@/client/components/widget';\n\nexport const exported = widget;\n",
      'src/shared/model/uses-client.ts',
      BOUNDARIES,
      'forbidden',
    );
    await expectViolation(
      "import { page } from '@/app/page';\n\nexport const exported = page;\n",
      'src/shared/model/uses-app.ts',
      BOUNDARIES,
      'forbidden',
    );
  });

  it.each([
    ['next', "import { notFound } from 'next/navigation';\n\nexport const exported = notFound;\n"],
    [
      '@supabase/*',
      "import { createClient } from '@supabase/supabase-js';\n\nexport const exported = createClient;\n",
    ],
    [
      'react-dom/server',
      "import { renderToString } from 'react-dom/server';\n\nexport const exported = renderToString;\n",
    ],
  ])('bans importing %s', async (_name, code) => {
    await expectViolation(code, 'src/shared/editor/render.ts', BOUNDARIES, 'forbiddenPackage');
  });

  it.each(['process.env.X', 'window.location', 'document.title', 'fetch("/x")'])(
    'bans %s',
    async (expression) => {
      await expectViolation(
        `export const value = ${expression};\n`,
        'src/shared/helpers/env.ts',
        GLOBALS,
      );
    },
  );
});

describe('module table', () => {
  it('bans model importing conventions', async () => {
    await expectViolation(
      "import { roles } from '@/shared/conventions';\n\nexport const exported = roles;\n",
      'src/shared/model/uses-conventions.ts',
      BOUNDARIES,
      'forbidden',
    );
  });

  it('bans calendar importing anything', async () => {
    await expectViolation(
      "import { thing } from '@/shared/helpers';\n\nexport const exported = thing;\n",
      'src/shared/calendar/uses-helpers.ts',
      BOUNDARIES,
      'forbidden',
    );
  });

  it('bans strings importing anything', async () => {
    await expectViolation(
      "import { thing } from '@/shared/helpers';\n\nexport const exported = thing;\n",
      'src/shared/strings/uses-helpers.ts',
      BOUNDARIES,
      'forbidden',
    );
  });

  it('bans editor importing timing', async () => {
    await expectViolation(
      "import { solve } from '@/shared/timing';\n\nexport const exported = solve;\n",
      'src/shared/editor/uses-timing.ts',
      BOUNDARIES,
      'forbidden',
    );
  });

  it('lets editor import strings', async () => {
    await expectClean(
      "import { strings } from '@/shared/strings';\n\nexport const exported = strings;\n",
      'src/shared/editor/uses-strings.ts',
    );
  });

  it('lets timing import model only as a type', async () => {
    await expectViolation(
      "import { schema } from '@/shared/model';\n\nexport const exported = schema;\n",
      'src/shared/timing/runtime-model.ts',
      BOUNDARIES,
      'typeOnly',
    );
    await expectClean(
      "import type { Event } from '@/shared/model';\n\nexport type Wrapped = Event;\n",
      'src/shared/timing/type-model.ts',
    );
    await expectClean(
      "import { type Event } from '@/shared/model';\n\nexport type Wrapped = Event;\n",
      'src/shared/timing/inline-type-model.ts',
    );
  });

  it('bans timing importing conventions', async () => {
    await expectViolation(
      "import type { Roles } from '@/shared/conventions';\n\nexport type Wrapped = Roles;\n",
      'src/shared/timing/uses-conventions.ts',
      BOUNDARIES,
      'forbidden',
    );
  });

  it('bans client importing server', async () => {
    await expectViolation(
      "import { repo } from '@/server/repo';\n\nexport const exported = repo;\n",
      'src/client/components/uses-server.tsx',
      BOUNDARIES,
      'clientToServer',
    );
  });

  it('bans a use client file in src/app importing server', async () => {
    await expectViolation(
      "'use client';\n\nimport { repo } from '@/server/repo';\n\nexport const exported = repo;\n",
      'src/app/author/panel.tsx',
      BOUNDARIES,
      'clientToServer',
    );
    await expectClean(
      "import { repo } from '@/server/repo';\n\nexport const exported = repo;\n",
      'src/app/author/data.ts',
    );
  });

  it('treats src/instrumentation.ts as app code', async () => {
    await expectClean(
      "export async function register(): Promise<void> {\n  await import('@/server/startup/database-ready');\n}\n",
      'src/instrumentation.ts',
    );
    await expectViolation(
      "import { run } from '../scripts/cleanup';\n\nexport const exported = run;\n",
      'src/instrumentation.ts',
      BOUNDARIES,
      'forbidden',
    );
  });

  it('treats src/proxy.ts as app code', async () => {
    await expectClean(
      "import { check } from '@/server/http/public-rate-limit';\n\nexport const exported = check;\n",
      'src/proxy.ts',
    );
    await expectViolation(
      "import { run } from '../scripts/cleanup';\n\nexport const exported = run;\n",
      'src/proxy.ts',
      BOUNDARIES,
      'forbidden',
    );
  });

  it('bans app importing scripts and scripts importing app', async () => {
    await expectViolation(
      "import { run } from '../../../scripts/cleanup';\n\nexport const exported = run;\n",
      'src/app/author/uses-scripts.ts',
      BOUNDARIES,
      'forbidden',
    );
    await expectViolation(
      "import { thing } from '@/client/components/thing';\n\nexport const exported = thing;\n",
      'scripts/uses-client.ts',
      BOUNDARIES,
      'forbidden',
    );
  });

  it('bans the Supabase client outside src/server and scripts', async () => {
    await expectViolation(
      "import { createClient } from '@supabase/supabase-js';\n\nexport const exported = createClient;\n",
      'src/client/reader/supabase.ts',
      BOUNDARIES,
      'forbiddenPackage',
    );
    await expectClean(
      "import 'server-only';\nimport { createClient } from '@supabase/supabase-js';\n\nexport const exported = createClient;\n",
      'src/server/supabase.ts',
    );
  });

  it('requires import "server-only" first in src/server files', async () => {
    await expectViolation(
      'export const value = 1;\n',
      'src/server/no-guard.ts',
      BOUNDARIES,
      'serverOnly',
    );
    await expectViolation(
      'export const value = 1;\n',
      'src/server/helpers/no-guard.ts',
      BOUNDARIES,
      'serverOnly',
    );
  });
});

describe('a side may import its own helpers', () => {
  it.each([
    [
      'src/server/repo.ts',
      "import 'server-only';\nimport { key } from '@/server/helpers/key';\n\nexport const exported = key;\n",
    ],
    [
      'src/client/components/widget.tsx',
      "import { focus } from '@/client/helpers/focus';\n\nexport const exported = focus;\n",
    ],
    [
      'src/app/author/page-data.ts',
      "import { key } from '@/server/helpers/key';\n\nexport const exported = key;\n",
    ],
    [
      'src/app/author/other-data.ts',
      "import { focus } from '@/client/helpers/focus';\n\nexport const exported = focus;\n",
    ],
    [
      'scripts/cleanup.ts',
      "import { key } from '@/server/helpers/key';\n\nexport const exported = key;\n",
    ],
  ])('allows %s', async (filePath, code) => {
    await expectClean(code, filePath);
  });

  it('still bans client and use client files importing server helpers', async () => {
    const code = "import { key } from '@/server/helpers/key';\n\nexport const exported = key;\n";
    await expectViolation(code, 'src/client/components/widget.tsx', BOUNDARIES, 'clientToServer');
    await expectViolation(
      `'use client';\n\n${code}`,
      'src/app/author/panel.tsx',
      BOUNDARIES,
      'clientToServer',
    );
  });
});

describe('fixtures', () => {
  it('may be imported only by test files', async () => {
    const code = "import { cases } from '@/shared/fixtures';\n\nexport const exported = cases;\n";
    await expectViolation(
      code,
      'src/shared/timing/uses-fixtures.ts',
      BOUNDARIES,
      'fixturesOnlyTests',
    );
    await expectViolation(code, 'src/server/uses-fixtures.ts', BOUNDARIES, 'fixturesOnlyTests');
    await expectClean(
      "import { expect, it } from 'vitest';\n\nimport { cases } from '@/shared/fixtures';\n\nit('uses fixtures', () => {\n  expect(cases).toBeDefined();\n});\n",
      'src/shared/timing/uses-fixtures.test.ts',
    );
  });
});

describe('helpers are leaf files', () => {
  it.each([
    [
      'src/shared/helpers/bad.ts',
      "import { x } from '@/shared/calendar';\n\nexport const exported = x;\n",
    ],
    ['src/shared/helpers/bad.ts', "import { x } from './other';\n\nexport const exported = x;\n"],
    [
      'src/server/helpers/bad.ts',
      "import 'server-only';\nimport { x } from '@/shared/helpers';\n\nexport const exported = x;\n",
    ],
    [
      'src/client/helpers/bad.ts',
      "import { x } from '@/shared/helpers';\n\nexport const exported = x;\n",
    ],
    [
      'src/client/helpers/bad.ts',
      "import { x } from '@/app/thing';\n\nexport const exported = x;\n",
    ],
  ])('bans %s importing app code', async (filePath, code) => {
    await expectViolation(code, filePath, BOUNDARIES, 'helperLeaf');
  });

  it('allows a helper to use built-ins and its own test to import it', async () => {
    await expectClean(
      'export const first = <T>(items: readonly T[]): T | undefined => items[0];\n',
      'src/shared/helpers/first.ts',
    );
    await expectClean(
      "import { expect, it } from 'vitest';\n\nimport { first } from './first';\n\nit('reads the first item', () => {\n  expect(first([1])).toBe(1);\n});\n",
      'src/shared/helpers/first.test.ts',
    );
  });
});

describe('public entry points', () => {
  it('bans deep imports into another module', async () => {
    await expectViolation(
      "import { add } from '@/shared/calendar/internal/add';\n\nexport const exported = add;\n",
      'src/shared/model/deep.ts',
      BOUNDARIES,
      'deepImport',
    );
    await expectViolation(
      "import { add } from '@/shared/calendar/index';\n\nexport const exported = add;\n",
      'src/shared/model/deep-index.ts',
      BOUNDARIES,
      'deepImport',
    );
  });

  it('bans relative imports across modules', async () => {
    await expectViolation(
      "import { add } from '../calendar';\n\nexport const exported = add;\n",
      'src/shared/model/relative.ts',
      BOUNDARIES,
      'relativeCross',
    );
  });

  it('bans internal files importing their own index', async () => {
    await expectViolation(
      "import { other } from './index';\n\nexport const exported = other;\n",
      'src/shared/timing/internal.ts',
      BOUNDARIES,
      'selfIndex',
    );
    await expectViolation(
      "import { other } from '@/shared/timing';\n\nexport const exported = other;\n",
      'src/shared/timing/internal.ts',
      BOUNDARIES,
      'selfIndex',
    );
    await expectClean("export { other } from './other';\n", 'src/shared/timing/index.ts');
  });
});

describe('test support folders', () => {
  it('fails a non-test file that imports from a testing folder', async () => {
    await expectViolation(
      "import { createMockClient } from './testing/mock-client';\n\nexport const exported = createMockClient;\n",
      'src/server/repo/places.ts',
      BOUNDARIES,
      'testingOnlyTests',
    );
  });

  it('allows test files and other testing files', async () => {
    await expectClean(
      "import { createMockClient } from './testing/mock-client';\n\nexport const exported = createMockClient;\n",
      'src/server/repo/places.test.ts',
    );
    await expectClean(
      "import 'server-only';\n\nimport { createMockClient } from './mock-client';\n\nexport const exported = createMockClient;\n",
      'src/server/repo/testing/contract.ts',
    );
  });
});

describe('import cycles', () => {
  it('fails files that import each other', async () => {
    const real = new ESLint({
      cwd: root,
      ignore: false,
      overrideConfig: [
        tseslint.configs.disableTypeChecked,
        { files: ['**/*.{ts,tsx}'], languageOptions: { parserOptions: { projectService: false } } },
      ],
    });
    const results = await real.lintFiles(['eslint-rules/fixtures/cycle-*.ts']);
    expect(results).toHaveLength(2);
    for (const result of results) {
      expect(result.messages.map((message) => message.ruleId)).toContain('import/no-cycle');
    }
  });
});

describe('general rules', () => {
  it.each([
    ['eqeqeq', 'export const same = (a: number, b: number) => a == b;\n'],
    ['curly', 'export const run = (a: boolean) => {\n  if (a) return 1;\n  return 2;\n};\n'],
    ['no-console', "export const run = () => {\n  console.log('x');\n};\n"],
    ['@typescript-eslint/ban-ts-comment', '// @ts-ignore\nexport const value: number = "x";\n'],
    ['@typescript-eslint/no-explicit-any', 'export const value: any = 1;\n'],
    [
      '@typescript-eslint/no-non-null-assertion',
      'export const first = (items: number[]) => items[0]!;\n',
    ],
    ['import/no-default-export', 'export default function run() {}\n'],
  ])('reports %s', async (ruleId, code) => {
    await expectViolation(code, 'src/shared/helpers/general.ts', ruleId);
  });

  it('allows default exports in Next.js route files', async () => {
    await expectClean(
      'export default function Page() {\n  return <main>Hello</main>;\n}\n',
      'src/app/(public)/other/page.tsx',
    );
  });
});

describe('a clean file passes', () => {
  it('lets a model file use calendar, types, and helpers', async () => {
    await expectClean(
      [
        "import { addDays } from '@/shared/calendar';",
        "import { first } from '@/shared/helpers';",
        "import type { Row } from '@/shared/types';",
        '',
        'export const firstDay = (rows: readonly Row[]): unknown => {',
        '  const row = first(rows);',
        '  return row === undefined ? undefined : addDays(row, 1);',
        '};',
        '',
      ].join('\n'),
      'src/shared/model/first-day.ts',
    );
  });

  it('lets app, client, and scripts import what the table allows', async () => {
    await expectClean(
      [
        "import { Widget } from '@/client/components/widget';",
        "import { load } from '@/server/load';",
        "import { thing } from '@/shared/model';",
        '',
        'export const page = [Widget, load, thing];',
        '',
      ].join('\n'),
      'src/app/author/page-data.ts',
    );
    await expectClean(
      "import { thing } from '@/shared/model';\n\nexport const exported = thing;\n",
      'src/client/reader/cookie.ts',
    );
    await expectClean(
      "import { load } from '@/server/load';\nimport { thing } from '@/shared/model';\n\nexport const exported = [load, thing];\n",
      'scripts/cleanup.ts',
    );
  });
});
