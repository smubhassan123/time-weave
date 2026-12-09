import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { blocksPublishing } from '@/shared/model';
import type { CheckResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

import { AttentionList } from './attention-list';
import { AuthorCheckProvider } from './author-check';
import { authorRoutes, entityRoute, eventRoute, pathRoute } from './author-routes';
import { ChangesList } from './changes-list';
import { describePublish } from './publish-outcome';
import { PublishPanel } from './publish-panel';
import { checkLines, publishBlockers, publishButtonText, readinessEdit } from './publish-readiness';
import { ReleaseList } from './release-list';
import {
  ATTENTION,
  CONSISTENT,
  CONTRADICTION,
  EVENT_ID,
  NO_DRAFTS,
  PATH_ID,
  PERSON_ID,
  RELEASES,
  overview,
} from './testing/overview';
import { WorkspaceOverview } from './workspace-overview';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/author',
}));

const text = strings.author.workspace;

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(<AuthorCheckProvider>{node}</AuthorCheckProvider>);

describe('the attention list', () => {
  const html = render(<AttentionList items={ATTENTION} clashesUnknown={false} />);

  it('shows a row of every kind, with its chip and its words', () => {
    for (const kind of Object.keys(text.attention.kinds) as (keyof typeof text.attention.kinds)[]) {
      expect(html).toContain(text.attention.kinds[kind]);
    }
    for (const item of ATTENTION) {
      expect(html).toContain(item.title);
    }
  });

  it('links every row to where it is fixed, with the action of its kind', () => {
    const event = `href="${eventRoute(EVENT_ID)}"`;
    const person = `href="${entityRoute(PERSON_ID)}"`;
    expect(html).toMatch(new RegExp(`${event}[^>]*>${text.attention.actions.clash}<`));
    expect(html).toMatch(new RegExp(`${event}[^>]*>${text.attention.actions.draft_link}<`));
    expect(html).toMatch(new RegExp(`${person}[^>]*>${text.attention.actions.draft_mention}<`));
    expect(html).toMatch(new RegExp(`${event}[^>]*>${text.attention.actions.image}<`));
    expect(html).toMatch(
      new RegExp(`href="${pathRoute(PATH_ID)}"[^>]*>${text.attention.actions.problem}<`),
    );
    expect(html).toMatch(new RegExp(`${event}[^>]*>${text.attention.actions.pending}<`));
    expect(html).toMatch(new RegExp(`${event}[^>]*>${text.attention.actions.name_as_text}<`));
    expect(html).toMatch(new RegExp(`${event}[^>]*>${text.attention.actions.honorific}<`));
    expect(html).toMatch(new RegExp(`${event}[^>]*>${text.attention.actions.unresolved}<`));
  });

  it('lists the rules of a clash, each linked to its editor, and a lost rule as plain words', () => {
    expect(html).toMatch(new RegExp(`<li><a href="${eventRoute(EVENT_ID)}">The rule “Shawwāl`));
    expect(html).toContain(`<a href="${entityRoute(PERSON_ID)}">Ali’s lifespan</a>`);
    expect(html).toContain('<li>A rule that is no longer in the workspace</li>');
  });

  it('marks the quiet kinds as not blocking', () => {
    expect(
      ATTENTION.filter((item) => !blocksPublishing(item.kind)).map((item) => item.kind),
    ).toEqual(['pending', 'name_as_text', 'honorific', 'unresolved']);
    expect(html.match(/class="[^"]*chipQuiet/g)).toHaveLength(4);
  });

  it('says so when nothing needs attention, and when clashes are not known yet', () => {
    expect(render(<AttentionList items={[]} clashesUnknown={false} />)).toContain(
      text.attention.empty,
    );
    expect(render(<AttentionList items={[]} clashesUnknown />)).toContain(
      text.attention.invalidNote,
    );
  });
});

describe('the publish panel', () => {
  const panel = (check: Parameters<typeof PublishPanel>[0]['check'], live: number | null = 3) =>
    render(<PublishPanel check={check} ready={23} removed={false} live={live} />);

  it('says how many issues come first, and cannot be pressed, while a clash blocks', () => {
    const html = panel(CONTRADICTION);
    expect(html).toContain('Publish · fix 1 issue first');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Publish · fix 1 issue first/);
    expect(html).toContain('Publish release 4');
  });

  it('counts problems and clashes together', () => {
    const problem = {
      code: 'draft',
      item: { type: 'timing_rule', id: 'r' },
      refers: { type: 'event', id: 'e' },
      message: 'm',
    } as const;
    const check: CheckResponse = {
      ...CONTRADICTION,
      status: 'invalid',
      contradictions: [],
      problems: [problem, problem, problem],
    };
    expect(publishBlockers(check)).toBe(3);
    expect(publishButtonText(3)).toBe('Publish · fix 3 issues first');
    expect(panel(check)).toContain('Publish · fix 3 issues first');
  });

  it('offers a plain Publish once nothing blocks, even with a date waiting', () => {
    const html = panel({ ...CONSISTENT, pendingRuleIds: ['r'] });
    expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>Publish<\/button>/);
    expect(html).toContain('23 changes ready, all references found');
    expect(html).toContain('1 date waiting for interpretation (doesn’t block)');
    expect(html).toContain(text.publish.saved.replace('{number}', '3'));
    expect(html).toContain('id="publish"');
  });

  it('numbers the first release 1 and says nobody sees anything before it', () => {
    const html = panel(CONSISTENT, null);
    expect(html).toContain('Publish release 1');
    expect(html).toContain(text.publish.savedFirst);
  });

  it('lists what blocks as the full check, and leaves out the all-clear line', () => {
    expect(checkLines(CONTRADICTION, 23, false)).toEqual([
      { tone: 'blocked', text: '1 set of rules can’t all be true' },
    ]);
    expect(checkLines(CONSISTENT, 1, false)).toEqual([
      { tone: 'ok', text: '1 change ready, all references found' },
    ]);
  });

  it('says there is nothing new to publish when no change is ready and nothing is removed', () => {
    expect(checkLines(CONSISTENT, 0, false)).toEqual([
      { tone: 'ok', text: text.publish.checks.nothingNew },
    ]);
    expect(checkLines(CONSISTENT, 0, true)).toEqual([
      { tone: 'ok', text: '0 changes ready, all references found' },
    ]);
    expect(
      render(<PublishPanel check={CONSISTENT} ready={0} removed={false} live={3} />),
    ).toContain(text.publish.checks.nothingNew);
  });
});

describe('resolving a contradiction and publishing', () => {
  it('goes from a disabled button with a linked clash to an enabled one and a release number', () => {
    // The check finds the seeded contradiction: one clash row, linked, and the button is shut.
    const blocked = overview({ check: CONTRADICTION, attention: ATTENTION.slice(0, 1) });
    const before = render(<WorkspaceOverview overview={blocked} />);
    expect(before).toContain(`href="${eventRoute(EVENT_ID)}"`);
    expect(before).toContain('Publish · fix 1 issue first');
    expect(publishBlockers(blocked.check)).toBe(1);

    // After the author fixes it, the check is consistent and the button is open.
    const fixed = overview({ check: CONSISTENT, attention: [] });
    const after = render(<WorkspaceOverview overview={fixed} />);
    expect(after).not.toContain('fix 1 issue first');
    expect(after).toMatch(/<button(?![^>]*disabled)[^>]*>Publish<\/button>/);
    expect(publishBlockers(fixed.check)).toBe(0);

    // The publish answers with the new release's number.
    expect(
      describePublish({
        status: 'published',
        operationId: '00000000-0000-4000-8000-000000000001',
        releaseId: '00000000-0000-4000-8000-000000000002',
        number: 4,
        warnings: [],
      }),
    ).toBe('Published as release 4.');
  });
});

describe('what changed since the live release', () => {
  it('names the release, and gives each item a Draft and Ready toggle that says which is on', () => {
    const html = render(<ChangesList changes={overview().changes} />);
    expect(html).toContain('Changed since release 3');
    expect(html).toContain(text.changes.note);
    expect(html).toContain('role="group" aria-label="Readiness of Badr"');
    expect(html).toMatch(
      /aria-pressed="false"[^>]*>Draft<\/button><button[^>]*aria-pressed="true"[^>]*>Ready/,
    );
    expect(html).toMatch(
      /aria-pressed="true"[^>]*>Draft<\/button><button[^>]*aria-pressed="false"[^>]*>Ready/,
    );
    expect(html).toContain('Person');
    expect(html).toContain('· Draft');
    expect(html).toContain('· Changes go live');
  });

  it('reads sensibly before the first release', () => {
    const html = render(
      <ChangesList
        changes={{
          since: null,
          items: overview().changes.items,
          more: 3,
          draftCounts: overview().changes.draftCounts,
        }}
      />,
    );
    expect(html).toContain(text.changes.headingNone);
    expect(html).toContain('and 3 more');
    expect(
      render(<ChangesList changes={{ since: null, items: [], more: 0, draftCounts: NO_DRAFTS }} />),
    ).toContain(text.changes.emptyNone);
  });

  it('saves a toggle as the set_readiness operation the editors use', () => {
    const [item] = overview().changes.items;
    expect(
      readinessEdit({ type: 'event', id: EVENT_ID, title: item?.title ?? '' }, 'draft'),
    ).toEqual({
      summary: 'Marked “Badr” as a draft',
      operations: [{ op: 'set_readiness', type: 'event', id: EVENT_ID, readiness: 'draft' }],
    });
  });
});

describe('the release history', () => {
  it('lists the releases in the order given, newest first, with their notes', () => {
    const html = render(<ReleaseList releases={RELEASES} />);
    const numbers = [...html.matchAll(/Release (\d+)/g)].map((match) => match[1]);
    expect(numbers).toEqual(['3', '2', '1']);
    expect(html).toContain('Third');
    expect(html).toContain(text.releases.noNotes);
    expect(html).toContain('2026-11-28');
  });

  it('offers the restore check on every release', () => {
    const html = render(<ReleaseList releases={RELEASES} />);
    expect(html.split(text.releases.verify.button)).toHaveLength(RELEASES.length + 1);
  });

  it('says so when nothing has been published', () => {
    expect(render(<ReleaseList releases={[]} />)).toContain(text.releases.empty);
  });
});

describe('the workspace overview', () => {
  it('shows the four counts, the sections, and a link to the full history when it is long', () => {
    const html = render(
      <WorkspaceOverview
        overview={overview({
          check: CONTRADICTION,
          releases: [
            ...RELEASES,
            {
              id: '00000000-0000-4000-8000-000000000f00',
              number: 4,
              notes: null,
              publishedAt: '2026-12-01T10:00:00.000Z',
            },
          ],
        })}
      />,
    );
    expect(html).toContain('>Workspace<');
    expect(html).toContain('>23<');
    expect(html).toContain('>14<');
    expect(html).toContain('ready to publish');
    expect(html).toMatch(/>1<\/span><span[^>]*>clash</);
    expect(html).toContain(text.attention.heading);
    expect(html).toContain(`href="${authorRoutes.releases}"`);
  });

  it('puts what changed since the release above what needs attention', () => {
    const html = render(<WorkspaceOverview overview={overview({ attention: ATTENTION })} />);
    const changed = html.indexOf('Changed since release 3');
    const attention = html.indexOf(text.attention.heading);
    expect(changed).toBeGreaterThan(-1);
    expect(attention).toBeGreaterThan(changed);
  });
});
