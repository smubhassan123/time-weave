import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { AuthorCheckProvider } from '@/client/author/author-check';
import { PERSON_ID, eventOptions } from '@/client/author/testing/events';
import { strings } from '@/shared/strings';

import NewEventPage from './page';

vi.mock('@/server/auth', () => ({ requireAuthorPage: () => Promise.resolve({ db: {} }) }));
vi.mock('@/server/author', () => ({
  loadAuthorEventEditor: () => Promise.resolve({ data: null, options: eventOptions() }),
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/author/events/new',
}));

const who = strings.author.event.editor.who;

async function render(search: Record<string, string | string[] | undefined>) {
  return renderToStaticMarkup(
    <AuthorCheckProvider>
      {await NewEventPage({ searchParams: Promise.resolve(search) })}
    </AuthorCheckProvider>,
  );
}

describe('the new event page', () => {
  it('lists the person in the address as a participant, with no role chosen yet', async () => {
    const html = await render({ with: PERSON_ID });
    expect(html).not.toContain(who.empty);
    expect(html).toContain('Move The Prophet up');
    expect(html).toContain(who.roleChoose);
  });

  it('starts with nobody when the address names no one, or something that is not an id', async () => {
    expect(await render({})).toContain(who.empty);
    expect(await render({ with: 'the-prophet' })).toContain(who.empty);
    expect(await render({ with: ['a', 'b'] })).toContain(who.empty);
  });
});
