import { describe, expect, it } from 'vitest';

import { createRoleRepo } from './roles';
import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';

describe('role repository', () => {
  it('list hides archived roles unless asked, ordered by key', async () => {
    const hidden = createMockClient(respond([{ key: 'leader' }]));
    expect(await createRoleRepo(hidden.db).list()).toEqual([{ key: 'leader' }]);
    expect(hidden.queries).toEqual([
      expectedQuery(
        'roles',
        ['select'],
        ['is', 'archived_at', null],
        ['order', 'key'],
        ['range', 0, 999],
      ),
    ]);
    const all = createMockClient(respond([]));
    await createRoleRepo(all.db).list({ includeArchived: true });
    expect(all.queries).toEqual([
      expectedQuery('roles', ['select'], ['order', 'key'], ['range', 0, 999]),
    ]);
  });

  it('get reads one role by key', async () => {
    const { db, queries } = createMockClient(respond(null));
    expect(await createRoleRepo(db).get('witness')).toBeNull();
    expect(queries).toEqual([
      expectedQuery('roles', ['select'], ['eq', 'key', 'witness'], ['maybeSingle']),
    ]);
  });

  it('insertCustom always writes is_builtin as false', async () => {
    const { db, queries } = createMockClient(respond({ key: 'envoy' }));
    await createRoleRepo(db).insertCustom({
      key: 'envoy',
      label: 'Envoy',
      timing_property: 'exists_during',
    });
    expect(queries).toEqual([
      expectedQuery(
        'roles',
        [
          'insert',
          { key: 'envoy', label: 'Envoy', timing_property: 'exists_during', is_builtin: false },
        ],
        ['select'],
        ['single'],
      ),
    ]);
  });

  it('insertCustom cannot be tricked into a built-in role', async () => {
    const { db, queries } = createMockClient(respond({ key: 'envoy' }));
    const sneaky = { key: 'envoy', label: 'Envoy', timing_property: 'none', is_builtin: true };
    await createRoleRepo(db).insertCustom(sneaky);
    expect(queries[0]?.calls[0]).toEqual({
      method: 'insert',
      args: [expect.objectContaining({ is_builtin: false })],
    });
  });

  it('update sends only the patch and reports an immutable-column refusal', async () => {
    const ok = createMockClient(respond({ key: 'envoy' }));
    await createRoleRepo(ok.db).update('envoy', { label: 'Messenger' });
    expect(ok.queries).toEqual([
      expectedQuery(
        'roles',
        ['update', { label: 'Messenger' }],
        ['eq', 'key', 'envoy'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
    const refused = createMockClient(
      respondError('23001', 'column roles.timing_property is immutable'),
    );
    await expect(createRoleRepo(refused.db).update('envoy', { label: 'x' })).rejects.toMatchObject({
      kind: 'immutable',
    });
  });

  it('has no delete: roles are archived', () => {
    const repo = createRoleRepo(createMockClient().db);
    expect(Object.keys(repo).filter((name) => /delete|remove/i.test(name))).toEqual([]);
  });
});
