import { describe, expect, it } from 'vitest';

import { workspaceEditSchema } from '@/shared/model';

import { planSourceEdit } from './source-edit';
import { formOfSource, newSourceForm, versionOfSourceForm } from './source-form';
import type { SourceForm } from './source-form';

const ID = '00000000-0000-4000-8000-0000000000b1';
const FILE = '00000000-0000-4000-8000-0000000000f1';

const filled = (patch: Partial<SourceForm> = {}): SourceForm => ({
  ...newSourceForm(),
  title: ' Sīrat Ibn Hishām ',
  author: 'Ibn Hishām',
  url: 'https://example.com/sira',
  ...patch,
});

describe('a source form', () => {
  it('saves a new source as one edit, with what is blank written as none and the title trimmed', () => {
    const plan = planSourceEdit(filled({ locator: '  ', note: '' }), null, ID);
    if (!plan.ok || plan.edit === null) {
      throw new Error('expected an edit');
    }
    const edit = workspaceEditSchema.parse(plan.edit);
    expect(edit.summary).toBe('Created source “Sīrat Ibn Hishām”');
    expect(edit.operations).toEqual([
      {
        op: 'save_source',
        sourceId: ID,
        version: {
          kind: 'book',
          title: 'Sīrat Ibn Hishām',
          author: 'Ibn Hishām',
          locator: null,
          assetId: null,
          url: 'https://example.com/sira',
          note: null,
        },
      },
    ]);
  });

  it('needs a title and a web address that is http or https', () => {
    expect(planSourceEdit(filled({ title: '  ' }), null, ID)).toEqual({
      ok: false,
      errors: { title: expect.any(String) as unknown },
    });
    expect(planSourceEdit(filled({ url: 'javascript:alert(1)' }), null, ID)).toMatchObject({
      ok: false,
      errors: { url: expect.any(String) as unknown },
    });
  });

  it('is nothing to save when nothing changed, and keeps the attached PDF through a round trip', () => {
    const form = filled({ assetId: FILE });
    const data = { id: ID, revision: 1, version: versionOfSourceForm(form) };
    const saved = formOfSource(data);
    expect(saved.assetId).toBe(FILE);
    expect(planSourceEdit(saved, saved, ID)).toEqual({ ok: true, edit: null });
    expect(planSourceEdit({ ...saved, assetId: '' }, saved, ID)).toMatchObject({
      ok: true,
      edit: { summary: 'Edited source “Sīrat Ibn Hishām”' },
    });
  });
});
