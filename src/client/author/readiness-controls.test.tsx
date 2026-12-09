// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ApiResult } from '@/client/api/api-fetch';
import { authorApi } from '@/client/api/author-api';
import { polyfillDialog } from '@/client/components/testing/dialog';
import { reloadPage } from '@/client/helpers/reload-page';
import type { ComparisonEditorData, DiscardPreview, Readiness } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { FeaturedEditor } from './featured-editor';
import { CONSISTENT } from './testing/overview';
import { COMPARISON_ID, pathOptions, savedComparison } from './testing/paths';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/author/featured',
}));
vi.mock('@/client/api/author-api', () => ({
  authorApi: {
    check: vi.fn(),
    saveEdit: vi.fn(),
    saveEditUnchecked: vi.fn(),
    discardPreview: vi.fn(),
  },
}));
vi.mock('@/client/helpers/reload-page', () => ({ reloadPage: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.readiness;
const unsavedText = strings.author.discardUnsaved;
const titleLabel = strings.author.featured.editor.about.title;

let container: HTMLElement;
let root: Root;

const entities = pathOptions().entities.map(({ id, entityType, readiness, displayName }) => ({
  id,
  entityType,
  readiness,
  displayName,
}));

async function mount(readiness: Readiness, pin: ComparisonEditorData['pin']) {
  await act(async () => {
    root.render(
      <AuthorCheckProvider>
        <FeaturedEditor data={savedComparison({ readiness, pin })} entities={entities} />
      </AuthorCheckProvider>,
    );
    await Promise.resolve();
  });
}

/** The buttons of the readiness row, by their words, and the badge in the header. */
const readinessButtons = (): string[] =>
  [...container.querySelectorAll('div[class*="readiness"] button')].map(
    (candidate) => candidate.textContent,
  );
const badge = (): string | undefined =>
  container.querySelector('h1')?.nextElementSibling?.textContent;
const button = (label: string): HTMLButtonElement => {
  const found = [...container.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === label,
  );
  if (found === undefined) {
    throw new Error(`no button ${label}`);
  }
  return found;
};
const click = (element: HTMLElement) =>
  act(async () => {
    element.click();
    await Promise.resolve();
  });
const titleInput = (): HTMLInputElement => {
  const found = [...container.querySelectorAll('input')].find(
    (candidate) =>
      container.querySelector(`label[for="${candidate.id}"]`)?.textContent === titleLabel,
  );
  if (found === undefined) {
    throw new Error('no title field');
  }
  return found;
};
const typeTitle = (value: string) =>
  act(async () => {
    const input = titleInput();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });
const dialogText = () => container.querySelector('dialog')?.textContent ?? '';
const dialogButton = (label: string): HTMLButtonElement => {
  const found = [...container.querySelectorAll('dialog button')].find(
    (candidate) => candidate.textContent === label,
  );
  if (found === undefined) {
    throw new Error(`no dialog button ${label}`);
  }
  return found as HTMLButtonElement;
};

beforeAll(polyfillDialog);
beforeEach(() => {
  vi.mocked(authorApi.check).mockResolvedValue({ ok: true, data: CONSISTENT });
  vi.mocked(authorApi.saveEdit).mockResolvedValue({
    ok: true,
    data: { edit: { editId: 'e1', changedRecords: [], readinessChanges: [] }, check: CONSISTENT },
  } as never);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.clearAllMocks();
});

describe('the header and buttons of an editor, by where the item stands', () => {
  it('never published, a draft: "Draft · not on the site" and Mark ready to publish', async () => {
    await mount('draft', null);
    expect(badge()).toBe(text.badge.draftNew);
    expect(readinessButtons()).toEqual([text.markReady]);
    expect(container.textContent).not.toContain('Readers see release');
  });

  it('never published, ready: "Ready · goes live at next publish" and Back to draft', async () => {
    await mount('ready', null);
    expect(badge()).toBe(text.badge.readyNew);
    expect(readinessButtons()).toEqual([text.backToDraft]);
  });

  it('published with no changes: "Published" and Take off the site…', async () => {
    await mount('ready', { release: 3, changed: false });
    expect(badge()).toBe(text.badge.published);
    expect(readinessButtons()).toEqual([text.takeOff]);
    expect(container.textContent).toContain('Readers see release 3 until the next publish.');
  });

  it('published with changes saved and ready: the changes go live; Discard changes… and Take off the site…', async () => {
    await mount('ready', { release: 3, changed: true });
    expect(badge()).toBe(text.badge.publishedChanges);
    expect(readinessButtons()).toEqual([text.discardChanges, text.takeOff]);
  });

  it('published, now a draft: it leaves the site; Keep on the site and Discard changes…', async () => {
    await mount('draft', { release: 3, changed: false });
    expect(badge()).toBe(text.badge.publishedDraft);
    expect(readinessButtons()).toEqual([text.keepOn, text.discardChanges]);
  });

  it('never says "Move back to draft"', async () => {
    for (const [readiness, pin] of [
      ['draft', null],
      ['ready', null],
      ['ready', { release: 1, changed: true }],
      ['draft', { release: 1, changed: false }],
    ] as const) {
      await mount(readiness, pin);
      expect(container.textContent).not.toContain('Move back to draft');
    }
  });
});

describe('Take off the site…', () => {
  it('asks first, says what happens, and only then makes the item a draft', async () => {
    await mount('ready', { release: 3, changed: false });
    await click(button(text.takeOff));
    expect(dialogText()).toContain(
      '“Two companions” stays on the site until the next publish, then readers no longer see it.',
    );
    expect(badge()).toBe(text.badge.published);

    await click(dialogButton(text.takeOffConfirm.keep));
    expect(container.querySelector('dialog')).toBeNull();
    expect(badge()).toBe(text.badge.published);

    await click(button(text.takeOff));
    await click(dialogButton(text.takeOffConfirm.confirm));
    expect(badge()).toBe(text.badge.publishedDraft);
    // Nothing is written until Save, as for any change of readiness.
    expect(authorApi.saveEdit).not.toHaveBeenCalled();
    await click(button(strings.author.featured.editor.save));
    expect(vi.mocked(authorApi.saveEdit).mock.calls[0]?.[0].operations).toEqual([
      { op: 'set_readiness', type: 'featured_comparison', id: COMPARISON_ID, readiness: 'draft' },
    ]);
  });

  it('is put back with Keep on the site, which asks nothing', async () => {
    await mount('draft', { release: 3, changed: false });
    await click(button(text.keepOn));
    expect(container.querySelector('dialog')).toBeNull();
    expect(badge()).toBe(text.badge.published);
  });
});

describe('Discard changes…', () => {
  const preview: ApiResult<DiscardPreview> = {
    ok: true,
    data: { release: 3, fields: ['Title'], restored: [], removed: [], backOnSite: false },
  };

  it('shows what would change, writes nothing until Discard, then loads the item again', async () => {
    vi.mocked(authorApi.discardPreview).mockResolvedValue(preview);
    vi.mocked(authorApi.saveEditUnchecked).mockResolvedValue({
      ok: true,
      data: { edit: { editId: 'e1', changedRecords: [], readinessChanges: [] } },
    } as never);
    await mount('ready', { release: 3, changed: true });
    await click(button(text.discardChanges));

    expect(authorApi.discardPreview).toHaveBeenCalledWith({
      type: 'featured_comparison',
      id: COMPARISON_ID,
    });
    expect(dialogText()).toContain('Title');
    expect(dialogText()).toContain('goes back to release 3');
    expect(authorApi.saveEditUnchecked).not.toHaveBeenCalled();

    await click(dialogButton(strings.author.discard.keep));
    expect(authorApi.saveEditUnchecked).not.toHaveBeenCalled();
    expect(reloadPage).not.toHaveBeenCalled();

    await click(button(text.discardChanges));
    await click(dialogButton(strings.author.discard.confirm));
    expect(authorApi.saveEditUnchecked).toHaveBeenCalledWith({
      summary: 'Discarded changes to “Two companions”',
      operations: [{ op: 'revert_to_release', type: 'featured_comparison', id: COMPARISON_ID }],
    });
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it('says so when edits on the page that are not saved go too', async () => {
    vi.mocked(authorApi.discardPreview).mockResolvedValue(preview);
    await mount('ready', { release: 3, changed: true });
    await typeTitle('Another title');
    await click(button(text.discardChanges));
    expect(dialogText()).toContain(strings.author.discard.unsaved);
  });

  it('shows why when it cannot be done, and offers no Discard', async () => {
    vi.mocked(authorApi.discardPreview).mockResolvedValue({
      ok: false,
      error: { code: 'conflict', message: 'It has no changes since release 3.', details: [] },
    });
    await mount('ready', { release: 3, changed: true });
    await click(button(text.discardChanges));
    expect(dialogText()).toContain('It has no changes since release 3.');
    expect(
      [...container.querySelectorAll('dialog button')].map((candidate) => candidate.textContent),
    ).not.toContain(strings.author.discard.confirm);
  });

  it('is saved after the changes it would throw away: a save makes a published item "changed"', async () => {
    await mount('ready', { release: 3, changed: false });
    expect(badge()).toBe(text.badge.published);
    await typeTitle('Another title');
    await click(button(strings.author.featured.editor.save));
    expect(badge()).toBe(text.badge.publishedChanges);
    expect(readinessButtons()).toEqual([text.discardChanges, text.takeOff]);
  });
});

describe('Discard unsaved edits', () => {
  it('is not offered while nothing is unsaved', async () => {
    await mount('draft', null);
    expect(readinessButtons()).not.toContain(unsavedText.button);
  });

  it('asks first, then puts the form back as it was last saved, writing nothing', async () => {
    await mount('draft', null);
    await typeTitle('Another title');
    expect(readinessButtons()).toContain(unsavedText.button);

    await click(button(unsavedText.button));
    expect(dialogText()).toContain(unsavedText.body);
    expect(titleInput().value).toBe('Another title');

    await click(dialogButton(unsavedText.keep));
    expect(titleInput().value).toBe('Another title');

    await click(button(unsavedText.button));
    await click(dialogButton(unsavedText.confirm));
    expect(titleInput().value).toBe('Two companions');
    expect(readinessButtons()).not.toContain(unsavedText.button);
    expect(authorApi.saveEdit).not.toHaveBeenCalled();
    expect(authorApi.saveEditUnchecked).not.toHaveBeenCalled();
  });

  it('also takes back a change of readiness that was not saved', async () => {
    await mount('draft', { release: 3, changed: false });
    await click(button(text.keepOn));
    expect(badge()).toBe(text.badge.published);
    await click(button(unsavedText.button));
    await click(dialogButton(unsavedText.confirm));
    expect(badge()).toBe(text.badge.publishedDraft);
  });
});
