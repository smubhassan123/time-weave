/**
 * Pure decisions for `npm run dev`'s database step (scripts/ensure-local-db.mjs, ADR 0006).
 * No I/O here, so it is unit-tested.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '0.0.0.0']);

/**
 * True when `value` is an http(s) URL that points at this machine. Anything else, including a
 * value that is not a URL, is not local.
 */
export function isLocalUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return false;
  }
  return LOCAL_HOSTS.has(url.hostname.toLowerCase());
}

/**
 * Decides whether `npm run dev` should start and migrate the local Supabase stack.
 *
 * - `skipFlag` is the value of SKIP_LOCAL_DB: only "1" skips.
 * - `supabaseUrl` is SUPABASE_URL from the environment or `.env.local`. Unset or empty means
 *   "no choice made yet", which is the local default.
 *
 * Returns `{ run: true }` or `{ run: false, reason }`.
 */
export function decideLocalDb({ skipFlag, supabaseUrl }) {
  if (skipFlag?.trim() === '1') {
    return { run: false, reason: 'SKIP_LOCAL_DB=1' };
  }
  const url = supabaseUrl?.trim() ?? '';
  if (url === '') {
    return { run: true };
  }
  if (!isLocalUrl(url)) {
    return { run: false, reason: 'SUPABASE_URL does not point at this machine (hosted database)' };
  }
  return { run: true };
}

/**
 * Reads one variable from the text of a dotenv file: `NAME=value`, optional quotes, optional
 * `export `, `#` comment lines ignored. The last assignment wins. Returns undefined if absent.
 */
export function readDotenvValue(text, name) {
  let found;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) {
      continue;
    }
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (match?.[1] !== name) {
      continue;
    }
    let value = (match[2] ?? '').trim();
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.endsWith(quote) && value.length >= 2) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, '');
    }
    found = value;
  }
  return found;
}
