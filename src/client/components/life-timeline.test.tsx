import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { WhereItSits } from './life-timeline';
import type { LifeTimelineProps } from './life-timeline';

const props: LifeTimelineProps = {
  segments: [
    { headingId: 'meccan', events: 2, current: false, here: null },
    { headingId: 'medinan', events: 3, current: true, here: 0.5 },
    { headingId: null, events: 1, current: false, here: null },
  ],
  kind: 'period',
  headings: [
    { id: 'meccan', title: 'The Meccan period' },
    { id: 'medinan', title: 'The Medinan period' },
  ],
  here: { position: 4, total: 6, years: null, period: 'The Medinan period' },
};

describe('"Where this sits in the life"', () => {
  it('has the periods of a life with no chapters as its segments, and names the one the event is in', () => {
    const html = renderToStaticMarkup(<WhereItSits {...props} />);
    expect(html).toContain('The Meccan period');
    expect(html).toContain('The Medinan period');
    expect(html).toContain('Not placed in a period');
    expect(html).toContain('Periods in order');
  });

  it('names the period alone when the event is in a period and no chapter', () => {
    const html = renderToStaticMarkup(
      <WhereItSits
        {...props}
        kind="chapter"
        segments={[
          { headingId: 'c', events: 2, current: false, here: null },
          { headingId: null, events: 2, current: true, here: 0.5 },
        ]}
        headings={[{ id: 'c', title: 'Ali in Medina' }]}
      />,
    );
    expect(html).toContain('The Medinan period');
    expect(html).not.toContain('›');
    expect(html).not.toContain('Not placed in a chapter');
  });

  it('names the period and then the chapter the event is in', () => {
    const html = renderToStaticMarkup(
      <WhereItSits
        {...props}
        kind="chapter"
        segments={[{ headingId: 'c', events: 2, current: true, here: 0.5 }]}
        headings={[{ id: 'c', title: 'Ali in Medina' }]}
      />,
    );
    expect(html).toContain('The Medinan period › Ali in Medina');
  });

  it('names the chapter alone when the release gives the event no period', () => {
    const html = renderToStaticMarkup(
      <WhereItSits
        {...props}
        kind="chapter"
        segments={[{ headingId: 'c', events: 2, current: true, here: 0.5 }]}
        headings={[{ id: 'c', title: 'Ali in Medina' }]}
        here={{ ...props.here, period: null }}
      />,
    );
    expect(html).toContain('Ali in Medina');
    expect(html).not.toContain('›');
  });
});
