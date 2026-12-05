import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { fixtures, workedExamples } from './all-fixtures';
import { dateCases } from './date-cases';
import { correctnessMatrix } from './matrix';
import { unsupportedInputs } from './unsupported';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** The rows of the table in plan 14.1, read from the plan itself: area, then case. */
function planRows(): { area: string; case: string }[] {
  const plan = readFileSync(`${ROOT}time-weave-plan.md`, 'utf8');
  const section = plan.split('### 14.1 Correctness matrix')[1]?.split('### 14.2')[0] ?? '';
  return section
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2) // the header and the separator
    .map((line) => {
      const cells = line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim());
      return { area: cells[0] ?? '', case: cells[1] ?? '' };
    });
}

describe('the correctness matrix (plan 14.1)', () => {
  const rows = planRows();

  it('reads the table from the plan', () => {
    expect(rows.length).toBeGreaterThan(50);
    expect(rows.every((row) => row.area !== '' && row.case !== '')).toBe(true);
  });

  it('has a classified row for every plan row, and no other', () => {
    const planned = rows.map((row) => `${row.area} | ${row.case}`);
    const known = correctnessMatrix.map((row) => `${row.area} | ${row.case}`);
    expect(known).toEqual(planned);
  });

  const fixtureIds = new Set([
    ...fixtures.map((fixture) => fixture.id),
    ...dateCases.map((c) => c.id),
    ...unsupportedInputs.map((c) => c.id),
  ]);

  it('has unique fixture ids across scenarios, date cases, and unsupported input', () => {
    const all = [
      ...fixtures.map((fixture) => fixture.id),
      ...dateCases.map((c) => c.id),
      ...unsupportedInputs.map((c) => c.id),
    ];
    expect(fixtureIds.size).toBe(all.length);
  });

  for (const row of correctnessMatrix) {
    if (row.level === 'engine') {
      it(`engine row "${row.area}" has fixtures that exist`, () => {
        expect(row.fixtures.length).toBeGreaterThan(0);
        for (const id of row.fixtures) {
          expect(fixtureIds.has(id)).toBe(true);
        }
      });
    } else {
      it(`other row "${row.area}" names a milestone that exists`, () => {
        const number = /^M(\d+)[a-c]?$/.exec(row.ownerMilestone)?.[1];
        expect(number).toBeDefined();
        const files = readdirSync(`${ROOT}docs/milestones`);
        expect(files.some((file) => file.startsWith(`m${String(number).padStart(2, '0')}-`))).toBe(
          true,
        );
      });
      if (row.test !== undefined) {
        const { test } = row;
        it(`other row "${row.area}" names a test file that exists`, () => {
          expect(existsSync(`${ROOT}${test}`)).toBe(true);
        });
      }
    }
  }

  it('leaves no scenario unused: each is a worked example or backs an engine row', () => {
    const used = new Set(
      correctnessMatrix.flatMap((row) => (row.level === 'engine' ? row.fixtures : [])),
    );
    const worked = new Set(workedExamples.map((fixture) => fixture.id));
    expect(fixtures.filter((f) => !used.has(f.id) && !worked.has(f.id)).map((f) => f.id)).toEqual(
      [],
    );
  });

  it('covers the four worked examples of plan 3', () => {
    expect(workedExamples.map((fixture) => fixture.id)).toEqual([
      'worked-hijra',
      'worked-badr',
      'worked-phases',
      'worked-uhud',
    ]);
  });
});
