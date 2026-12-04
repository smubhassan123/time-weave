import { strings } from '@/shared/strings';

import { TextField } from './form-fields';

const text = strings.author.slugField;

/**
 * The address of a path or a comparison. A new record shows the one made from its title and lets
 * the author type another; an empty field is the one made from the title. A saved record shows
 * its address and does not change it.
 */
export function SlugField({
  typed,
  suggested,
  saved,
  error,
  onChange,
}: {
  /** What the author typed; empty until they do. */
  readonly typed: string;
  /** The address made from the title, shown while nothing is typed. */
  readonly suggested: string;
  /** The address of a saved record, or `null` for a new one. */
  readonly saved: string | null;
  readonly error: string | undefined;
  readonly onChange: (slug: string) => void;
}) {
  return saved === null ? (
    <TextField
      label={text.label}
      value={typed === '' ? suggested : typed}
      error={error}
      note={text.newNote}
      onChange={onChange}
    />
  ) : (
    <TextField
      label={text.label}
      value={saved}
      note={text.savedNote}
      readOnly
      onChange={onChange}
    />
  );
}
