import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import prettier from 'eslint-config-prettier/flat';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import tseslint from 'typescript-eslint';

import { timeWeavePlugin } from './eslint-rules/index.mjs';

const SOURCE = ['src/**/*.{ts,tsx}', 'scripts/**/*.{ts,tsx}'];
const TEST = '**/*.test.{ts,tsx}';

// Files where Next.js requires a default export.
const NEXT_DEFAULT_EXPORT_FILES = [
  'src/app/**/{page,layout,template,loading,error,global-error,not-found,default}.{ts,tsx}',
  'src/app/**/route.ts',
  'src/app/**/{sitemap,robots,manifest,icon,apple-icon,opengraph-image,twitter-image}.{ts,tsx}',
  'src/{middleware,proxy,instrumentation}.ts',
  '*.config.{ts,mjs}',
];

const DATE_MESSAGE = 'Dates live in src/shared/calendar (audit timestamps in src/server only).';
const DATE_GLOBALS = [
  { name: 'Date', message: DATE_MESSAGE },
  { name: 'Temporal', message: DATE_MESSAGE },
];
const GLOBAL_OBJECTS = '/^(globalThis|window|self)$/';
const INTL_SYNTAX = [
  {
    selector: "MemberExpression[object.name='Intl'][property.name='DateTimeFormat']",
    message: DATE_MESSAGE,
  },
  {
    selector: "MemberExpression[object.name='Intl'][property.value='DateTimeFormat']",
    message: DATE_MESSAGE,
  },
  {
    selector: `MemberExpression[object.object.name=${GLOBAL_OBJECTS}][object.property.name='Intl'][property.name='DateTimeFormat']`,
    message: DATE_MESSAGE,
  },
];

/** `globalThis.Math`, `window.Math`, and `self.Math` (also with a string key) for each name. */
function globalObjectSyntax(names, message) {
  return names.flatMap((name) => [
    {
      selector: `MemberExpression[object.name=${GLOBAL_OBJECTS}][property.name='${name}']`,
      message,
    },
    {
      selector: `MemberExpression[object.name=${GLOBAL_OBJECTS}][property.value='${name}']`,
      message,
    },
  ]);
}

const PURITY_MESSAGE = 'src/shared is pure: no I/O, environment, or browser globals.';
const PURITY_NAMES = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'fetch',
  'process',
];
const PURITY_GLOBALS = PURITY_NAMES.map((name) => ({ name, message: PURITY_MESSAGE }));
const ARITHMETIC_MESSAGE =
  'src/shared/timing uses exact BigInt or rational arithmetic, never floating point.';
const ARITHMETIC_GLOBALS = ['parseFloat', 'Number', 'Math'].map((name) => ({
  name,
  message: ARITHMETIC_MESSAGE,
}));

/**
 * One block per file group. `no-restricted-globals` and `no-restricted-syntax` replace (not
 * merge) between blocks, so every block lists its complete set and the more specific blocks
 * come later.
 * - dates: 'banned' | 'audit' (only `Date`, for audit timestamps in src/server) | 'allowed'
 */
function restrictions(files, { dates, purity = false, arithmetic = false }) {
  const globals = [
    ...(dates === 'banned' ? DATE_GLOBALS : []),
    ...(dates === 'audit' ? DATE_GLOBALS.filter(({ name }) => name !== 'Date') : []),
    ...(purity ? PURITY_GLOBALS : []),
    ...(arithmetic ? ARITHMETIC_GLOBALS : []),
  ];
  const syntax = [
    ...(dates === 'allowed' ? [] : INTL_SYNTAX),
    ...globalObjectSyntax(
      globals.map(({ name }) => name).filter((name) => !PURITY_NAMES.includes(name)),
      'Do not reach a banned global through globalThis, window, or self.',
    ),
  ];
  // A severity-only entry would inherit the previous block's options, so use 'off' when empty.
  const asRule = (entries) => (entries.length === 0 ? 'off' : ['error', ...entries]);
  return {
    files,
    rules: {
      'no-restricted-globals': asRule(globals),
      'no-restricted-syntax': asRule(syntax),
    },
  };
}

export default defineConfig([
  globalIgnores([
    '.next/**',
    'out/**',
    'coverage/**',
    'node_modules/**',
    'next-env.d.ts',
    'src/shared/types/database.ts',
    // Deliberately rule-breaking files used by eslint-rules/lint-rules.test.ts.
    'eslint-rules/fixtures/**',
  ]),
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },

  js.configs.recommended,
  ...nextVitals,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  // The plugin itself is registered by eslint-config-next; only the strict rule set is added.
  { files: ['**/*.{jsx,tsx}'], rules: jsxA11y.flatConfigs.strict.rules },

  {
    files: ['**/*.{ts,tsx,mts}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  {
    plugins: { 'time-weave': timeWeavePlugin },
    rules: {
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-unused-private-class-members': 'error',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',

      'import/first': 'error',
      'import/newline-after-import': 'error',
      'import/no-duplicates': 'error',
      'import/no-self-import': 'error',
      'import/no-cycle': 'error',
      'import/no-mutable-exports': 'error',
      'import/no-default-export': 'error',
      'import/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          pathGroups: [{ pattern: '@/**', group: 'internal' }],
          pathGroupsExcludedImportTypes: ['builtin'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
    },
  },

  {
    files: ['**/*.{ts,tsx,mts}'],
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true, 'ts-check': false },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/consistent-type-exports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },

  // Plain JavaScript config files cannot use type information.
  { files: ['**/*.{js,mjs,cjs}'], extends: [tseslint.configs.disableTypeChecked] },

  // Next.js requires default exports from route files and config files only.
  { files: NEXT_DEFAULT_EXPORT_FILES, rules: { 'import/no-default-export': 'off' } },

  // Module boundaries, server-only, and date libraries (eslint-rules/module-boundaries.mjs).
  { files: SOURCE, rules: { 'time-weave/module-boundaries': 'error' } },

  // Dates, purity, and exact arithmetic.
  restrictions(SOURCE, { dates: 'banned' }),
  restrictions(['src/server/**/*.{ts,tsx}'], { dates: 'audit' }),
  restrictions(['src/shared/**/*.{ts,tsx}'], { dates: 'banned', purity: true }),
  restrictions(['src/shared/**/' + TEST], { dates: 'banned' }),
  restrictions(['src/shared/calendar/**/*.{ts,tsx}'], { dates: 'allowed', purity: true }),
  restrictions(['src/shared/calendar/**/' + TEST], { dates: 'allowed' }),
  restrictions(['src/shared/timing/**/*.{ts,tsx}'], {
    dates: 'banned',
    purity: true,
    arithmetic: true,
  }),
  restrictions(['src/shared/timing/**/' + TEST], { dates: 'banned', arithmetic: true }),

  prettier,

  // eslint-config-prettier switches `curly` off; `all` does not conflict with Prettier.
  { rules: { curly: ['error', 'all'] } },
]);
