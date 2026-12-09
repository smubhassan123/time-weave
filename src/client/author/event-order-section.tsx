'use client';

import Link from 'next/link';

import { IsolatedText } from '@/client/components/isolated-text';
import { assertNever, fillTemplate } from '@/shared/helpers';
import type {
  EventListItem,
  EventOrderResponse,
  OrderAnswer,
  OrderRule,
  RelatedEventOrder,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { participationAnchor, ruleAnchor, targetRoute } from './author-routes';
import { eventLabels } from './event-labels';
import type { EventLabels } from './event-labels';
import { eventRuleText } from './event-rule-text';
import styles from './form-controls.module.css';
import { useEventOrder } from './use-event-order';
import type { EventOrderState } from './use-event-order';

const text = strings.author.event.editor.order;

/** The groups, in the order the section lists them. */
const GROUPS: readonly OrderAnswer[] = ['before', 'after', 'same_time', 'unknown'];

/** A rule of a deciding chain in plain words, and where it is edited (none for a rule every event has). */
function ruleLine(
  rule: OrderRule,
  labels: EventLabels,
): { readonly key: string; readonly words: string; readonly href: string | null } {
  switch (rule.kind) {
    case 'author':
      return {
        key: rule.ruleId,
        words: fillTemplate(text.rule, {
          subject: labels.title(rule.subjectEventId),
          sentence: eventRuleText(rule.rule, { eventId: rule.subjectEventId }, labels).sentence,
        }),
        href: `${targetRoute(rule.editor)}#${ruleAnchor(rule.ruleId)}`,
      };
    case 'implied':
      return {
        key: rule.participationId,
        words: fillTemplate(text.implied, {
          name: rule.entityName,
          title: rule.eventTitle,
          implication: strings.author.event.editor.who.impliedRules[rule.property],
        }),
        href: `${targetRoute(rule.editor)}#${participationAnchor(rule.participationId)}`,
      };
    case 'momentary':
    case 'positive':
      return {
        key: `${rule.kind}:${rule.eventTitle}`,
        words: fillTemplate(text[rule.kind], { title: rule.eventTitle }),
        href: null,
      };
    default:
      return assertNever(rule);
  }
}

function RelatedLine({ related, labels }: { related: RelatedEventOrder; labels: EventLabels }) {
  return (
    <li className={styles.ruleCard}>
      <Link href={targetRoute(related.editor)} className={styles.ruleSentence}>
        <IsolatedText>{related.title}</IsolatedText>
      </Link>
      <span className={styles.note}>
        <IsolatedText>{related.detail}</IsolatedText>
      </span>
      {related.answer === 'unknown' ? (
        <span className={styles.note}>{text.undecided}</span>
      ) : (
        <>
          <span className={styles.note}>{text.decidedBy}</span>
          <ul className={styles.ruleList}>
            {related.rules.map((rule) => {
              const { key, words, href } = ruleLine(rule, labels);
              return (
                <li key={key}>
                  {href === null ? (
                    <IsolatedText>{words}</IsolatedText>
                  ) : (
                    <Link href={href}>
                      <IsolatedText>{words}</IsolatedText>
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </li>
  );
}

/**
 * The order the engine worked out for one event, as the editor shows it: what the answer is, or
 * why there is none yet. The related events are grouped by the answer, and each lists the rules
 * that decide it; a pair no rule orders is listed as unknown and never guessed.
 */
export function EventOrderView({
  state,
  events,
  eventId,
}: {
  readonly state: EventOrderState;
  /** Every other event, for wording the rules that name them. */
  readonly events: readonly EventListItem[];
  readonly eventId: string;
}) {
  const labels = eventLabels(events, eventId);
  let body;
  switch (state.status) {
    case 'loading':
      body = <p className={styles.note}>{text.loading}</p>;
      break;
    case 'error':
      body = <p className={styles.note}>{text.error}</p>;
      break;
    case 'draft':
      body = <p className={styles.note}>{text.draft}</p>;
      break;
    case 'unavailable':
      body = <p className={styles.note}>{text.unavailable[state.reason]}</p>;
      break;
    case 'available':
      body =
        state.related.length === 0 ? (
          <p className={styles.note}>{text.empty}</p>
        ) : (
          GROUPS.map((answer) => {
            const group = state.related.filter((related) => related.answer === answer);
            return group.length === 0 ? null : (
              <div key={answer}>
                <h3 className={styles.note}>{text.groups[answer]}</h3>
                <ul className={styles.ruleList}>
                  {group.map((related) => (
                    <RelatedLine key={related.eventId} related={related} labels={labels} />
                  ))}
                </ul>
              </div>
            );
          })
        );
      break;
    default:
      return assertNever(state);
  }
  return (
    <section aria-labelledby="order-title" className={styles.card}>
      <h2 id="order-title" className={styles.sectionTitle}>
        {text.heading}
      </h2>
      <p className={styles.note}>{text.note}</p>
      {body}
    </section>
  );
}

/**
 * "How its order was worked out": asks for the order when the event is open, then shows the one
 * each save answers with (`savedOrder`). A new event that was not saved yet has none to show.
 */
export function EventOrderSection({
  eventId,
  saved,
  savedOrder,
  events,
}: {
  readonly eventId: string;
  /** Whether the event is saved; only a saved event is in the workspace's check. */
  readonly saved: boolean;
  /** The order the latest save answered with, if any. */
  readonly savedOrder: EventOrderResponse | null;
  readonly events: readonly EventListItem[];
}) {
  const state = useEventOrder(saved ? eventId : null, savedOrder);
  return state === null ? null : <EventOrderView state={state} events={events} eventId={eventId} />;
}
