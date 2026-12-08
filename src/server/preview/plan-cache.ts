import 'server-only';

/**
 * The one place the author's preview keeps anything between requests (M70, ADR 0004 rule 4's
 * exception). Planning a release reads the whole workspace and solves it, so the pages and API
 * calls of one preview (the weave, then the event pane) must share one plan: this keeps the
 * newest answer for each drafts setting, with the key it was made for. The key is the id of the
 * newest workspace edit, so a save makes a new key and the next read plans again.
 *
 * It is plain module state on purpose and the only one: a server instance holds at most two
 * entries (drafts in, drafts out), each dropped as soon as a newer key replaces it, so it
 * cannot grow, and a serverless instance that is recycled just plans again. An answer is kept
 * only when `keep` says so: a blocked plan is asked for again every time, because writes that are
 * no workspace edit (a file verified, a hadith collection added; see `readPreview`) can unblock it.
 */
export type PlanCache<T> = (
  /** Whether the plan holds drafts. */
  includeDrafts: boolean,
  /** The newest workspace edit the plan is made for. */
  key: string,
  /** Makes the answer when none is kept for this setting and key. */
  build: () => Promise<T>,
) => Promise<T>;

export function createPlanCache<T>(keep: (answer: T) => boolean): PlanCache<T> {
  const kept = new Map<boolean, { readonly key: string; readonly answer: Promise<T> }>();
  return (includeDrafts, key, build) => {
    const held = kept.get(includeDrafts);
    if (held?.key === key) {
      return held.answer;
    }
    // Several requests that ask while it is being made share it. A failure or an answer that is
    // not to be kept is forgotten, unless a newer key has already taken its place.
    const forget = () => {
      if (kept.get(includeDrafts)?.key === key) {
        kept.delete(includeDrafts);
      }
    };
    // `build` starts after the entry is kept, so `forget` finds it even if `build` fails at once.
    const answer = Promise.resolve()
      .then(build)
      .then(
        (built) => {
          if (!keep(built)) {
            forget();
          }
          return built;
        },
        (error: unknown) => {
          forget();
          throw error;
        },
      );
    kept.set(includeDrafts, { key, answer });
    return answer;
  };
}
