import 'server-only';

import { parseDocument } from 'yaml';
import { z } from 'zod';

import { nameUuid } from '@/server/helpers/name-uuid';
import { slugWords } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import { eventKindSchema, nonBlankSchema, passageRelationSchema, slugSchema } from '@/shared/model';
import type { ImportRowError } from '@/shared/model';
import { strings } from '@/shared/strings';

import { dateOfText } from './markdown-date';
import { importDateSchema, sourceCiteRecordSchema } from './records';
import type { ImportDate, PassageLinkRecord } from './records';
import { issueError } from './row-error';
import type { Raw } from './row-error';

const text = strings.author.workspace.import.errors;
const own = text.markdown;

/**
 * A markdown file of events (M58, `docs/markdown-event-format.md`) read into the rows a JSON file
 * has, so the records are read, matched, and checked by the one code that does it for every
 * format. Each event is a section: a front matter block between `---` lines, then the story.
 * A row is the number of the line where its section opens.
 */

const DIVIDER = '---';

interface Section {
  /** The line of the `---` that opens the front matter (the first line is 1). */
  readonly row: number;
  readonly front: string;
  readonly body: string;
}

const isDivider = (line: string): boolean => line.trimEnd() === DIVIDER;

const eventError = (row: number, column: string | null, message: string): ImportRowError => ({
  section: 'events',
  row,
  column,
  message,
});

/** The sections of the file, or what is wrong with how they are divided. */
function sectionsOf(file: string): { sections: Section[]; errors: ImportRowError[] } {
  const lines = file.replace(/^\uFEFF/u, '').split(/\r?\n/u);
  const sections: Section[] = [];
  let at = lines.findIndex((line) => line.trim() !== '');
  while (at >= 0 && at < lines.length) {
    if (!isDivider(lines[at] ?? '')) {
      return { sections, errors: [eventError(at + 1, null, own.noFrontMatter)] };
    }
    const close = lines.findIndex((line, index) => index > at && isDivider(line));
    if (close < 0) {
      return { sections, errors: [eventError(at + 1, null, own.unclosedFrontMatter)] };
    }
    const next = lines.findIndex((line, index) => index > close && isDivider(line));
    const end = next < 0 ? lines.length : next;
    sections.push({
      row: at + 1,
      front: lines.slice(at + 1, close).join('\n'),
      body: lines
        .slice(close + 1, end)
        .join('\n')
        .trim(),
    });
    at = next < 0 ? -1 : next;
  }
  return { sections, errors: [] };
}

// Front matter ---------------------------------------------------------------------------------

const dateSchema = z.union([nonBlankSchema, importDateSchema]);
/** `Name: role`, written as a string or, in a YAML list, as a one-field mapping. */
const personSchema = z.union([nonBlankSchema, z.record(nonBlankSchema, z.string())]);

const passageSchema = z.strictObject({
  reference: nonBlankSchema,
  relation: passageRelationSchema.optional(),
  arabic: nonBlankSchema,
  transliteration: z.string().optional(),
  meaning: nonBlankSchema,
  note: z.string().optional(),
});

const frontMatterSchema = z.strictObject({
  title: nonBlankSchema,
  slug: slugSchema.optional(),
  kind: eventKindSchema.optional(),
  date: dateSchema.optional(),
  end: dateSchema.optional(),
  wording: z.string().optional(),
  place: nonBlankSchema.optional(),
  summary: z.string().optional(),
  people: z.union([z.array(personSchema), z.record(nonBlankSchema, z.string())]).optional(),
  sources: z.array(z.union([nonBlankSchema, sourceCiteRecordSchema])).optional(),
  passages: z.array(passageSchema).optional(),
});
type FrontMatter = z.infer<typeof frontMatterSchema>;
type PassageEntry = z.infer<typeof passageSchema>;

/** The front matter as data, or the error that says where the YAML is wrong. */
function readFront(section: Section): { value: unknown } | { error: ImportRowError } {
  const document = parseDocument(section.front);
  const [problem] = document.errors;
  if (problem !== undefined) {
    const line = section.row + (problem.linePos?.[0].line ?? 1);
    return {
      error: eventError(
        section.row,
        null,
        fillTemplate(own.badFrontMatter, { line, message: problem.message.split('\n')[0] ?? '' }),
      ),
    };
  }
  const value: unknown = document.toJS();
  return { value: value ?? {} };
}

// Records --------------------------------------------------------------------------------------

/** The people of the front matter as names with the role written for each. */
function peopleOf(front: FrontMatter): { name: string; role: string }[] | null {
  const { people = [] } = front;
  const entries = Array.isArray(people) ? people : [people];
  const read = entries.flatMap((entry) => {
    if (typeof entry === 'string') {
      const colon = entry.indexOf(':');
      return colon < 1 ? [null] : [{ name: entry.slice(0, colon), role: entry.slice(colon + 1) }];
    }
    return Object.entries(entry).map(([name, role]) => ({ name, role }));
  });
  const named = read.map((person) =>
    person === null ? null : { name: person.name.trim(), role: person.role.trim() },
  );
  return named.some((person) => person === null || person.name === '' || person.role === '')
    ? null
    : (named as { name: string; role: string }[]);
}

type DateRow =
  { readonly ok: true; readonly rule: unknown } | { readonly ok: false; error: string };

/** The `endpoint_date` rule of a date of the front matter, with an id the same file always gives it. */
function ruleOfDate(
  slug: string,
  at: { readonly endpoint: 'start' | 'end'; readonly duration: boolean },
  written: z.infer<typeof dateSchema>,
  wording: string | undefined,
): DateRow {
  let date: ImportDate;
  if (typeof written === 'string') {
    const read = dateOfText(written);
    if (!read.ok) {
      return { ok: false, error: read.message };
    }
    date = read.date;
  } else {
    date = written;
  }
  const noted = wording === undefined ? date : { ...date, note: wording };
  const key = at.duration ? at.endpoint : 'date';
  return {
    ok: true,
    rule: {
      ruleId: nameUuid(`markdown-rule:${slug}:${key}`),
      rule: {
        kind: 'endpoint_date',
        x: at.duration ? { eventId: slug, endpoint: at.endpoint } : { eventId: slug },
        date: noted,
      },
    },
  };
}

/** What the passages of one event say, by the reference as written: the file may say each once, whatever events cite it. */
interface PassageRows {
  readonly rows: Map<string, { row: number; value: Record<string, unknown> }>;
}

function addPassage(
  passages: PassageRows,
  entry: PassageEntry,
  slug: string,
  row: number,
  errors: ImportRowError[],
): void {
  const link: PassageLinkRecord = { event: slug, relation: entry.relation ?? 'about' };
  const fields = {
    reference: entry.reference,
    arabic: entry.arabic,
    translation: entry.meaning,
    ...(entry.transliteration === undefined ? {} : { transliteration: entry.transliteration }),
    ...(entry.note === undefined ? {} : { note: entry.note }),
  };
  const held = passages.rows.get(entry.reference.trim());
  if (held === undefined) {
    passages.rows.set(entry.reference.trim(), { row, value: { ...fields, addLinks: [link] } });
    return;
  }
  const { addLinks, ...before } = held.value as { addLinks: PassageLinkRecord[] };
  if (JSON.stringify(before) !== JSON.stringify(fields)) {
    errors.push({
      section: 'passages',
      row,
      column: 'reference',
      message: fillTemplate(own.passageTwice, { reference: entry.reference, row: held.row }),
    });
  } else if (!addLinks.some((had) => had.event === slug && had.relation === link.relation)) {
    addLinks.push(link);
  }
}

/** The rows of one section: its event, and the people, dates, and passages it gives. */
function rowsOfSection(
  section: Section,
  front: FrontMatter,
  passages: PassageRows,
  errors: ImportRowError[],
): Raw[] {
  const { row } = section;
  const slug = front.slug ?? slugWords(front.title, 'event');
  const duration = front.kind === 'duration';
  const rows: Raw[] = [
    {
      section: 'events',
      row,
      value: {
        slug,
        title: front.title,
        ...(front.kind === undefined ? {} : { kind: front.kind }),
        ...(front.summary === undefined ? {} : { summary: front.summary }),
        ...(section.body === '' ? {} : { body: section.body }),
        ...(front.place === undefined ? {} : { place: front.place }),
        ...(front.sources === undefined
          ? {}
          : {
              sources: front.sources.map((source) =>
                typeof source === 'string' ? { title: source } : source,
              ),
            }),
      },
    },
  ];
  const dates = [
    ['date', 'start', front.date] as const,
    ['end', 'end', front.end] as const,
  ].flatMap(([column, endpoint, written]) => {
    if (written === undefined) {
      return [];
    }
    if (column === 'end' && !duration) {
      errors.push(eventError(row, column, own.endNeedsDuration));
      return [];
    }
    const made = ruleOfDate(
      slug,
      { endpoint, duration },
      written,
      column === 'date' ? front.wording : undefined,
    );
    if (!made.ok) {
      errors.push(eventError(row, column, made.error));
      return [];
    }
    return [{ section: 'rules' as const, row, value: made.rule }];
  });
  rows.push(...dates);
  const people = peopleOf(front);
  if (people === null) {
    errors.push(eventError(row, 'people', own.badPerson));
  }
  for (const { name, role } of people ?? []) {
    rows.push({
      section: 'participations',
      row,
      value: { entity: name, event: slug, roleKey: role },
    });
  }
  for (const entry of front.passages ?? []) {
    addPassage(passages, entry, slug, row, errors);
  }
  return rows;
}

/**
 * The rows of a markdown file, and an error for each section that cannot be read: a front
 * matter that is not YAML or has a field it should not, an event with no title, a date that is
 * not one. A passage that two events cite is one row, linked to each.
 */
export function markdownRows(file: string): { rows: Raw[]; errors: ImportRowError[] } {
  const split = sectionsOf(file);
  const errors = [...split.errors];
  const passages: PassageRows = { rows: new Map() };
  const rows = split.sections.flatMap((section): Raw[] => {
    const read = readFront(section);
    if ('error' in read) {
      errors.push(read.error);
      return [];
    }
    const { value } = read;
    if (typeof value !== 'object' || Array.isArray(value) || value === null) {
      errors.push(eventError(section.row, null, own.notFields));
      return [];
    }
    const title = (value as Record<string, unknown>).title;
    if (typeof title !== 'string' || title.trim() === '') {
      errors.push(eventError(section.row, 'title', own.noTitle));
      return [];
    }
    const front = frontMatterSchema.safeParse(value);
    if (!front.success) {
      errors.push(...front.error.issues.map((issue) => issueError('events', section.row, issue)));
      return [];
    }
    return rowsOfSection(section, front.data, passages, errors);
  });
  const passageRows = [...passages.rows.values()].map(({ row, value }): Raw => ({
    section: 'passages',
    row,
    value,
  }));
  return { rows: [...rows, ...passageRows], errors };
}
