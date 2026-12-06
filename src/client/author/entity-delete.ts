import type { ApiErrorDetail } from '@/shared/model';
import { strings } from '@/shared/strings';

import { blockerLines } from './entity-archive';

const text = strings.author.entity.editor.aside.delete;

/** Why a delete was refused, in words the author can act on (`blockerLines`). */
export function deleteBlockers(details: readonly ApiErrorDetail[]): readonly string[] {
  return blockerLines(details, text.blockers);
}

/**
 * Whether what the author typed is the entity's name, so the red button may enable. Spaces at
 * either end are ignored, case is not, and an entity with no name yet cannot be confirmed.
 */
export function confirmsName(typed: string, name: string): boolean {
  const expected = name.trim();
  return expected !== '' && typed.trim() === expected;
}
