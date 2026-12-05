// A setting for the scripts the author runs by hand (`npm run cleanup`, `npm run backup`): the
// environment first, then the author's own `.env` files. The one place that reads them.
import { existsSync, readFileSync } from 'node:fs';
import process from 'node:process';

import { readDotenvValue } from './local-db-policy.mjs';

/** The author's own files; the environment beats them. */
export const ENV_FILES = ['.env.local', '.env'];

const readIfExists = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : undefined);

/** The value of `name`, trimmed, or `undefined` when it is unset or blank everywhere. */
export function setting(name, { env = process.env, files = ENV_FILES, read = readIfExists } = {}) {
  const fromEnv = env[name];
  if (fromEnv !== undefined && fromEnv.trim() !== '') {
    return fromEnv.trim();
  }
  for (const file of files) {
    const text = read(file);
    if (text !== undefined) {
      const value = readDotenvValue(text, name);
      if (value !== undefined && value.trim() !== '') {
        return value.trim();
      }
    }
  }
  return undefined;
}
