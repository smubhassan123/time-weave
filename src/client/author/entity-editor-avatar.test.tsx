// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authorApi } from '@/client/api/author-api';
import type { EntityEditorData } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { EntityEditor } from './entity-editor';
import { savedPerson } from './testing/builders';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/author/entities',
}));
vi.mock('@/client/api/author-api', async (importOriginal) => {
  const original = await importOriginal<{ authorApi: typeof authorApi }>();
  return { authorApi: { ...original.authorApi, saveEdit: vi.fn() } };
});

const text = strings.author.entity.editor;
const avatars = text.avatar;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  // Every other call the editor makes on opening finds no server, and answers with an error.
  vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
  vi.mocked(authorApi.saveEdit).mockResolvedValue({
    ok: false,
    error: { code: 'network', message: 'No answer', details: [] },
  });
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
  vi.unstubAllGlobals();
});

const open = async (data: EntityEditorData) => {
  await act(() => {
    root.render(
      <AuthorCheckProvider>
        <EntityEditor
          entityType={data.entityType}
          data={data}
          others={[]}
          events={[]}
          sources={[]}
        />
      </AuthorCheckProvider>,
    );
    return Promise.resolve();
  });
};

const radio = (name: string) =>
  [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find((input) =>
    input.closest('label')?.textContent.includes(name),
  );
const radioKeys = () =>
  [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')].map(
    (input) => input.value,
  );
const chosen = () =>
  [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(
    (input) => input.checked,
  )?.value;

const chooseHonorific = (key: string) => {
  const select = [...container.querySelectorAll('select')].find(
    (candidate) =>
      candidate.closest('div')?.querySelector('label')?.textContent === text.type.honorific,
  );
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, key);
    select?.dispatchEvent(new Event('change', { bubbles: true }));
  });
};

const save = async () => {
  await act(() => {
    container
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    return Promise.resolve();
  });
};

const withAvatar = (avatarKey: string | null) => {
  const data = savedPerson();
  return { ...data, version: { ...data.version, avatarKey } };
};

describe('the avatar in the entity editor', () => {
  it('reloads a saved avatar key as the chosen avatar, and the default when there is none', async () => {
    await open(withAvatar('star-ten'));
    expect(chosen()).toBe('star-ten');
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    await open(withAvatar(null));
    expect(chosen()).toBe('star');
  });

  it('saves the chosen avatar with the rest of the form', async () => {
    await open(withAvatar(null));
    act(() => {
      radio(avatars.names['star-badr'])?.click();
    });
    await save();
    expect(authorApi.saveEdit).toHaveBeenCalledTimes(1);
    expect(authorApi.saveEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        operations: [
          expect.objectContaining({
            op: 'save_entity',
            version: expect.objectContaining({
              honorificKey: 'companion',
              avatarKey: 'star-badr',
            }) as unknown,
          }) as unknown,
        ],
      }),
      expect.anything(),
    );
  });

  it('saves a return to the default as no avatar', async () => {
    await open(withAvatar('star-badr'));
    act(() => {
      radio(avatars.names.star)?.click();
    });
    await save();
    expect(authorApi.saveEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        operations: [
          expect.objectContaining({
            version: expect.objectContaining({ avatarKey: null }) as unknown,
          }) as unknown,
        ],
      }),
      expect.anything(),
    );
  });

  it('drops a chosen avatar, and says so, when a new honorific no longer includes it', async () => {
    await open(withAvatar('star-caliph'));
    expect(radioKeys()).toContain('star-caliph');
    chooseHonorific('');
    expect(radioKeys()).toEqual(['line', 'point', 'ring', 'arc']);
    expect(chosen()).toBe('line');
    expect(container.textContent).toContain(
      avatars.dropped.replace('{avatar}', avatars.names['star-caliph']),
    );
    await save();
    expect(authorApi.saveEdit).toHaveBeenCalledWith(
      expect.objectContaining({
        operations: [
          expect.objectContaining({
            version: expect.objectContaining({ honorificKey: null, avatarKey: null }) as unknown,
          }) as unknown,
        ],
      }),
      expect.anything(),
    );
  });

  it('keeps a chosen avatar, with no note, when the new honorific still includes it', async () => {
    await open(withAvatar('rosette-family'));
    chooseHonorific('companion-female');
    expect(chosen()).toBe('rosette-family');
    expect(container.textContent).not.toContain(
      avatars.dropped.replace('{avatar}', avatars.names['rosette-family']),
    );
  });
});
