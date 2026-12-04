import { describe, expect, it } from 'vitest';

import { emptyDateForm, emptyDateParts } from '@/shared/authoring';
import type { DateForm } from '@/shared/authoring';
import { featuredComparisonVersionSchema } from '@/shared/model';

import {
  DISPLAY_CALENDARS,
  formOfComparison,
  hasFeaturedErrors,
  newFeaturedForm,
  newWindowForm,
  sameFeaturedForm,
  slugOfFeaturedForm,
  validateFeaturedForm,
  versionOfFeaturedForm,
  windowOfChoice,
} from './featured-form';
import type { FeaturedForm } from './featured-form';
import { ABU_BAKR_ID, ALI_ID, COMPARISON_ID, closed, savedComparison } from './testing/paths';

/** Between 1 and 2 AH, in years. */
const between = (): DateForm => ({
  ...newWindowForm(),
  calendar: 'hijri',
  from: { ...emptyDateParts(), year: '1' },
  to: { ...emptyDateParts(), year: '2' },
});

const filled = (patch: Partial<FeaturedForm> = {}): FeaturedForm => ({
  ...newFeaturedForm(),
  title: 'Two lives',
  entityIds: [ALI_ID, ABU_BAKR_ID],
  ...patch,
});

describe('the featured comparison form', () => {
  it('starts as an empty draft with one lane each, no window, and both calendars', () => {
    expect(newFeaturedForm()).toEqual({
      title: '',
      summary: '',
      slug: '',
      readiness: 'draft',
      entityIds: [],
      mode: 'lanes',
      window: { kind: 'none' },
      calendars: ['hijri', 'ce'],
    });
    expect(DISPLAY_CALENDARS).toEqual(['hijri', 'ce']);
  });

  it('is made from a saved comparison, keeping a stored window as it is', () => {
    const window = closed('0', '100');
    const form = formOfComparison(
      savedComparison({
        version: { ...savedComparison().version, viewWindow: window, summary: 'Together.' },
      }),
    );
    expect(form).toMatchObject({
      title: 'Two companions',
      summary: 'Together.',
      entityIds: [ALI_ID, ABU_BAKR_ID],
      window: { kind: 'kept', bounds: window },
    });
    expect(formOfComparison(savedComparison()).window).toEqual({ kind: 'none' });
    expect(sameFeaturedForm(form, formOfComparison(savedComparison()))).toBe(false);
  });
});

describe('the window', () => {
  it('is none for nowhere in particular, and the stored bounds when kept', () => {
    expect(windowOfChoice({ kind: 'none' })).toEqual({ ok: true, window: null });
    expect(windowOfChoice({ kind: 'kept', bounds: closed('0', '1') })).toEqual({
      ok: true,
      window: closed('0', '1'),
    });
  });

  it('is the bound object of the dates entered, from the start of the first to the end of the last', () => {
    const read = windowOfChoice({ kind: 'entered', form: between() });
    if (!read.ok || read.window === null) {
      throw new Error('expected a window');
    }
    expect(read.window.lower).not.toBeNull();
    expect(read.window.upper).not.toBeNull();
    expect(Number(read.window.lower)).toBeLessThan(Number(read.window.upper));
    // The result is what the model stores.
    expect(
      featuredComparisonVersionSchema.safeParse({
        ...versionOfFeaturedForm(filled()),
        viewWindow: read.window,
      }).success,
    ).toBe(true);
  });

  it('refuses a date that is not a date, and a date that bounds nothing', () => {
    expect(windowOfChoice({ kind: 'entered', form: emptyDateForm() }).ok).toBe(false);
    const around: DateForm = {
      ...emptyDateForm(),
      from: { ...emptyDateParts(), year: '5' },
      approximate: true,
    };
    expect(windowOfChoice({ kind: 'entered', form: around }).ok).toBe(false);
  });
});

describe('validating and storing the form', () => {
  it('needs a title, at least one life, and at least one calendar', () => {
    const errors = validateFeaturedForm(newFeaturedForm(), true);
    expect(Object.keys(errors).sort()).toEqual(['lives', 'title']);
    expect(hasFeaturedErrors(errors)).toBe(true);
    expect(Object.keys(validateFeaturedForm(filled({ calendars: [] }), false))).toEqual([
      'calendars',
    ]);
    expect(hasFeaturedErrors(validateFeaturedForm(filled(), false))).toBe(false);
  });

  it('checks a typed address only for a new comparison', () => {
    expect(validateFeaturedForm(filled({ slug: 'Not A Slug' }), true)).toHaveProperty('slug');
    expect(validateFeaturedForm(filled({ slug: 'two-lives' }), true)).toEqual({});
    expect(validateFeaturedForm(filled({ slug: 'Not A Slug' }), false)).toEqual({});
  });

  it('reports a window that cannot be read', () => {
    const errors = validateFeaturedForm(
      filled({ window: { kind: 'entered', form: emptyDateForm() } }),
      false,
    );
    expect(errors.window).toEqual(expect.any(String));
  });

  it('stores the lives in lane order, calendars Hijri first, and a blank summary as none', () => {
    const version = versionOfFeaturedForm(
      filled({
        entityIds: [ABU_BAKR_ID, ALI_ID],
        calendars: ['ce', 'hijri'],
        summary: ' ',
        title: ' T ',
      }),
    );
    expect(version).toEqual({
      title: 'T',
      summary: null,
      entityIds: [ABU_BAKR_ID, ALI_ID],
      mode: 'lanes',
      viewWindow: null,
      displayCalendars: ['hijri', 'ce'],
    });
    expect(featuredComparisonVersionSchema.safeParse(version).success).toBe(true);
  });

  it('uses the typed address, else one made from the title', () => {
    expect(slugOfFeaturedForm(filled({ slug: ' ali-and-abu-bakr ' }), COMPARISON_ID)).toBe(
      'ali-and-abu-bakr',
    );
    expect(slugOfFeaturedForm(filled(), COMPARISON_ID)).toMatch(/^two-lives/);
  });
});
