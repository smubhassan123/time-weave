'use client';

import { hrefs } from '@/shared/model';

import type { LifeListItem } from './life-list';
import { LifePicker } from './life-picker';

/** The picker of lives on the Weaves page: the lives picked are kept in `?entities=`, as the weave names them. */
export function WeavesPicker({
  release,
  lives,
  picked,
}: {
  readonly release: number;
  readonly lives: readonly LifeListItem[];
  readonly picked: readonly string[];
}) {
  return (
    <LifePicker release={release} lives={lives} initialPicked={picked} addressOf={hrefs.weaves} />
  );
}
