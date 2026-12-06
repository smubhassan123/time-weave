import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { roleKeySchema, roleTimingPropertySchema } from '@/shared/model';

import { CENTRAL_FIGURE_ROLE, centralFigureOf, customRoleSchema, starterRoles } from './roles';

const MIGRATIONS = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url));

/** The `insert into public.roles (...) values` rows of every migration, read as text. */
function seededRoles() {
  const sql = readdirSync(MIGRATIONS)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => readFileSync(`${MIGRATIONS}${file}`, 'utf8'))
    .join('\n');
  const rows = [
    ...sql.matchAll(/insert into public\.roles \(([^)]*)\) values([\s\S]*?)(?:on conflict|;)/g),
  ];
  expect(rows.length).toBeGreaterThan(0);
  return rows.flatMap(([, columns, values]) => {
    expect(columns?.replace(/\s/g, '')).toBe('key,label,timing_property,is_builtin');
    return [
      ...(values ?? '').matchAll(/\('([^']*)',\s*'([^']*)',\s*'([^']*)',\s*(true|false)\)/g),
    ].map(([, key, label, timingProperty, isBuiltin]) => ({
      key,
      label,
      timingProperty,
      isBuiltin,
    }));
  });
}

describe('starter roles', () => {
  it('have valid unique keys', () => {
    const keys = starterRoles.map((role) => role.key);
    for (const key of keys) {
      expect(roleKeySchema.safeParse(key).success).toBe(true);
    }
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('every role declares a timing property', () => {
    for (const role of starterRoles) {
      expect(roleTimingPropertySchema.safeParse(role.timingProperty).success).toBe(true);
    }
  });

  it('match the seed rows in the migrations', () => {
    expect(seededRoles()).toEqual(starterRoles.map((role) => ({ ...role, isBuiltin: 'true' })));
  });
});

describe('the central figure role', () => {
  it('is a starter role with the key, label and timing the migration seeds', () => {
    expect(starterRoles).toContainEqual({
      key: CENTRAL_FIGURE_ROLE,
      label: 'Central figure',
      timingProperty: 'exists_during',
    });
    expect(CENTRAL_FIGURE_ROLE).toBe('central-figure');
    expect(seededRoles()).toContainEqual({
      key: CENTRAL_FIGURE_ROLE,
      label: 'Central figure',
      timingProperty: 'exists_during',
      isBuiltin: 'true',
    });
  });
});

describe('centralFigureOf', () => {
  const part = (entityId: string, roleKey: string) => ({ entityId, roleKey });

  it('picks the person who is the one central figure of an event', () => {
    expect(centralFigureOf([part('ali', 'combatant'), part('muhammad', CENTRAL_FIGURE_ROLE)])).toBe(
      'muhammad',
    );
  });

  it('still picks them when they hold another role too', () => {
    expect(
      centralFigureOf([
        part('muhammad', 'commander'),
        part('muhammad', CENTRAL_FIGURE_ROLE),
        part('ali', 'combatant'),
      ]),
    ).toBe('muhammad');
  });

  it('picks neither of two central figures', () => {
    expect(
      centralFigureOf([part('muhammad', CENTRAL_FIGURE_ROLE), part('ali', CENTRAL_FIGURE_ROLE)]),
    ).toBeNull();
  });

  it('picks no one when there is no central figure', () => {
    expect(centralFigureOf([])).toBeNull();
    expect(centralFigureOf([part('ali', 'combatant')])).toBeNull();
  });
});

describe('custom role schema', () => {
  const role = { key: 'scribe', label: 'Scribe', timingProperty: 'exists_during' };

  it('accepts a role with a property, with or without an Arabic label', () => {
    expect(customRoleSchema.safeParse(role).success).toBe(true);
    expect(customRoleSchema.safeParse({ ...role, labelAr: 'كاتب' }).success).toBe(true);
  });

  it('rejects a role without a timing property', () => {
    expect(customRoleSchema.safeParse({ key: 'scribe', label: 'Scribe' }).success).toBe(false);
  });

  it('rejects an unknown property, a bad key, a blank label, and an extra field', () => {
    expect(customRoleSchema.safeParse({ ...role, timingProperty: 'always' }).success).toBe(false);
    expect(customRoleSchema.safeParse({ ...role, key: 'Scribe_1' }).success).toBe(false);
    expect(customRoleSchema.safeParse({ ...role, label: ' ' }).success).toBe(false);
    expect(customRoleSchema.safeParse({ ...role, isBuiltin: true }).success).toBe(false);
  });
});
