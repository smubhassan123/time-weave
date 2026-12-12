import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { strings } from '@/shared/strings';

import { HeroWeave } from './hero-weave';
import styles from './hero-weave.module.css';
import { HomeHero } from './home-hero';

describe('HeroWeave', () => {
  const html = renderToStaticMarkup(<HeroWeave />);

  it('draws three lanes, nine gilt knots and nine own-event dots, hidden from readers', () => {
    expect(html).toMatch(/^<svg[^>]*aria-hidden="true"/);
    expect(html.match(/<path /g)).toHaveLength(3);
    expect(html.match(new RegExp(`<circle[^>]*class="${String(styles.knot)}"`, 'g'))).toHaveLength(
      9,
    );
    expect(html.match(new RegExp(`<circle[^>]*class="${String(styles.dot)} `, 'g'))).toHaveLength(
      9,
    );
  });

  it('parts the Meccan, Medinan and Caliphate periods with two dotted lines', () => {
    expect(html.match(/<line /g)).toHaveLength(2);
    for (const name of strings.home.weavePeriods) {
      expect(html).toContain(`>${name}</text>`);
    }
  });

  it('sits beside the dictionary entry in the home hero', () => {
    // The mask's id differs from one render to the next, so both are compared without it.
    const withoutIds = (markup: string) =>
      markup.replace(/id="[^"]*"/g, 'id').replace(/url\(#[^)]*\)/g, 'url');
    expect(withoutIds(renderToStaticMarkup(<HomeHero />))).toContain(withoutIds(html));
  });
});
