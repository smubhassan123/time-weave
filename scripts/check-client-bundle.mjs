// ADR 0004, hand check 7: after `next build`, neither Supabase key may appear in the files that
// are sent to the browser (`.next/static`). Run it with both keys in the environment, so the
// search is meaningful: `npm run build && npm run check:bundle`.
//
// It never prints a key value, only the name of the key and the file it was found in.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const KEY_VARIABLES = ['SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
// Text that only service-role code has any reason to contain.
const FORBIDDEN_TEXT = ['service_role'];
const MIN_KEY_LENGTH = 16;

function* filesIn(directory) {
  for (const name of readdirSync(directory)) {
    const file = path.join(directory, name);
    if (statSync(file).isDirectory()) {
      yield* filesIn(file);
    } else {
      yield file;
    }
  }
}

function fail(message) {
  console.error(`check:bundle FAILED: ${message}`);
  process.exit(1);
}

const directory = path.resolve(process.argv[2] ?? '.next/static');
try {
  if (!statSync(directory).isDirectory()) {
    throw new Error('not a directory');
  }
} catch {
  fail(`${directory} does not exist. Run \`npm run build\` first.`);
}

const needles = [];
for (const name of KEY_VARIABLES) {
  const value = process.env[name]?.trim() ?? '';
  if (value.length < MIN_KEY_LENGTH) {
    fail(
      `${name} must be set to a value of at least ${MIN_KEY_LENGTH} characters, so the search means something. A dummy value is fine.`,
    );
  }
  needles.push({ label: name, text: value });
}
for (const text of FORBIDDEN_TEXT) {
  needles.push({ label: `the text "${text}"`, text });
}

const findings = [];
let scanned = 0;
for (const file of filesIn(directory)) {
  scanned += 1;
  const content = readFileSync(file, 'latin1');
  for (const needle of needles) {
    if (content.includes(needle.text)) {
      findings.push(`${needle.label} found in ${path.relative(process.cwd(), file)}`);
    }
  }
}

if (scanned === 0) {
  fail(`${directory} holds no files, so nothing was checked.`);
}
if (findings.length > 0) {
  fail(`a secret reached the browser bundle:\n- ${findings.join('\n- ')}`);
}
process.stdout.write(
  `check:bundle ok: ${scanned} files in ${path.relative(process.cwd(), directory)} are clean.\n`,
);
