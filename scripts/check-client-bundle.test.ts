import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('./check-client-bundle.mjs', import.meta.url));
const ANON = 'dummy-anon-key-0123456789';
const SERVICE = 'dummy-service-role-key-9876543210';

let directory: string;

function run(env: Record<string, string>) {
  const result = spawnSync(process.execPath, [script, directory], {
    env: { PATH: process.env.PATH ?? '', NODE_ENV: 'test', ...env },
    encoding: 'utf8',
  });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

const keys = { SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE };

describe('check-client-bundle', () => {
  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), 'bundle-'));
    mkdirSync(path.join(directory, 'chunks'));
    writeFileSync(path.join(directory, 'chunks', 'app.js'), 'console.log("hello");');
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('passes for a clean bundle', () => {
    const { code, output } = run(keys);
    expect(code).toBe(0);
    expect(output).toContain('clean');
  });

  it.each([
    ['SUPABASE_ANON_KEY', ANON],
    ['SUPABASE_SERVICE_ROLE_KEY', SERVICE],
  ])('fails when %s appears in a nested file, and never prints the value', (name, value) => {
    writeFileSync(path.join(directory, 'chunks', 'leak.js'), `var k="${value}";`);
    const { code, output } = run(keys);
    expect(code).toBe(1);
    expect(output).toContain(name);
    expect(output).toContain('leak.js');
    expect(output).not.toContain(value);
  });

  it('fails when the text service_role appears', () => {
    writeFileSync(path.join(directory, 'app.js'), 'const role = "service_role";');
    const { code, output } = run(keys);
    expect(code).toBe(1);
    expect(output).toContain('service_role');
  });

  it('fails when a key is not set, instead of searching for nothing', () => {
    const { code, output } = run({ SUPABASE_ANON_KEY: ANON });
    expect(code).toBe(1);
    expect(output).toContain('SUPABASE_SERVICE_ROLE_KEY must be set');
  });

  it('fails when the directory is missing or empty', () => {
    rmSync(path.join(directory, 'chunks'), { recursive: true });
    expect(run(keys).code).toBe(1);
    rmSync(directory, { recursive: true });
    const { code, output } = run(keys);
    expect(code).toBe(1);
    expect(output).toContain('npm run build');
  });
});
