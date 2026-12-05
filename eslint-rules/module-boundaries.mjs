import path from 'node:path';

/**
 * Enforces the module table in AGENTS.md section 2 (import boundaries).
 *
 * A file is classified into a module from its path. Every import is resolved by path
 * arithmetic only (no file system access), so the rule works on files that do not exist
 * yet, which is what the lint fixture tests rely on.
 */

const SHARED_MODULES = [
  'helpers',
  'calendar',
  'types',
  'strings',
  'model',
  'conventions',
  'timing',
  'editor',
  'authoring',
  'fixtures',
];
const ALL_SHARED = SHARED_MODULES.map((name) => `shared/${name}`);

/** Which modules each module may import (AGENTS.md section 2). Anything missing is forbidden. */
const ALLOWED = {
  'shared/helpers': [],
  'shared/calendar': [],
  'shared/types': [],
  'shared/strings': [],
  'shared/model': ['shared/calendar', 'shared/types', 'shared/helpers'],
  'shared/conventions': ['shared/model', 'shared/calendar', 'shared/helpers'],
  'shared/timing': ['shared/calendar', 'shared/model', 'shared/helpers'],
  'shared/editor': ['shared/model', 'shared/helpers', 'shared/strings'],
  'shared/authoring': [
    'shared/model',
    'shared/conventions',
    'shared/calendar',
    'shared/helpers',
    'shared/strings',
  ],
  'shared/fixtures': ['shared/model', 'shared/conventions', 'shared/calendar', 'shared/helpers'],
  'shared/other': [],
  'server/helpers': [],
  'client/helpers': [],
  server: [...ALL_SHARED, 'server/helpers'],
  client: [...ALL_SHARED, 'client/helpers'],
  app: [...ALL_SHARED, 'server', 'server/helpers', 'client', 'client/helpers'],
  scripts: [...ALL_SHARED, 'server', 'server/helpers'],
};

/** Imports that must be `import type` when they cross into the given module. */
const TYPE_ONLY = { 'shared/timing': ['shared/model'] };

const HELPER_MODULES = new Set(['shared/helpers', 'server/helpers', 'client/helpers']);

const DATE_LIBRARIES = [
  'date-fns',
  'date-fns-tz',
  '@date-fns/tz',
  '@date-fns/utc',
  'dayjs',
  'moment',
  'moment-timezone',
  'luxon',
  'js-joda',
  '@js-joda/core',
  '@js-joda/timezone',
  '@internationalized/date',
  '@js-temporal/polyfill',
  'temporal-polyfill',
  'temporal-spec',
  'spacetime',
  'date-and-time',
];

const TEST_FILE = /\.test\.(ts|tsx|mts)$/;
/** A `testing/` folder holds test support (mocks and contracts) that only tests may import. */
const TESTING_DIR = /(^|\/)testing\//;
const INDEX_FILE = /^index\.(ts|tsx|mts)$/;

function toPosix(value) {
  return value.split(path.sep).join('/');
}

/** Classifies a repo-relative path (posix) into a module id, or null when it is not managed. */
export function moduleOf(rel) {
  const parts = rel.split('/');
  if (parts[0] === 'scripts') {
    return 'scripts';
  }
  if (parts[0] !== 'src') {
    return null;
  }
  // The server start-up hook and the proxy sit at the root of src and are app code: they may import the server.
  if (parts.length === 2 && /^(instrumentation|proxy)\.(ts|tsx|mts)$/.test(parts[1] ?? '')) {
    return 'app';
  }
  switch (parts[1]) {
    case 'shared':
      return SHARED_MODULES.includes(parts[2] ?? '') ? `shared/${parts[2]}` : 'shared/other';
    case 'server':
      return parts[2] === 'helpers' ? 'server/helpers' : 'server';
    case 'client':
      return parts[2] === 'helpers' ? 'client/helpers' : 'client';
    case 'app':
      return 'app';
    default:
      return null;
  }
}

function packageName(specifier) {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? specifier);
}

function resolveRelative(fileRel, specifier) {
  if (specifier.startsWith('@/')) {
    return path.posix.normalize(`src/${specifier.slice(2)}`);
  }
  if (specifier.startsWith('.')) {
    return path.posix.normalize(path.posix.join(path.posix.dirname(fileRel), specifier));
  }
  return null;
}

/** Drops the extension and a trailing /index so that entry points compare equal. */
function stripEntry(rel) {
  return rel.replace(/\.(ts|tsx|mts|js|mjs)$/, '').replace(/\/index$/, '');
}

function hasUseClient(program) {
  for (const statement of program.body) {
    if (statement.type === 'ExpressionStatement' && typeof statement.directive === 'string') {
      if (statement.directive === 'use client') {
        return true;
      }
    } else {
      break;
    }
  }
  return false;
}

export const moduleBoundaries = {
  meta: {
    type: 'problem',
    schema: [],
    docs: { description: 'Enforce the module import boundaries from AGENTS.md section 2.' },
    messages: {
      forbidden:
        'Module "{{from}}" may not import module "{{to}}". See the table in AGENTS.md section 2.',
      typeOnly: 'Module "{{from}}" may only use `import type` for "{{to}}".',
      relativeCross:
        'Import across modules with the alias (for example "@/shared/model"), not a relative path.',
      deepImport:
        'Import "{{to}}" through its public entry "@/shared/{{name}}", not a path inside it.',
      selfIndex: 'Files inside a module never import their own index.ts. Use a relative import.',
      fixturesOnlyTests: 'Only *.test.ts files may import src/shared/fixtures.',
      helperLeaf:
        'Helper files import nothing from the app (src or scripts), including other helpers.',
      clientToServer: 'Client code and "use client" files never import src/server.',
      forbiddenPackage: '"{{name}}" may not be imported here: {{reason}}.',
      dateLibrary: 'Date libraries are banned. All date logic lives in src/shared/calendar.',
      serverOnly: 'Every file in src/server must begin with `import "server-only";`.',
      testingOnlyTests:
        'Files in a testing/ folder are test support: only *.test.ts files and other testing/ files may import them.',
    },
  },
  create(context) {
    const filename = toPosix(context.filename);
    const cwd = toPosix(context.cwd);
    const fileRel = path.posix.relative(cwd, filename);
    if (fileRel.startsWith('..')) {
      return {};
    }
    const own = moduleOf(fileRel);
    const baseName = path.posix.basename(fileRel);
    const isTest = TEST_FILE.test(baseName);
    const isIndex = INDEX_FILE.test(baseName);
    let clientFile = own === 'client' || own === 'client/helpers';
    let useClient = false;

    function checkPackage(node, specifier) {
      const name = packageName(specifier);
      if (DATE_LIBRARIES.includes(name)) {
        context.report({ node, messageId: 'dateLibrary' });
        return;
      }
      const toReport = (reason) =>
        context.report({ node, messageId: 'forbiddenPackage', data: { name: specifier, reason } });
      const isSupabase = name.startsWith('@supabase/');
      if (isSupabase && own !== 'server' && own !== 'server/helpers' && own !== 'scripts') {
        toReport('the Supabase client lives only in src/server and scripts');
        return;
      }
      if (own?.startsWith('shared/') && !isTest) {
        if (name === 'next' || name === 'server-only') {
          toReport('src/shared is pure and never touches Next.js or server-only');
        } else if (specifier === 'react-dom/server') {
          toReport('src/shared is pure and never uses react-dom server APIs');
        }
      }
      if (clientFile && name === 'server-only') {
        toReport('client code never imports server-only');
      }
    }

    function check(node, specifier, isType) {
      if (typeof specifier !== 'string') {
        return;
      }
      const targetRel = resolveRelative(fileRel, specifier);
      if (targetRel === null) {
        checkPackage(node, specifier);
        return;
      }
      if (!isTest && !TESTING_DIR.test(fileRel) && TESTING_DIR.test(targetRel)) {
        context.report({ node, messageId: 'testingOnlyTests' });
        return;
      }
      if (own === null) {
        return;
      }
      const target = moduleOf(targetRel);
      const targetManaged = target !== null;

      if (HELPER_MODULES.has(own) && !isTest) {
        const sibling =
          isIndex &&
          specifier.startsWith('./') &&
          path.posix.dirname(targetRel) === path.posix.dirname(fileRel);
        if (targetManaged && !sibling) {
          context.report({ node, messageId: 'helperLeaf' });
        }
        return;
      }
      if (!targetManaged) {
        return;
      }

      if (target === own) {
        if (own.startsWith('shared/') && !isIndex && stripEntry(targetRel) === `src/${own}`) {
          context.report({ node, messageId: 'selfIndex' });
        }
        return;
      }

      if (target === 'shared/fixtures' && !isTest) {
        context.report({ node, messageId: 'fixturesOnlyTests' });
        return;
      }
      if ((clientFile || useClient) && (target === 'server' || target === 'server/helpers')) {
        context.report({ node, messageId: 'clientToServer' });
        return;
      }
      const allowed = ALLOWED[own] ?? [];
      if (!allowed.includes(target) && !(isTest && target === 'shared/fixtures')) {
        context.report({ node, messageId: 'forbidden', data: { from: own, to: target } });
        return;
      }
      if (TYPE_ONLY[own]?.includes(target) && !isType) {
        context.report({ node, messageId: 'typeOnly', data: { from: own, to: target } });
        return;
      }
      if (specifier.startsWith('.')) {
        context.report({ node, messageId: 'relativeCross' });
        return;
      }
      if (target.startsWith('shared/')) {
        const name = target.slice('shared/'.length);
        if (stripEntry(targetRel) !== `src/shared/${name}` || /\/index(\.\w+)?$/.test(specifier)) {
          context.report({ node, messageId: 'deepImport', data: { to: target, name } });
        }
      }
    }

    return {
      Program(program) {
        useClient = hasUseClient(program);
        clientFile = clientFile || useClient;
        if (own === 'server' || own === 'server/helpers') {
          const first = program.body[0];
          const ok =
            isTest ||
            (first?.type === 'ImportDeclaration' &&
              first.source.value === 'server-only' &&
              first.specifiers.length === 0);
          if (!ok) {
            context.report({ node: first ?? program, messageId: 'serverOnly' });
          }
        }
      },
      ImportDeclaration(node) {
        const isType =
          node.importKind === 'type' ||
          (node.specifiers.length > 0 &&
            node.specifiers.every(
              (specifier) =>
                specifier.type === 'ImportSpecifier' && specifier.importKind === 'type',
            ));
        check(node.source, node.source.value, isType);
      },
      ExportNamedDeclaration(node) {
        if (node.source) {
          check(node.source, node.source.value, node.exportKind === 'type');
        }
      },
      ExportAllDeclaration(node) {
        check(node.source, node.source.value, node.exportKind === 'type');
      },
      ImportExpression(node) {
        if (node.source.type === 'Literal') {
          check(node.source, node.source.value, false);
        }
      },
      TSImportType(node) {
        const literal = node.argument?.literal ?? node.argument;
        if (literal?.type === 'Literal') {
          check(literal, literal.value, true);
        }
      },
    };
  },
};
