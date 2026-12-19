import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { SimilarEntityCandidate } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AuthorCheckProvider } from './author-check';
import { newEventWithRoute } from './author-routes';
import { EntityEditor } from './entity-editor';
import { savedPerson } from './testing/builders';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/author/entities',
}));

const text = strings.author.entity.editor;

const other: SimilarEntityCandidate = {
  id: '00000000-0000-4000-8000-0000000000c1',
  entityType: 'person',
  readiness: 'draft',
  displayName: 'Abū Bakr',
  aliases: [],
  names: { version: 1, english: 'Abū Bakr' },
  summary: null,
  honorificKey: null,
  imageryPolicy: 'default',
};

function render(props: Omit<Parameters<typeof EntityEditor>[0], 'events' | 'sources'>): string {
  return renderToStaticMarkup(
    <AuthorCheckProvider>
      <EntityEditor events={[]} sources={[]} {...props} />
    </AuthorCheckProvider>,
  );
}

describe('the entity editor for a new entity', () => {
  it('offers the five name parts of a person, Arabic right to left, and a draft that is not saved', () => {
    const html = render({ entityType: 'person', data: null, others: [] });
    for (const label of Object.values(text.names.parts)) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(/<input[^>]*dir="rtl"[^>]*lang="ar"/);
    expect(html).toContain('New person');
    expect(html).toContain(text.notSaved);
    expect(html).toContain(strings.author.readiness.badge.draftNew);
    expect(html).toContain('3 · Birth and death');
    expect(html).toContain('+ Birth date');
    expect(html).toContain('+ Death date');
    expect(html).toContain('+ Age at death');
    expect(html).not.toContain(strings.author.readiness.markReady);
  });

  it('has no Their events section until the entity is saved', () => {
    const html = render({ entityType: 'person', data: null, others: [] });
    expect(html).not.toContain(text.sections.events);
  });

  it('has no lifespan bounds to show until the entity is saved', () => {
    const html = render({ entityType: 'person', data: null, others: [] });
    expect(html).not.toContain(strings.author.bounds.lifespan);
  });

  it('has an About section, with the editor’s modes', () => {
    const html = render({ entityType: 'person', data: null, others: [] });
    expect(html).toContain(text.sections.about);
    expect(html).toContain(strings.richTextEditor.modes.preview);
  });

  it('names a polity’s lifespan by founding and end, with no person-only name parts', () => {
    const html = render({ entityType: 'polity', data: null, others: [] });
    expect(html).toContain('3 · Founding and end');
    expect(html).toContain('+ Founding date');
    expect(html).not.toContain(text.names.parts.ism);
    expect(html).toContain('Pictures of this polity');
  });

  it('lets a group, and not a person, still exist today', () => {
    const checkbox = (html: string) => /<input type="checkbox"[^>]*>/.exec(html)?.[0] ?? '';
    expect(checkbox(render({ entityType: 'group', data: null, others: [] }))).not.toContain(
      'disabled',
    );
    expect(checkbox(render({ entityType: 'person', data: null, others: [] }))).toContain(
      'disabled',
    );
  });

  it('takes the honorifics and image choices from the conventions', () => {
    const html = render({ entityType: 'person', data: null, others: [] });
    expect(html).toContain('Companion (raḍiya Allāhu ʿanhu)');
    expect(html).toContain('The Prophet ﷺ');
    expect(html).toContain('Not allowed (default)');
    expect(html).toContain('Readers choose how it is written');
  });
});

describe('the entity editor for a saved person', () => {
  const html = render({ entityType: 'person', data: savedPerson(), others: [other] });

  it('shows the name, its state, and that it is saved', () => {
    expect(html).toContain('<h1');
    expect(html).toContain('>Abu Bakr</h1>');
    expect(html).toContain(text.saved);
    expect(html).toContain(strings.author.readiness.markReady);
  });

  it('offers to archive or merge a saved entity, and not a new one', () => {
    expect(html).toContain(text.aside.archive.open);
    expect(render({ entityType: 'person', data: null, others: [] })).not.toContain(
      text.aside.archive.open,
    );
  });

  it('has a place in the aside for the lifespan as the rules place it', () => {
    expect(html).toContain(strings.author.bounds.lifespan);
  });

  it('shows each rule as a sentence with what it means, and a way to change or remove it', () => {
    expect(html).toContain('Born sometime between 572 CE and 574 CE');
    expect(html).toContain('Means: Sometime between 572 CE and 574 CE.');
    expect(html).toContain('Died aged 63, in lunar years');
    expect(html).toContain(strings.author.entity.rules.edit);
    expect(html).toContain(strings.author.entity.rules.remove);
  });

  it('fixes the kind of entity once it is created', () => {
    expect(html).toMatch(/<select[^>]*disabled/);
    expect(html).toContain(text.type.kindFixed);
  });

  it('lists every name form readers will find it by, and warns about a similar name', () => {
    expect(html).toContain('How readers will find this person');
    expect(html).toContain('al-ʿAtīq');
    expect(html).toContain('Abū Bakr');
    expect(html).toContain(text.aside.duplicates.heading);
    expect(html).toContain('“Abū Bakr” (draft) has a similar name. Merging is always your call.');
    expect(html).toContain(`href="/author/entities/${other.id}"`);
  });

  it('puts every Arabic string in a bidi isolate', () => {
    expect(html).toMatch(/<bdi lang="ar" dir="rtl"[^>]*>أبو بكر<\/bdi>/);
  });
});

describe('the entity editor for a saved entity', () => {
  it('ends with Their events and the Add events button', () => {
    const data = savedPerson();
    const html = render({ entityType: 'person', data, others: [] });
    expect(html).toContain(text.sections.events);
    expect(html).toContain(text.events.empty);
    expect(html).toContain(`href="${newEventWithRoute(data.id)}"`);
  });
});

describe('the preview link of the entity editor', () => {
  it('opens the life’s reading page in the preview tab, once the person is saved', () => {
    const data = savedPerson();
    const html = render({ entityType: 'person', data, others: [] });
    expect(html).toContain(`href="/author/preview/v2/lives/${data.id}/read"`);
    expect(html).toMatch(/target="tw-preview"[^>]*>Preview<\/a>/);
  });

  it('is not there for a person that is not saved, which the preview does not have', () => {
    expect(render({ entityType: 'person', data: null, others: [] })).not.toContain('tw-preview');
  });
});
