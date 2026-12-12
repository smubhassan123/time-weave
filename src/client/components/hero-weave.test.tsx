import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { HeroWeave } from './hero-weave';
import { HomeHero } from './home-hero';

describe('HeroWeave', () => {
  const html = renderToStaticMarkup(<HeroWeave />);

  it('draws three lanes that meet in seven gilt knots, hidden from readers of the page', () => {
    expect(html).toMatch(/^<svg[^>]*aria-hidden="true"/);
    expect(html.match(/<path /g)).toHaveLength(3);
    expect(html.match(/<circle /g)).toHaveLength(7);
  });

  it('sits beside the dictionary entry in the home hero', () => {
    expect(renderToStaticMarkup(<HomeHero />)).toContain(html);
  });
});
