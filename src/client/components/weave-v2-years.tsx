'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import type { ReactNode, SubmitEvent } from 'react';

import { currentSettings } from '@/client/reader/current-settings';
import { readYearRange } from '@/shared/calendar';
import type { YearRangeProblems } from '@/shared/calendar';
import { hrefs } from '@/shared/model';
import type { WeavesV2State } from '@/shared/model';
import { strings } from '@/shared/strings';

import { Sheet } from './sheet';
import { firstEra } from './weave/reading-words';
import styles from './weave-v2-years.module.css';

const text = strings.weavesV2.years;

/** A field of the dialog: its label over the box, and what is wrong with it under it. */
function YearField({
  label,
  value,
  error,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly error: string | null;
  readonly onChange: (value: string) => void;
}) {
  const errorId = useId();
  return (
    <div className={styles.field}>
      <label className={styles.label}>
        {label}
        <input
          type="text"
          className={styles.input}
          value={value}
          placeholder={text.placeholder}
          autoComplete="off"
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </label>
      {error === null ? null : (
        <p id={errorId} role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}

/** The words of a field, or nothing when it was left empty (that side of the range stays open). */
const wordsOf = (value: string) => (value.trim() === '' ? undefined : value);

/**
 * The Years button of weave v2's toolbar and the landing's "Pick years" row (M93): `children` are
 * what the button holds and `className` how it looks. It opens the one dialog (the shared `Sheet`:
 * a centred card on the web, a bottom sheet on a phone) with From and To, filled from the address
 * (`state.since`, `state.until`). "Show these years" reads both (`readYearRange`, a bare number in
 * the era the reader's dates setting shows first) and opens the address with them written out in
 * full ("1 AH", "625 CE"), so it reads the same wherever it is opened; a side that is not a year,
 * or a From after the To, is said under its field and nothing changes. "Clear" opens the address
 * without them. Both keep `state` otherwise, so the lives and the display choices stay, and a
 * period gives way to the years.
 */
export function WeaveV2Years({
  release,
  state,
  className,
  children,
}: {
  readonly release: number | null;
  /** The address now: what both buttons keep. */
  readonly state: WeavesV2State;
  readonly className: string | undefined;
  readonly children: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [since, setSince] = useState('');
  const [until, setUntil] = useState('');
  const [problems, setProblems] = useState<YearRangeProblems | null>(null);

  const { since: _since, until: _until, period: _period, ...kept } = state;
  const show = (years: { since?: string; until?: string }) => {
    setOpen(false);
    router.push(hrefs.weavesV2(release, { ...kept, ...years }));
  };
  const apply = (event: SubmitEvent) => {
    event.preventDefault();
    const range = readYearRange(wordsOf(since), wordsOf(until), firstEra(currentSettings().dates));
    if (!range.ok) {
      setProblems(range.problems);
      return;
    }
    show({
      ...(range.since === null ? {} : { since: range.since.label }),
      ...(range.until === null ? {} : { until: range.until.label }),
    });
  };
  const fromError =
    problems?.since === true ? text.notYear : problems?.order === true ? text.order : null;
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setProblems(null);
  };

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setSince(state.since ?? '');
          setUntil(state.until ?? '');
          setProblems(null);
          setOpen(true);
        }}
      >
        {children}
      </button>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={text.title}
      >
        <form className={styles.form} onSubmit={apply} noValidate>
          <YearField label={text.from} value={since} error={fromError} onChange={edit(setSince)} />
          <YearField
            label={text.to}
            value={until}
            error={problems?.until === true ? text.notYear : null}
            onChange={edit(setUntil)}
          />
          <div className={styles.buttons}>
            <button type="submit" className={styles.apply}>
              {text.apply}
            </button>
            <button
              type="button"
              className={styles.clear}
              onClick={() => {
                show({});
              }}
            >
              {text.clear}
            </button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
