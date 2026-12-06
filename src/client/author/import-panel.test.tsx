import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { importResponseSchema } from '@/shared/model';
import type { ImportResponse } from '@/shared/model';

import { AuthorCheckProvider } from './author-check';
import { entityRoute, eventRoute } from './author-routes';
import { ImportPanel, ImportReport } from './import-panel';
import { describeRowError, importFormatOf, summaryParts } from './import-report';
import { CONSISTENT, EVENT_ID, PERSON_ID, overview } from './testing/overview';
import { WorkspaceOverview } from './workspace-overview';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/author',
}));

const none = {
  person: 0,
  polity: 0,
  group: 0,
  event: 0,
  passage: 0,
  participation: 0,
  rule: 0,
  source: 0,
  path: 0,
  comparison: 0,
};

const response = (patch: Partial<ImportResponse>): ImportResponse =>
  importResponseSchema.parse({
    fileName: 'badr-participants.csv',
    status: 'imported',
    added: { ...none, person: 296, event: 1 },
    updated: { ...none, person: 2 },
    unchanged: none,
    errors: [],
    warnings: [],
    flagged: [],
    events: [],
    draft: null,
    editId: PERSON_ID,
    check: CONSISTENT,
    ...patch,
  });

describe('the import panel', () => {
  it('asks for a file with a visible button, and says what an import does', () => {
    const html = renderToStaticMarkup(<ImportPanel />);
    expect(html).toContain('Import from a spreadsheet or JSON');
    expect(html).toContain(
      'Re-importing a file updates the same records instead of duplicating them.',
    );
    expect(html).toMatch(/<button[^>]*>Choose a file<\/button>/);
    expect(html).toMatch(/<input[^>]*type="file"[^>]*accept="\.json,\.csv/);
  });

  it('sits in the main column of the workspace screen', () => {
    const html = renderToStaticMarkup(
      <AuthorCheckProvider>
        <WorkspaceOverview overview={overview()} />
      </AuthorCheckProvider>,
    );
    expect(html).toContain('Choose a file');
  });
});

describe('the import report', () => {
  it('sums up what was added as drafts and updated, with the rows that need fixing linked', () => {
    const html = renderToStaticMarkup(
      <ImportReport
        response={response({
          flagged: [
            {
              section: 'events',
              row: 1,
              title: 'Battle of Badr',
              column: 'body',
              name: 'Abū Sufyān',
              reason: 'ambiguous',
              target: { type: 'event', id: EVENT_ID },
            },
            {
              section: 'participations',
              row: 4,
              title: 'ʿAlī · Badr',
              column: 'narrative',
              name: 'Nobody',
              reason: 'unknown',
              target: { type: 'entity', id: PERSON_ID },
            },
          ],
        })}
      />,
    );
    expect(html).toContain('<b>badr-participants.csv</b>');
    expect(html).toContain(
      '296 people added as drafts · 1 event added as drafts · 2 people updated',
    );
    expect(html).toContain('<a href="#import-flagged">2 rows need fixing</a>');
    expect(html).toContain('“Abū Sufyān” in body of Battle of Badr names more than one entity');
    expect(html).toContain('“Nobody” in narrative of ʿAlī · Badr names no entity');
    expect(html).toContain(`href="${eventRoute(EVENT_ID)}"`);
    expect(html).toContain(`href="${entityRoute(PERSON_ID)}"`);
  });

  it('says nothing changed when the file says what the workspace says', () => {
    const html = renderToStaticMarkup(
      <ImportReport response={response({ status: 'unchanged', added: none, updated: none })} />,
    );
    expect(html).toContain('Nothing changed');
    expect(html).not.toContain('added as drafts');
  });

  it('lists the rows to fix, with where each is, when nothing was imported', () => {
    const html = renderToStaticMarkup(
      <ImportReport
        response={response({
          status: 'rejected',
          added: none,
          updated: none,
          editId: null,
          check: null,
          errors: [
            { section: 'entities', row: 4, column: 'names.english', message: 'A name is needed.' },
            { section: null, row: null, column: null, message: 'The file is not valid JSON.' },
          ],
        })}
      />,
    );
    expect(html).toContain('Nothing was imported: 2 rows need fixing.');
    expect(html).toContain('Entities, row 4, names.english: A name is needed.');
    expect(html).toContain('The file: The file is not valid JSON.');
  });

  it('lists only the first rows of a long list of errors, and counts the rest', () => {
    const errors = Array.from({ length: 25 }, (_, index) => ({
      section: 'rules' as const,
      row: index + 2,
      column: 'rule',
      message: 'Bad.',
    }));
    const html = renderToStaticMarkup(
      <ImportReport
        response={response({ status: 'rejected', added: none, updated: none, errors })}
      />,
    );
    expect(html.match(/<li>/g)).toHaveLength(20);
    expect(html).toContain('and 5 more');
  });
});

describe('the import report helpers', () => {
  it('reads a file as JSON or CSV from its name only', () => {
    expect(importFormatOf('People.JSON')).toBe('json');
    expect(importFormatOf('badr.csv')).toBe('csv');
    expect(importFormatOf('events.md')).toBe('markdown');
    expect(importFormatOf('people.xlsx')).toBeNull();
  });

  it('leaves out a kind with no count, and uses the singular for one', () => {
    expect(summaryParts(response({ added: { ...none, polity: 1 }, updated: none }))).toEqual([
      '1 polity added as drafts',
    ]);
  });

  it('words a row error with its section, row, and column', () => {
    expect(
      describeRowError(
        { section: 'rules', row: 2, column: null, message: 'It is archived.' },
        'csv',
      ),
    ).toBe('Rules, row 2: It is archived.');
  });

  it('words a row error of a markdown file with its line', () => {
    expect(
      describeRowError(
        { section: 'participations', row: 14, column: 'entity', message: 'No such person.' },
        'markdown',
      ),
    ).toBe('Participations, line 14, entity: No such person.');
  });
});
