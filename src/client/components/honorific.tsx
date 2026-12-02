import type { displaySettingValues } from '@/shared/model';

import { ArabicText } from './arabic-text';

type HonorificForms = Record<(typeof displaySettingValues.honorific)[number], string>;

/** All three forms of an honorific; CSS on `data-honorific` shows the one the reader chose. */
export function Honorific({ forms }: { forms: HonorificForms }) {
  return (
    <span className="honorific">
      <span className="honorific-ligature">
        <ArabicText>{forms.ligature}</ArabicText>
      </span>
      <span className="honorific-english">{forms.english}</span>
      <span className="honorific-abbreviation">{forms.abbreviation}</span>
    </span>
  );
}
