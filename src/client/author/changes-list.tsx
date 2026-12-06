'use client';

import { useRouter } from 'next/navigation';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate, plural } from '@/shared/helpers';
import { readinessTypeSchema } from '@/shared/model';
import type { ChangeItem, MarkAllReadyRequest, Overview } from '@/shared/model';
import { strings } from '@/shared/strings';

import { useAuthorCheck } from './author-check';
import styles from './overview.module.css';
import { readinessEdit } from './publish-readiness';

const text = strings.author.workspace.changes;

/** Draft or Ready for one item, saved with the same `set_readiness` operation the editors use. */
function ReadinessToggle({ item }: { readonly item: ChangeItem }) {
  const router = useRouter();
  const { report } = useAuthorCheck();
  const [state, save] = useApiAction(authorApi.saveEdit);
  const pending = state.status === 'pending';
  const set = async (readiness: ChangeItem['readiness']) => {
    if (readiness === item.readiness) {
      return;
    }
    const result = await save(readinessEdit(item, readiness));
    if (result.ok) {
      report(result.data.check);
      router.refresh();
    }
  };
  const failed = state.status === 'done' && !state.result.ok ? state.result.error.message : null;
  return (
    <>
      <div
        className={styles.toggle}
        role="group"
        aria-label={fillTemplate(text.readinessLabel, { title: item.title })}
      >
        {(['draft', 'ready'] as const).map((readiness) => (
          <button
            key={readiness}
            type="button"
            className={styles.toggleButton}
            aria-pressed={item.readiness === readiness}
            disabled={pending}
            onClick={() => {
              void set(readiness);
            }}
          >
            {text[readiness]}
          </button>
        ))}
      </div>
      {failed !== null && (
        <p className={styles.error} role="alert">
          {fillTemplate(text.error, { message: failed })}
        </p>
      )}
    </>
  );
}

/**
 * "Mark all ready (N)", and one button per type when more than one has drafts. It is one edit
 * of `set_readiness` operations, so the edit history can undo it whole.
 */
function MarkAllReady({ counts }: { readonly counts: Overview['changes']['draftCounts'] }) {
  const router = useRouter();
  const { report } = useAuthorCheck();
  const [state, save] = useApiAction(authorApi.markAllReady);
  const pending = state.status === 'pending';
  const types = readinessTypeSchema.options.filter((type) => counts[type] > 0);
  const total = types.reduce((sum, type) => sum + counts[type], 0);
  if (total === 0) {
    return null;
  }
  const markAll = async (request: MarkAllReadyRequest) => {
    const result = await save(request);
    if (result.ok) {
      report(result.data.check);
      router.refresh();
    }
  };
  const failed = state.status === 'done' && !state.result.ok ? state.result.error.message : null;
  return (
    <div className={styles.markAll}>
      <button
        type="button"
        className={styles.markAllButton}
        disabled={pending}
        onClick={() => {
          void markAll({});
        }}
      >
        {fillTemplate(text.markAll.button, { count: total })}
      </button>
      {types.length > 1 &&
        types.map((type) => (
          <button
            key={type}
            type="button"
            className={styles.markAllButton}
            disabled={pending}
            onClick={() => {
              void markAll({ type });
            }}
          >
            {fillTemplate(text.markAll.typeButton, {
              things: plural(counts[type], text.markAll.things[type]),
            })}
          </button>
        ))}
      <span className={styles.note}>{text.markAll.note}</span>
      {failed !== null && (
        <p className={styles.error} role="alert">
          {fillTemplate(text.error, { message: failed })}
        </p>
      )}
    </div>
  );
}

/**
 * "Changed since release N" (W13): the items that are new, changed, or taken out since the live
 * release, each with its Draft/Ready toggle. Only items marked Ready go into the next release.
 */
export function ChangesList({ changes }: { readonly changes: Overview['changes'] }) {
  const { since, items, more, draftCounts } = changes;
  return (
    <section className={styles.section} aria-labelledby="changes-heading">
      <div className={styles.sectionHead}>
        <h2 id="changes-heading" className={styles.sectionTitle}>
          {since === null ? text.headingNone : fillTemplate(text.heading, { number: since })}
        </h2>
        <span className={styles.note}>{text.note}</span>
      </div>
      <MarkAllReady counts={draftCounts} />
      {items.length === 0 ? (
        <p className={styles.note}>{since === null ? text.emptyNone : text.empty}</p>
      ) : (
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={`${item.type}:${item.id}`} className={styles.row}>
              <span className={styles.changeKind}>{text.kinds[item.kind]}</span>
              <span className={styles.changeText}>
                {item.title} <span className={styles.changeWhat}>· {text.what[item.what]}</span>
                {item.detail !== null && (
                  <span className={styles.changeWhat}> · {item.detail}</span>
                )}
              </span>
              <ReadinessToggle item={item} />
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className={styles.note}>{fillTemplate(text.more, { count: more })}</p>}
    </section>
  );
}
