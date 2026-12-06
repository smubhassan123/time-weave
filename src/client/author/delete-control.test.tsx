// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { authorApi } from '@/client/api/author-api';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { authorRoutes } from './author-routes';
import { DeleteControl } from './delete-control';
import { CONSISTENT } from './testing/overview';

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/author/entities',
}));
vi.mock('@/client/api/author-api', () => ({
  authorApi: { check: vi.fn(), deleteEntity: vi.fn() },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = strings.author.entity.editor.aside.delete;
const ENTITY = '00000000-0000-4000-8000-0000000000a1';

let container: HTMLElement;
let root: Root;

async function mount(canDelete = true) {
  await act(async () => {
    root.render(
      <AuthorCheckProvider>
        <DeleteControl entityId={ENTITY} name="Abu Bakr" canDelete={canDelete} />
      </AuthorCheckProvider>,
    );
    await Promise.resolve();
  });
}

const button = (label: string): HTMLButtonElement => {
  const found = [...container.querySelectorAll('button')].find(
    (candidate) => candidate.textContent === label,
  );
  if (found === undefined) {
    throw new Error(`no button ${label}`);
  }
  return found;
};

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
    await Promise.resolve();
  });
}

async function type(value: string) {
  const input = container.querySelector('input');
  if (input === null) {
    throw new Error('no input');
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await Promise.resolve();
  });
}

beforeEach(() => {
  vi.mocked(authorApi.check).mockResolvedValue({ ok: true, data: CONSISTENT });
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

describe('Delete permanently', () => {
  it('is closed at first, and cannot be opened while something is unsaved', async () => {
    await mount(false);
    expect(button(text.open).disabled).toBe(true);
    expect(container.textContent).toContain(text.saveFirst);
    expect(container.querySelector('input')).toBeNull();
  });

  it('says it cannot be undone, and keeps the red button off until the name is typed', async () => {
    await mount();
    expect(container.querySelector('input')).toBeNull();
    await click(button(text.open));

    expect(container.textContent).toContain('This cannot be undone');
    expect(container.textContent).toContain('Type “Abu Bakr” to confirm');
    expect(button(text.delete).disabled).toBe(true);
    await type('Abu');
    expect(button(text.delete).disabled).toBe(true);
    await type('Abu Bakr');
    expect(button(text.delete).disabled).toBe(false);
  });

  it('deletes, reports the check, and goes to the list of entities', async () => {
    vi.mocked(authorApi.deleteEntity).mockResolvedValue({ ok: true, data: { check: CONSISTENT } });
    await mount();
    await click(button(text.open));
    await type('Abu Bakr');
    await click(button(text.delete));

    expect(authorApi.deleteEntity).toHaveBeenCalledWith(ENTITY);
    expect(router.push).toHaveBeenCalledWith(authorRoutes.entities);
  });

  it('says what stands in the way when the delete is refused, and stays on the page', async () => {
    vi.mocked(authorApi.deleteEntity).mockResolvedValue({
      ok: false,
      error: {
        code: 'conflict',
        message: 'The edit was not saved.',
        details: [{ path: 'release:r1', message: 'is release 2 that holds this entity' }],
      },
    });
    await mount();
    await click(button(text.open));
    await type('Abu Bakr');
    await click(button(text.delete));

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'It was not deleted. The edit was not saved.',
    );
    expect(container.textContent).toContain('1 kept release(s) still hold it.');
    expect(router.push).not.toHaveBeenCalled();
  });
});
