/**
 * Puts values into the `{name}` holes of a string from `src/shared/strings`:
 * `fillTemplate('{count} problems', { count: 3 })` is "3 problems". A hole with no value is
 * left as it is, so a missing value shows in the page instead of vanishing.
 */
export function fillTemplate(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return template.replace(/\{(\w+)\}/g, (hole, name: string) => {
    const value = values[name];
    return value === undefined ? hole : String(value);
  });
}

/** The two forms of a counted phrase: `{ one: '1 problem', other: '{count} problems' }`. */
export interface PluralForms {
  readonly one: string;
  readonly other: string;
}

/** The phrase for `count`, with `{count}` filled in. */
export function plural(count: number, forms: PluralForms): string {
  return fillTemplate(count === 1 ? forms.one : forms.other, { count });
}
