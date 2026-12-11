import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ContinueLine, ContinueReading } from './continue-reading';
import { HowItWorks } from './how-it-works';
import { LifeCard } from './life-card';
import cardStyles from './life-card.module.css';
import { LifeTabs } from './life-tabs';
import { LinkList } from './link-list';

const ALI = '00000000-0000-4000-8000-000000000001';
const ISOLATE = /<bdi lang="ar" dir="rtl"[^>]*>([^<]*)<\/bdi>/g;
const isolated = (html: string) => [...html.matchAll(ISOLATE)].map((match) => match[1] ?? '');

const card = {
  href: `/r/3/lives/${ALI}/read`,
  id: ALI,
  name: 'ʿAlī',
  arabic: 'علي',
  honorific: undefined,
  entityType: 'person',
  honorificKey: 'companion',
  avatarKey: null,
  summary: 'Raised in the Prophet’s house; the fourth caliph.',
  events: 38,
  lifespan: { ah: '23 BH – 40 AH', ce: '600 – 661 CE' },
} as const;

describe('LifeCard', () => {
  const html = renderToStaticMarkup(<LifeCard {...card} />);

  it('links to the life, and shows its name, years and number of events', () => {
    expect(html).toContain(`href="/r/3/lives/${ALI}/read"`);
    expect(html).toContain('ʿAlī');
    expect(html).toContain('38 events');
    expect(html).toContain('<span class="date-ah">23 BH – 40 AH</span>');
    expect(html).toContain('Raised in the Prophet’s house; the fourth caliph.');
  });

  it('isolates the Arabic name that the display setting chooses, and shows no second Arabic line', () => {
    expect(isolated(html)).toEqual(['علي']);
  });

  it('clamps the summary by class: two lines, and three on the featured card', () => {
    const summaryClass = (extra: { feature: boolean }) =>
      /<span class="([^"]*)">Raised/.exec(
        renderToStaticMarkup(<LifeCard {...card} {...extra} />),
      )?.[1] ?? '';
    const classes = (feature: boolean) => summaryClass({ feature }).split(' ').filter(Boolean);
    expect(classes(false)).toEqual([cardStyles.summary]);
    expect(classes(true)).toEqual([cardStyles.summary, cardStyles.summaryFeature]);
  });

  it('puts the avatar, the name and the years in the card before the summary', () => {
    const order = ['<svg', 'name-latin', 'date-ah', 'Raised'];
    const positions = order.map((part) => html.indexOf(part));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(positions.every((position) => position >= 0)).toBe(true);
  });

  it('is a row without the summary when compact', () => {
    const row = renderToStaticMarkup(<LifeCard {...card} compact />);
    expect(row).not.toContain(cardStyles.summary ?? '?');
    expect(row).not.toContain('Raised');
    expect(isolated(row)).toEqual(['علي']);
    expect(row).not.toContain(cardStyles.tile ?? '?');
    expect(html).toContain(cardStyles.tile ?? '?');
  });

  it('says "1 event" for one, and leaves out the years it does not have', () => {
    const one = renderToStaticMarkup(<LifeCard {...card} events={1} lifespan={null} />);
    expect(one).toContain('1 event<');
    expect(one).not.toContain('date-ah');
  });

  it('shows the honorific forms after the name when the life has one', () => {
    const forms = { ligature: 'ﷺ', english: 'peace be upon him', abbreviation: '(pbuh)' };
    const named = renderToStaticMarkup(<LifeCard {...card} honorific={forms} />);
    expect(named).toContain('honorific-english');
    expect(isolated(named)).toEqual(['علي', 'ﷺ']);
  });

  it('has no Arabic for a name with no Arabic form', () => {
    const plain = renderToStaticMarkup(<LifeCard {...card} name="Umayyads" arabic={undefined} />);
    expect(isolated(plain)).toEqual([]);
  });

  it('keeps the room of the summary for a card that has none', () => {
    const plain = renderToStaticMarkup(<LifeCard {...card} summary={null} />);
    expect(plain).toMatch(new RegExp(`<span class="${cardStyles.summary ?? '?'} *"></span>`));
  });

  it('shows the avatar of the life’s kind instead of a first letter', () => {
    const companion = 'M26 11 L30 22 L41 26 L30 30 L26 41 L22 30 L11 26 L22 22 Z';
    expect(html).toContain(companion);
    const polity = renderToStaticMarkup(
      <LifeCard
        {...card}
        name="Umayyads"
        arabic={undefined}
        entityType="polity"
        honorificKey={null}
      />,
    );
    expect(polity).toContain('M17 38 V27');
    expect(polity).not.toContain(companion);
    expect(polity).not.toContain('>U<');
  });
});

describe('LifeTabs', () => {
  const tabs = [
    { id: 'person', label: 'People', panel: <p>Ali</p> },
    { id: 'polity', label: 'Empires', panel: <p>Umayyads</p> },
  ];
  const html = renderToStaticMarkup(<LifeTabs tabs={tabs} />);

  it('renders every panel on the server, with only the first one showing', () => {
    expect(html).toContain('<p>Ali</p>');
    expect(html).toContain('<p>Umayyads</p>');
    expect(html.match(/ hidden=""/g)).toHaveLength(1);
    expect(html.indexOf('hidden=""')).toBeGreaterThan(html.indexOf('<p>Ali</p>'));
  });

  it('has real buttons, one pressed, and a link to all lives', () => {
    expect(html.match(/<button type="button"[^>]* aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/<button /g)).toHaveLength(2);
    expect(html).toContain('href="/lives"');
    expect(html).toContain('Start reading');
  });

  it('has no buttons when there is only one kind of life', () => {
    const single = renderToStaticMarkup(<LifeTabs tabs={tabs.slice(0, 1)} />);
    expect(single).not.toContain('<button');
    expect(single).toContain('<p>Ali</p>');
  });
});

describe('LinkList', () => {
  it('lists the links with their notes', () => {
    const html = renderToStaticMarkup(
      <LinkList
        heading="Or open a weave"
        items={[
          {
            id: 'a',
            href: '/r/3/weave?entities=x&mode=lanes',
            title: 'The four caliphs',
            meta: '4 lives',
          },
        ]}
      />,
    );
    expect(html).toContain('Or open a weave');
    expect(html).toContain('href="/r/3/weave?entities=x&amp;mode=lanes"');
    expect(html).toContain('The four caliphs');
    expect(html).toContain('4 lives ›');
  });
});

describe('HowItWorks', () => {
  it('names the three steps', () => {
    const html = renderToStaticMarkup(<HowItWorks />);
    for (const step of ['Read one life', 'Weave in others', 'Jump to any moment']) {
      expect(html).toContain(step);
    }
    expect(html.match(/<li /g)).toHaveLength(3);
  });
});

describe('the line of Continue reading', () => {
  const target = {
    scope: 'life',
    id: ALI,
    name: 'Muhammed',
    arabic: undefined,
    honorific: undefined,
    title: 'Marriages',
    position: 1,
    total: 119,
    href: '/r/3/lives/x/read',
  } as const;
  /** The words of the line with the markup taken out (the space round a separator is the line's gap). */
  const words = (html: string) =>
    html
      .replaceAll(/<[^>]+>/g, '')
      .replaceAll('\u00a0', ' ')
      .replaceAll(/\s*·\s*/g, ' · ');

  it('puts one separator between the parts, and none at an end', () => {
    expect(words(renderToStaticMarkup(<ContinueLine target={target} />))).toBe(
      'Muhammed · 1 of 119 · Marriages',
    );
  });

  it('leaves out an empty part and its separator', () => {
    expect(words(renderToStaticMarkup(<ContinueLine target={{ ...target, title: '' }} />))).toBe(
      'Muhammed · 1 of 119',
    );
  });

  it('puts each separator at the end of the part before it, so a wrapped line never starts with one', () => {
    const html = renderToStaticMarkup(<ContinueLine target={target} />);
    expect(html).toMatch(/Muhammed[^]*?<span[^>]*aria-hidden="true">[^<]*·<\/span><\/span><span/);
    expect(html.match(/·/g)).toHaveLength(2);
  });
});

describe('ContinueReading', () => {
  it('has nothing in the server HTML, which is the same for every reader', () => {
    const index = { lives: { [ALI]: { name: 'ʿAlī', total: 38 } }, paths: {} };
    expect(renderToStaticMarkup(<ContinueReading index={index} release={3} />)).toBe('');
  });
});
