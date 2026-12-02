import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { escapeHtml } from './escape-html';

describe('escapeHtml', () => {
  it('escapes markup characters and quotes', () => {
    expect(escapeHtml(`<script>alert("x") & 'y'</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;',
    );
  });

  it('leaves Arabic and accented text alone', () => {
    expect(escapeHtml('ʿAlī علي')).toBe('ʿAlī علي');
  });

  it('never leaves a raw markup character', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (value) => {
        expect(escapeHtml(value)).not.toMatch(/[<>"']/u);
        expect(escapeHtml(value).replace(/&(amp|lt|gt|quot|#39);/gu, '')).not.toContain('&');
      }),
    );
  });
});
