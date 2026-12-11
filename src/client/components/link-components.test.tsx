import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { LinkNotice } from '@/shared/model';

import { ArchivedLink } from './archived-link';
import { DisplaySettingsButton } from './display-settings-button';
import { LinkNotices } from './link-notices';
import { ShareSection } from './share-section';

const pathname = vi.hoisted(() => ({ current: '/r/1/lives/a' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }));

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

describe('LinkNotices', () => {
  const moved: LinkNotice['moved'] = {
    from: 'Siege of Medina',
    to: { title: 'Battle of the Trench', href: `/r/4/events/${B}` },
  };

  it('says nothing when the link brought no notice', () => {
    expect(renderToStaticMarkup(<LinkNotices notice={null} />)).toBe('');
  });

  it('tells the reader the edition is retired, with a way to put the notice away', () => {
    const html = renderToStaticMarkup(<LinkNotices notice={{ edition: true, moved: null }} />);
    expect(html).toContain(
      'This link was made for an earlier edition of the data. You’re seeing the latest edition, so some dates may have been refined since it was shared.',
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('>Got it</button>');
    expect(html).not.toContain('merged');
  });

  it('names the item that was merged away and links the one it was merged into', () => {
    const html = renderToStaticMarkup(<LinkNotices notice={{ edition: false, moved }} />);
    expect(html).toContain('“Siege of Medina” was merged into ');
    expect(html).toContain(`<a class="_to_`);
    expect(html).toContain(`href="/r/4/events/${B}"`);
    expect(html).toContain(
      '>Battle of the Trench</a>, so we’ve brought you here. Old links keep working.',
    );
    expect(html).not.toContain('Got it');
  });

  it('shows both when the link had both problems', () => {
    const html = renderToStaticMarkup(<LinkNotices notice={{ edition: true, moved }} />);
    expect(html.match(/role="status"/g)).toHaveLength(2);
  });

  it('says a period of weave v2 is not in the edition, so it is left out', () => {
    const html = renderToStaticMarkup(
      <LinkNotices notice={{ edition: false, moved: null, unknownPeriod: true }} />,
    );
    expect(html).toContain('The period in this link is not in this edition, so it is left out.');
    expect(html).not.toContain('Got it');
  });

  it('says what weave v2 left out of years: beside a period, and not years', () => {
    const period = renderToStaticMarkup(
      <LinkNotices notice={{ edition: false, moved: null, periodAndYears: true }} />,
    );
    expect(period).toContain('This link names a period and years, so only the period is shown.');
    const unread = renderToStaticMarkup(
      <LinkNotices notice={{ edition: false, moved: null, unreadableYears: true }} />,
    );
    expect(unread).toContain('The years in this link could not be read, so they are left out.');
    expect(unread).not.toContain('Got it');
    const everyone = renderToStaticMarkup(
      <LinkNotices notice={{ edition: false, moved: null, everyoneNeedsWindow: true }} />,
    );
    expect(everyone).toContain('Everyone’s events need a period or years, so the weave is shown.');
    const both = renderToStaticMarkup(
      <LinkNotices
        notice={{ edition: false, moved: null, unknownPeriod: true, periodAndYears: true }}
      />,
    );
    expect(both.match(/role="status"/g)).toHaveLength(2);
  });
});

describe('ArchivedLink', () => {
  const html = renderToStaticMarkup(<ArchivedLink title="The Lost Tribe" />);

  it('names what was retired, and is a page, not an error', () => {
    expect(html).toContain('<h1');
    expect(html).toContain('“The Lost Tribe” is no longer in the collection');
  });

  it('leads on to the start and to the lives', () => {
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/lives"');
  });
});

describe('ShareSection', () => {
  const props = {
    address: `/r/7/weave?entities=${A},${B}&mode=lanes&notice=edition`,
    origin: 'https://time-weave.test',
    settings: { dates: 'ce', ages: 'solar' },
    lines: ['Khadījah and ʿAlī', 'About 20 years in view, with your calendar and age choices'],
  } as const;
  const html = renderToStaticMarkup(<ShareSection {...props} />);

  it('offers the link to the view as it is, unpinned, with the reader’s display choices', () => {
    expect(html).toContain(
      `value="https://time-weave.test/latest/weave?entities=${A},${B}&amp;mode=lanes&amp;dates=ce&amp;ages=solar"`,
    );
    expect(html).toContain('readOnly');
    expect(html).toContain('>Copy link</button>');
    expect(html).toContain('>Share link</button>');
  });

  it('lists what whoever opens it sees', () => {
    expect(html).toContain('Whoever opens it sees');
    expect(html).toContain('<li>Khadījah and ʿAlī</li>');
    expect(html).toContain('<li>About 20 years in view, with your calendar and age choices</li>');
  });

  it('offers to keep the exact edition, off to start with', () => {
    expect(html).toContain('Keep this exact edition of the data');
    expect(html).toContain(
      'Useful for citing. If that edition is retired, the link opens the latest one with a note.',
    );
    expect(html).toMatch(/<input(?![^>]*\bchecked)[^>]*type="checkbox"/);
  });

  it('has no choice to keep the edition where the link always follows the latest release (reader v2, M80)', () => {
    const v2 = renderToStaticMarkup(
      <ShareSection
        {...props}
        address={`/r/7/v2/lives/${A}/read/${B}`}
        lines={[]}
        pinnable={false}
      />,
    );
    expect(v2).not.toContain('type="checkbox"');
    expect(v2).not.toContain('Keep this exact edition');
    expect(v2).not.toContain('Useful for citing');
    expect(v2).toContain(
      `value="https://time-weave.test/latest/v2/lives/${A}/read/${B}?dates=ce&amp;ages=solar"`,
    );
  });

  it('has no list for a page that says nothing about its view, and no download', () => {
    const bare = renderToStaticMarkup(<ShareSection {...props} lines={[]} />);
    expect(bare).not.toContain('Whoever opens it sees');
    expect(html).not.toMatch(/CSV|JSON|Download/);
  });
});

describe('DisplaySettingsButton sharing', () => {
  const dialogs = (html: string) => html.split('<dialog').slice(1);

  it('shares in a dialog of its own, opened by a Share button beside the settings button', () => {
    const html = renderToStaticMarkup(<DisplaySettingsButton>Settings</DisplaySettingsButton>);
    const [settings = '', share = ''] = dialogs(html);
    expect(dialogs(html)).toHaveLength(2);
    expect(settings).toContain('Display settings');
    expect(settings).not.toContain('Share this view');
    expect(share).toContain('>Share this view</h2>');
    expect(share).toContain('Copy link');
    expect(html).toMatch(/>Settings<\/button><dialog/);
    expect(html).toContain('>Share</button>');
  });

  it('puts the title and the buttons in a header that stays, and the content in a body that scrolls', () => {
    const html = renderToStaticMarkup(<DisplaySettingsButton>Settings</DisplaySettingsButton>);
    for (const dialog of dialogs(html)) {
      expect(dialog.indexOf('<h2')).toBeLessThan(dialog.indexOf('>Close</button>'));
      expect(dialog.indexOf('>Done</button>')).toBeLessThan(dialog.indexOf('_body_'));
    }
  });

  it('shares without the choice to keep the edition when the page is not pinnable (reader v2)', () => {
    const v2 = renderToStaticMarkup(
      <DisplaySettingsButton pinnable={false}>Settings</DisplaySettingsButton>,
    );
    expect(v2).toContain('Share this view');
    expect(v2).not.toContain('Keep this exact edition');
    const v1 = renderToStaticMarkup(<DisplaySettingsButton>Settings</DisplaySettingsButton>);
    expect(v1).toContain('Keep this exact edition of the data');
  });

  it('leaves the Share button and its dialog out of a page nobody else can open', () => {
    const html = renderToStaticMarkup(
      <DisplaySettingsButton shareable={false}>Settings</DisplaySettingsButton>,
    );
    expect(dialogs(html)).toHaveLength(1);
    expect(html).not.toContain('Share this view');
    expect(html).not.toContain('>Share</button>');
  });

  it('leaves the Share button out of the author’s preview, whose address is the author’s alone', () => {
    pathname.current = '/author/preview/lives/a';
    try {
      const html = renderToStaticMarkup(<DisplaySettingsButton>Settings</DisplaySettingsButton>);
      expect(dialogs(html)).toHaveLength(1);
      expect(html).not.toContain('>Share</button>');
    } finally {
      pathname.current = '/r/1/lives/a';
    }
  });
});
