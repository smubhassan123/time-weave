import { describe, expect, it } from 'vitest';

import { PREVIEW_RELEASE } from './preview';
import { weaveQuerySchema, weavesV2QuerySchema } from './public-api';
import { weaveHref, weaveV1Href, weaveV2Href } from './weave-links';

const [A, B, EVENT, OPEN] = ['a', 'b', 'c', 'd'].map(
  (letter) => `00000000-0000-4000-8000-00000000000${letter}`,
) as [string, string, string, string];

const search = (href: string) => Object.fromEntries(new URL(href, 'https://x').searchParams);

describe('the link from the current weave to weave v2', () => {
  it('keeps the lives, the event, the open event and who it is read as, and follows the latest release', () => {
    const href = weaveV2Href(7, {
      entities: [A, B],
      mode: 'lanes',
      eventId: EVENT,
      open: OPEN,
      as: A,
    });
    expect(href).toBe(`/weaves/v2?entities=${A},${B}&open=${OPEN}&as=${A}&cursor=event:${EVENT}`);
    expect(href).not.toContain('release');
    expect(weavesV2QuerySchema.parse(search(href ?? ''))).toMatchObject({
      entities: [A, B],
      open: OPEN,
      as: A,
      cursor: { kind: 'event', eventId: EVENT },
    });
  });

  it('keeps the choices that mean the same, and drops the mode, the zoom, the window and a date cursor', () => {
    expect(
      weaveV2Href(7, {
        entities: [A],
        mode: 'merged',
        zoom: 40,
        from: '1',
        to: '2',
        date: '3',
        sharedOnly: true,
        bands: ['hadith'],
        view: 'list',
        dates: 'ce',
        ages: 'solar',
      }),
    ).toBe(`/weaves/v2?entities=${A}&view=list&shared=1&bands=hadith&dates=ce&ages=solar`);
  });

  it('has no link from the author’s preview, which weave v2 cannot read', () => {
    expect(weaveV2Href(PREVIEW_RELEASE, { entities: [A], mode: 'lanes' })).toBeNull();
  });
});

describe('a link to a weave from any other page', () => {
  it('opens weave v2, the default, with the lives and the event in view', () => {
    expect(weaveHref(4, { entities: [A, B], mode: 'lanes', eventId: EVENT })).toBe(
      `/weaves/v2?entities=${A},${B}&cursor=event:${EVENT}`,
    );
  });

  it('opens the older weave in the author’s preview, which weave v2 cannot read', () => {
    expect(weaveHref(PREVIEW_RELEASE, { entities: [A], mode: 'lanes', open: OPEN })).toBe(
      `/author/preview/weave?entities=${A}&mode=lanes&open=${OPEN}`,
    );
  });
});

describe('the link from weave v2 to the current weave', () => {
  it('keeps the lives, the event, the open event and who it is read as, and adds the release', () => {
    const href = weaveV1Href(7, { entities: [A, B], eventId: EVENT, open: OPEN, as: B }, []);
    expect(href).toBe(
      `/r/7/weave?entities=${A},${B}&mode=lanes&cursor=event:${EVENT}&open=${OPEN}&as=${B}`,
    );
    expect(weaveQuerySchema.parse(search(href))).toMatchObject({
      entities: [A, B],
      mode: 'lanes',
      cursor: { kind: 'event', eventId: EVENT },
      open: OPEN,
      as: B,
    });
  });

  it('keeps the filter, the bands, the list view and the display choices, and drops the period', () => {
    expect(
      weaveV1Href(
        7,
        {
          entities: [A],
          period: B,
          sharedOnly: true,
          bands: ['revelation', 'hadith'],
          view: 'list',
          dates: 'ah',
          ages: 'lunar',
        },
        [],
      ),
    ).toBe(
      `/r/7/weave?entities=${A}&mode=lanes&shared=1&bands=revelation,hadith&view=list&dates=ah&ages=lunar`,
    );
  });

  it('opens a period with no lives with the period’s busiest people', () => {
    expect(weaveV1Href(7, { period: EVENT }, [B, A])).toBe(
      `/r/7/weave?entities=${B},${A}&mode=lanes`,
    );
    expect(weaveV1Href(7, { period: EVENT, entities: [] }, [A])).toBe(
      `/r/7/weave?entities=${A}&mode=lanes`,
    );
    // Lives that were named win over the busiest.
    expect(weaveV1Href(7, { period: EVENT, entities: [A] }, [B])).toBe(
      `/r/7/weave?entities=${A}&mode=lanes`,
    );
  });
});
