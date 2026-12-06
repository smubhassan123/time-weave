import 'server-only';

import { formatNumrange, parseNumrange } from '@/server/codec/numrange';
import { canonicalJson } from '@/server/helpers/canonical-hash';
import { inChunks } from '@/server/helpers/in-chunks';
import type {
  ArtifactRepo,
  AssetRepo,
  AttachmentRepo,
  ComponentResultRow,
  PinnedInputRepo,
  ReleaseRepo,
  ResolvedEvent,
  ResultRepo,
  RoleRepo,
} from '@/server/repo';
import type { PublishedRelease } from '@/server/repo/public-release';
import { NORMALIZER_VERSION } from '@/shared/calendar';
import { eventKindSchema, roleTimingPropertySchema } from '@/shared/model';
import type { ReleaseVerification } from '@/shared/model';
import { COMPILER_VERSION, SOLVER_VERSION, compileRules, solve } from '@/shared/timing';
import type {
  CompileInput,
  CompileOutput,
  ConsistentSolveGroup,
  Group,
  SolveResult,
} from '@/shared/timing';
import type { Json } from '@/shared/types';

import { groupInputHash } from './input-hash';
import { timingRuleOfVersion } from './manifest';
import { createResultQueries, graphOf, rowsOf } from './results';

/**
 * The restore check (M48, docs/operations.md): does this database still hold a release that
 * reproduces exactly? It reads only what the release pins (`PinnedInputRepo`), compiles and
 * solves it again with the engine the release builder uses, and compares:
 *
 * - each recomputed group's input hash with the stored result of the release (the same four
 *   keys the builder reuses a result by), and the release's links with the recomputed groups;
 * - the stored windows of every event (start, end, possible extent, definite core) with the
 *   recomputed ones;
 * - the stored graph of every group in Storage with the recomputed one;
 * - every file the release holds (attached to a pinned event, or in a pinned text) with the
 *   database's record of it and the object in Storage.
 *
 * Whatever differs is reported in the answer, never thrown. What is thrown is only what stops
 * the check from running at all (the release does not exist, or the database or Storage does
 * not answer), which the route turns into the usual error. The engine's own failure is reported
 * as `engine`, apart from any difference in the data.
 */

export interface VerifyDeps {
  /** The published release with this number, or a `not_found` error. */
  readonly release: (number: number) => Promise<PublishedRelease>;
  readonly repos: {
    readonly releases: Pick<ReleaseRepo, 'get' | 'listComponents'>;
    readonly pinnedInputs: Pick<
      PinnedInputRepo,
      'entities' | 'events' | 'participations' | 'rules' | 'attachments'
    >;
    readonly roles: Pick<RoleRepo, 'list'>;
    readonly results: Pick<ResultRepo, 'findByHashes' | 'get' | 'listResolvedEvents'>;
    readonly assets: Pick<AssetRepo, 'getMany'>;
  };
  readonly artifacts: Pick<ArtifactRepo, 'getJson'>;
  readonly files: Pick<AttachmentRepo, 'exists'>;
}

type Mismatch = ReleaseVerification['mismatches'][number];
type MissingAsset = ReleaseVerification['missingAssets'][number];

/**
 * How many files and graphs go in one chunk. `inChunks` reads four chunks at once, so Storage is
 * asked about at most twelve at a time.
 */
const PARALLEL = 3;

const short = (hash: string) => hash.slice(0, 12);
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The ids of the files a stored `body_refs` or `about_refs` names (`{ assets: [...] }`). */
function assetsOf(refs: Json | null): string[] {
  if (refs === null || typeof refs !== 'object' || Array.isArray(refs)) {
    return [];
  }
  const assets = refs.assets;
  return Array.isArray(assets)
    ? assets.filter((asset): asset is string => typeof asset === 'string')
    : [];
}

/** What the timing engine reads of the release, as pinned: the same shape `compileInput` makes of a manifest. */
async function readCompileInput(
  deps: VerifyDeps,
  release: PublishedRelease,
  mismatches: Mismatch[],
): Promise<{ input: CompileInput; assetIds: Set<string> }> {
  const { pinnedInputs, roles } = deps.repos;
  const [entities, events, participations, ruleVersions, attachments, roleRows] = await Promise.all(
    [
      pinnedInputs.entities(release),
      pinnedInputs.events(release),
      pinnedInputs.participations(release),
      pinnedInputs.rules(release),
      pinnedInputs.attachments(release),
      roles.list({ includeArchived: true }),
    ],
  );
  const rules = ruleVersions.flatMap((version) => {
    const rule = timingRuleOfVersion(version);
    if (typeof rule === 'string') {
      mismatches.push({
        kind: 'unreadable',
        message: `Timing rule ${version.rule_id} (revision ${String(version.revision)}) cannot be read: ${rule}`,
      });
      return [];
    }
    return [{ id: version.rule_id, rule }];
  });
  const unreadable = (what: string) => {
    mismatches.push({ kind: 'unreadable', message: `${what} cannot be read.` });
    return [];
  };
  const input: CompileInput = {
    events: events.flatMap((event) => {
      const kind = eventKindSchema.safeParse(event.kind);
      return kind.success
        ? [{ id: event.id, kind: kind.data }]
        : unreadable(`Event ${event.id} has the kind "${event.kind}", which`);
    }),
    entities: entities.map((entity) => ({
      id: entity.id,
      lifespanEventId: entity.lifespan_event_id,
      isOngoing: entity.is_ongoing,
    })),
    roles: new Map(
      roleRows.flatMap((role) => {
        const property = roleTimingPropertySchema.safeParse(role.timing_property);
        return property.success
          ? [[role.key, property.data] as const]
          : unreadable(`Role ${role.key} has the timing property "${role.timing_property}", which`);
      }),
    ),
    participations: participations.map((participation) => ({
      id: participation.id,
      entityId: participation.entity_id,
      eventId: participation.event_id,
      roleKey: participation.role_key,
      impliedRulesEnabled: participation.implied_rules_enabled,
    })),
    rules,
  };
  const assetIds = new Set([
    ...entities.flatMap((entity) => assetsOf(entity.about_refs)),
    ...events.flatMap((event) => assetsOf(event.body_refs)),
    ...attachments.map((attachment) => attachment.asset_id),
  ]);
  return { input, assetIds };
}

/** Compiles and solves, or says what went wrong: a refusal of the input, a contradiction, or a crash. */
function runEngine(
  input: CompileInput,
): { compiled: CompileOutput; solved: SolveResult } | { problem: string } {
  try {
    const compiled = compileRules(input);
    if (compiled.issues.length > 0) {
      return {
        problem: `The compiler refused the pinned input (${compiled.issues.map((issue) => issue.code).join(', ')}).`,
      };
    }
    const solved = solve(compiled);
    const inconsistent = solved.groups.filter((group) => group.status === 'inconsistent');
    return inconsistent.length > 0
      ? {
          problem: `${String(inconsistent.length)} group(s) of the release are inconsistent, which a published release never is.`,
        }
      : { compiled, solved };
  } catch (error) {
    return { problem: `The engine failed: ${errorText(error)}` };
  }
}

/** A window as it reads back from the database: written as range text and read again. */
const stored = (window: Parameters<typeof formatNumrange>[0]) =>
  canonicalJson(parseNumrange(formatNumrange(window)));

/** The columns of a resolved event that a release shows, as comparable text. */
const boundsOf = (event: Omit<ResolvedEvent, 'component_result_id'>) =>
  canonicalJson([
    event.start_bound_kind,
    event.end_bound_kind,
    stored(event.start_window),
    stored(event.end_window),
    stored(event.possible_extent),
    stored(event.definite_core),
  ]);

function boundsMismatches(
  recomputed: readonly Omit<ResolvedEvent, 'component_result_id'>[],
  held: readonly ResolvedEvent[],
  resultId: string,
): Mismatch[] {
  const heldById = new Map(held.map((event) => [event.event_id, event]));
  const found: Mismatch[] = [];
  for (const event of recomputed) {
    const other = heldById.get(event.event_id);
    heldById.delete(event.event_id);
    if (other === undefined) {
      found.push({
        kind: 'bounds',
        message: `Event ${event.event_id} has no stored windows in result ${resultId}.`,
      });
    } else if (boundsOf(event) !== boundsOf(other)) {
      found.push({
        kind: 'bounds',
        message: `The stored windows of event ${event.event_id} (result ${resultId}) differ from the recomputed ones.`,
      });
    }
  }
  for (const eventId of heldById.keys()) {
    found.push({
      kind: 'bounds',
      message: `Result ${resultId} stores windows for event ${eventId}, which its recomputed group does not hold.`,
    });
  }
  return found;
}

async function graphMismatch(
  deps: VerifyDeps,
  result: ComponentResultRow,
  recomputed: unknown,
): Promise<Mismatch[]> {
  let held: unknown;
  try {
    held = await deps.artifacts.getJson(result.graph_artifact_key);
  } catch (error) {
    return [
      {
        kind: 'graph',
        message: `The graph of result ${result.id} (${result.graph_artifact_key}) cannot be read from Storage: ${errorText(error)}`,
      },
    ];
  }
  return canonicalJson(held) === canonicalJson(recomputed)
    ? []
    : [
        {
          kind: 'graph',
          message: `The stored graph of result ${result.id} differs from the recomputed one.`,
        },
      ];
}

async function missingAssets(
  deps: VerifyDeps,
  assetIds: ReadonlySet<string>,
): Promise<MissingAsset[]> {
  const rows = new Map(
    (await inChunks([...assetIds], (chunk) => deps.repos.assets.getMany(chunk))).map((asset) => [
      asset.id,
      asset,
    ]),
  );
  const missing: MissingAsset[] = [];
  const toCheck: { assetId: string; key: string }[] = [];
  for (const assetId of [...assetIds].sort()) {
    const asset = rows.get(assetId);
    if (asset === undefined) {
      missing.push({ assetId, reason: 'no_record' });
    } else if (asset.status !== 'verified') {
      missing.push({ assetId, reason: 'not_verified' });
    } else {
      toCheck.push({ assetId, key: asset.storage_key });
    }
  }
  const absent = await inChunks(
    toCheck,
    (chunk) =>
      Promise.all(
        chunk.map(async ({ assetId, key }) => ((await deps.files.exists(key)) ? [] : [assetId])),
      ).then((found) => found.flat()),
    PARALLEL,
  );
  return [
    ...missing,
    ...absent.map((assetId): MissingAsset => ({ assetId, reason: 'no_file' })),
  ].sort((a, b) => a.assetId.localeCompare(b.assetId));
}

/** What `GET /author/releases/{number}/verify` answers. */
export async function verifyRelease(
  deps: VerifyDeps,
  number: number,
): Promise<ReleaseVerification> {
  const release = await deps.release(number);
  const row = await deps.repos.releases.get(release.id);
  const mismatches: Mismatch[] = [];
  const { input, assetIds } = await readCompileInput(deps, release, mismatches);
  const files = await missingAssets(deps, assetIds);
  const done = (groups: number): ReleaseVerification => ({
    release: release.number,
    groups,
    reproduced: mismatches.length === 0 && files.length === 0,
    mismatches,
    missingAssets: files,
  });

  if (row === null) {
    throw new RangeError(`Release ${release.id} has no row`);
  }
  const versions = {
    normalizer_version: row.normalizer_version,
    compiler_version: row.compiler_version,
    solver_version: row.solver_version,
  };
  const running = {
    normalizer_version: NORMALIZER_VERSION,
    compiler_version: COMPILER_VERSION,
    solver_version: SOLVER_VERSION,
  };
  if (canonicalJson(versions) !== canonicalJson(running)) {
    mismatches.push({
      kind: 'engine_version',
      message: `The release was built with normalizer ${versions.normalizer_version}, compiler ${versions.compiler_version} and solver ${versions.solver_version}; this build has ${running.normalizer_version}, ${running.compiler_version} and ${running.solver_version}. Check it with the build that made it.`,
    });
  }

  const engine = runEngine(input);
  if ('problem' in engine) {
    mismatches.push({ kind: 'engine', message: engine.problem });
    return done(0);
  }
  const { compiled, solved } = engine;

  // The groups against the results the release links.
  const linked = new Set(
    (await deps.repos.releases.listComponents(release.id)).map((link) => link.component_result_id),
  );
  const hashes = compiled.groups.map((group) => groupInputHash(compiled, group));
  const results = new Map(
    (await inChunks(hashes, (chunk) => deps.repos.results.findByHashes(chunk, versions))).map(
      (result) => [result.input_hash, result],
    ),
  );
  const matched: { group: Group; result: ComponentResultRow }[] = [];
  for (const [index, group] of compiled.groups.entries()) {
    const hash = hashes[index] ?? '';
    const result = results.get(hash);
    if (result === undefined) {
      mismatches.push({
        kind: 'result_missing',
        message: `The group of ${String(group.eventIds.length)} event(s) around ${group.id} has no stored result for inputs ${short(hash)}.`,
      });
    } else if (!linked.has(result.id)) {
      mismatches.push({
        kind: 'result_unlinked',
        message: `The stored result ${result.id} for the group around ${group.id} is not linked to the release.`,
      });
    } else {
      matched.push({ group, result });
      linked.delete(result.id);
    }
  }
  for (const resultId of linked) {
    const result = await deps.repos.results.get(resultId);
    mismatches.push({
      kind: 'result_unexpected',
      message: `The release links result ${resultId}${result === null ? ' (not in the database)' : ` (inputs ${short(result.input_hash)})`}, which matches none of its recomputed groups.`,
    });
  }

  // The windows and graph of every matched group.
  const queries = createResultQueries(compiled, solved);
  const solvedGroups = new Map(solved.groups.map((group) => [group.groupId, group]));
  const held = Map.groupBy(
    await deps.repos.results.listResolvedEvents(matched.map(({ result }) => result.id)),
    (event) => event.component_result_id,
  );
  const graphs: { result: ComponentResultRow; graph: unknown }[] = [];
  for (const { group, result } of matched) {
    const outcome = solvedGroups.get(group.id);
    if (outcome?.status !== 'consistent') {
      mismatches.push({ kind: 'engine', message: `Group ${group.id} was not solved.` });
      continue;
    }
    const consistent: ConsistentSolveGroup = outcome;
    mismatches.push(
      ...boundsMismatches(
        rowsOf(consistent, group.eventIds, queries).events,
        held.get(result.id) ?? [],
        result.id,
      ),
    );
    graphs.push({ result, graph: graphOf(compiled, group, consistent) });
  }
  mismatches.push(
    ...(await inChunks(
      graphs,
      (chunk) =>
        Promise.all(chunk.map(({ result, graph }) => graphMismatch(deps, result, graph))).then(
          (found) => found.flat(),
        ),
      PARALLEL,
    )),
  );
  return done(compiled.groups.length);
}
