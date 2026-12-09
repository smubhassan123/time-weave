'use client';

import { useRouter } from 'next/navigation';
import { useOptimistic, useState, useTransition } from 'react';

import type { ApiResult } from '@/client/api/api-fetch';
import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate, plural } from '@/shared/helpers';
import { readinessTypeSchema } from '@/shared/model';
import type { ChangeItem, MarkAllReadyRequest, Overview } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ConfirmSheet } from './confirm-sheet';
import { DiscardChangesSheet } from './discard-changes';
import styles from './overview.module.css';
import { readinessEdit } from './publish-readiness';

const text = strings.author.workspace.changes;
const takeOff = strings.author.readiness.takeOffConfirm;

/**
 * A save of the workspace screen that is followed by a refresh of the screen (the refresh reads
 * the check). `pending` holds from the click until the save and the refresh have both finished,
 * so the buttons stay locked for as long as the screen shows the old state. `run` starts it, and
 * `optimistic` (called at once, inside the same transition) shows the new state meanwhile: it
 * falls back to the screen's own value when the transition ends, which is how a refused save
 * flips back. `failed` is the refusal's message.
 */
function useSaveThenRefresh<Request>(save: (request: Request) => Promise<ApiResult<unknown>>) {
  const router = useRouter();
  const [state, run] = useApiAction(save);
  const [pending, start] = useTransition();
  const failed = state.status === 'done' && !state.result.ok ? state.result.error.message : null;
  const saveThenRefresh = (request: Request, optimistic?: () => void) => {
    start(async () => {
      optimistic?.();
      if ((await run(request)).ok) {
        router.refresh();
      }
    });
  };
  return { pending, failed, saveThenRefresh };
}

/**
 * Draft or Ready for one item, saved with the same `set_readiness` operation the editors use.
 * A draft of something the release holds takes it off the site at the next publish, so that one
 * asks first (M83).
 */
function ReadinessToggle({ item }: { readonly item: ChangeItem }) {
  const { pending, failed, saveThenRefresh } = useSaveThenRefresh(authorApi.saveEditUnchecked);
  const [shown, showOptimistically] = useOptimistic(item.readiness);
  const [confirming, setConfirming] = useState(false);
  const save = (readiness: ChangeItem['readiness']) => {
    saveThenRefresh(readinessEdit(item, readiness), () => {
      showOptimistically(readiness);
    });
  };
  const set = (readiness: ChangeItem['readiness']) => {
    if (readiness === shown) {
      return;
    }
    if (readiness === 'draft' && item.what !== 'new') {
      setConfirming(true);
    } else {
      save(readiness);
    }
  };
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
            aria-pressed={shown === readiness}
            disabled={pending}
            onClick={() => {
              set(readiness);
            }}
          >
            {text[readiness]}
          </button>
        ))}
      </div>
      {confirming && (
        <ConfirmSheet
          title={takeOff.title}
          keep={takeOff.keep}
          confirm={takeOff.confirm}
          onClose={() => {
            setConfirming(false);
          }}
          onConfirm={() => {
            setConfirming(false);
            save('draft');
          }}
        >
          <p>{fillTemplate(takeOff.body, { title: item.title })}</p>
        </ConfirmSheet>
      )}
      {failed !== null && (
        <p className={styles.error} role="alert">
          {fillTemplate(text.error, { message: failed })}
        </p>
      )}
    </>
  );
}

/** "Discard…" on a row the release holds: puts the item back to what readers see (M83). */
function DiscardAction({ item }: { readonly item: ChangeItem }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.discard}
        aria-label={fillTemplate(text.discardLabel, { title: item.title })}
        onClick={() => {
          setOpen(true);
        }}
      >
        {text.discard}
      </button>
      {open && (
        <DiscardChangesSheet
          item={item}
          onClose={() => {
            setOpen(false);
          }}
          onDone={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      )}
    </>
  );
}

/**
 * "Mark all ready (N)", and one button per type when more than one has drafts. It is one edit
 * of `set_readiness` operations, so the edit history can undo it whole.
 */
function MarkAllReady({ counts }: { readonly counts: Overview['changes']['draftCounts'] }) {
  const { pending, failed, saveThenRefresh } = useSaveThenRefresh(authorApi.markAllReady);
  const types = readinessTypeSchema.options.filter((type) => counts[type] > 0);
  const total = types.reduce((sum, type) => sum + counts[type], 0);
  if (total === 0) {
    return null;
  }
  const markAll = (request: MarkAllReadyRequest) => {
    saveThenRefresh(request);
  };
  return (
    <div className={styles.markAll}>
      <button
        type="button"
        className={styles.markAllButton}
        disabled={pending}
        onClick={() => {
          markAll({});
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
              markAll({ type });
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
                {item.title}{' '}
                <span className={styles.changeWhat}>
                  · {item.what === 'new' ? text.what.new[item.readiness] : text.what[item.what]}
                </span>
                {item.detail !== null && (
                  <span className={styles.changeWhat}> · {item.detail}</span>
                )}
              </span>
              <ReadinessToggle item={item} />
              {item.what !== 'new' && <DiscardAction item={item} />}
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className={styles.note}>{fillTemplate(text.more, { count: more })}</p>}
    </section>
  );
}
