'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import { publicApi } from '@/client/api/public-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import { MAX_SELECTED_ENTITIES, PARTICIPANT_PAGE_SIZE, hrefs, weaveHref } from '@/shared/model';
import type { Composition, ParticipantEntity, ParticipantsPage } from '@/shared/model';
import { strings } from '@/shared/strings';

import { groupByRole } from './cast-groups';
import { compositionText } from './composition-text';
import styles from './event-cast.module.css';
import { LifeGlyph } from './life-glyph';
import { Spinner } from './loading';
import { glyphOf, PersonName } from './person-name';
import { readAsHref } from './read-as';
import type { EventPlace } from './read-as';

/** The avatar of a life in a list of who took part, as large as the text beside it (M79). */
export function CastAvatar({ entity }: { readonly entity: ParticipantEntity }) {
  return (
    <span className={styles.avatar}>
      <LifeGlyph
        id={entity.id}
        entityType={entity.type}
        honorificKey={entity.honorificKey}
        avatarKey={entity.avatarKey}
      />
    </span>
  );
}

/** How many of the others the reading page shows before "Show 20 more". */
export const CAST_SHOWN = 6;

export interface EventCastProps {
  readonly place: EventPlace;
  readonly event: { readonly id: string; readonly title: string };
  /**
   * `reading` is the list under an article, `people` the page of everyone in the event, and
   * `sheet` the same people in reader v2's sheet (M79): grouped by part, each with the avatar of
   * their kind of life and a link to their page, and nothing to pick or weave.
   */
  readonly mode: 'reading' | 'people' | 'sheet';
  /** The entity the page is read as, which the list leaves out because its part is shown apart. */
  readonly exclude: string | null;
  /** The life already in the weave, when there is one: the life in view, or who leads the page. */
  readonly weaveWith: string | null;
  /** The life in view when it takes part (the people page): already in your view, locked in. */
  readonly life: ParticipantEntity | null;
  readonly composition: Composition;
  /** The first page of the list, as the server read it. */
  readonly initial: ParticipantsPage;
}

interface Filters {
  readonly role: string | null;
  /** The text searched, as typed. */
  readonly q: string;
}

const NO_FILTERS: Filters = { role: null, q: '' };
const SEARCH_DELAY_MS = 300;

/**
 * Who else is in an event, a page at a time (W8, M10, W2b, M2b). Only roles and headlines load
 * here, 20 at a time through the participants API, so a long cast stays fast. The role chips
 * and the search ask for the first page of what they keep; "Show 20 more" continues the same
 * list with its cursor. Under an article it shows the first few with "Read as" and "Weave in";
 * on the people page it also searches, groups by role, and picks lives to weave in.
 */
export function EventCast(props: EventCastProps) {
  const { place, event, mode, exclude, composition, life } = props;
  const text = strings.reading.others;
  const peopleText = strings.people;
  const firstShown = mode === 'reading' ? CAST_SHOWN : PARTICIPANT_PAGE_SIZE;

  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [typed, setTyped] = useState('');
  const [loaded, setLoaded] = useState(props.initial);
  const [visible, setVisible] = useState(firstShown);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [call, run] = useApiAction(publicApi.participants);
  // The newest request; an answer to an older one (an earlier search) is dropped.
  const latest = useRef(0);
  const pending = call.status === 'pending';

  const queryOf = useCallback(
    (chosen: Filters, cursor?: string) => ({
      ...(cursor === undefined ? {} : { cursor }),
      ...(chosen.role === null ? {} : { role: chosen.role }),
      ...(chosen.q === '' ? {} : { q: chosen.q }),
      ...(exclude === null ? {} : { exclude }),
    }),
    [exclude],
  );

  const reload = useCallback(
    async (next: Filters) => {
      latest.current += 1;
      const mine = latest.current;
      setFilters(next);
      const result = await run(place.release, event.id, queryOf(next));
      if (mine === latest.current && result.ok) {
        setLoaded(result.data.participants);
        setVisible(firstShown);
      }
    },
    [run, place.release, event.id, queryOf, firstShown],
  );

  // The search asks once the reader pauses typing.
  useEffect(() => {
    if (typed === filters.q) {
      return;
    }
    const timer = setTimeout(() => {
      void reload({ role: filters.role, q: typed });
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [typed, filters, reload]);

  const showMore = async () => {
    const wanted = visible + PARTICIPANT_PAGE_SIZE;
    const cursor = loaded.nextCursor;
    if (loaded.items.length < wanted && cursor !== null) {
      const result = await run(place.release, event.id, queryOf(filters, cursor));
      if (!result.ok) {
        return;
      }
      const next = result.data.participants;
      setLoaded({
        ...next,
        items: [...loaded.items, ...next.items],
        entities: [...loaded.entities, ...next.entities],
      });
    }
    setVisible(wanted);
  };

  const entities = new Map(loaded.entities.map((entity) => [entity.id, entity]));
  const shown = loaded.items.slice(0, visible);
  const left = loaded.total - shown.length;
  const hasMore = left > 0 && (loaded.items.length > visible || loaded.nextCursor !== null);
  const everyone = composition.people + composition.groups;
  const roleLabelOf = (role: string) =>
    composition.roles.find((candidate) => candidate.role === role)?.roleLabel ?? role;
  const maxSelected = MAX_SELECTED_ENTITIES - (life === null ? 0 : 1);
  const sheet = mode === 'sheet';

  const row = (item: ParticipantsPage['items'][number], index: number) => {
    const entity = entities.get(item.entityId);
    if (entity === undefined) {
      return null;
    }
    const locked = life?.id === entity.id;
    const links = sheet ? null : (
      <span className={styles.actions}>
        <Link
          href={readAsHref(place, event.id, entity.id)}
          className={styles.readAs}
          aria-label={fillTemplate(text.readAs, { name: entity.name })}
        >
          {text.readAsShort}
        </Link>
        {mode === 'reading' ? (
          <Link
            href={weaveHref(place.release, {
              entities: [...(props.weaveWith === null ? [] : [props.weaveWith]), entity.id],
              mode: 'lanes',
              eventId: event.id,
            })}
            className={styles.weave}
            aria-label={fillTemplate(text.weaveInLabel, { name: entity.name })}
          >
            {text.weaveIn}
          </Link>
        ) : null}
      </span>
    );
    return (
      <li key={`${item.entityId}-${item.role}-${String(index)}`} className={styles.person}>
        {mode === 'people' ? (
          <input
            type="checkbox"
            className={styles.pick}
            checked={locked || selected.includes(entity.id)}
            disabled={locked || (!selected.includes(entity.id) && selected.length >= maxSelected)}
            aria-label={fillTemplate(peopleText.select, { name: entity.name })}
            onChange={() => {
              setSelected(
                selected.includes(entity.id)
                  ? selected.filter((id) => id !== entity.id)
                  : [...selected, entity.id],
              );
            }}
          />
        ) : null}
        {sheet ? (
          <CastAvatar entity={entity} />
        ) : (
          <span
            className={[styles.glyph, entity.type === 'person' ? '' : styles.glyphGroup].join(' ')}
            data-locked={locked ? '' : undefined}
            aria-hidden="true"
          >
            {glyphOf(entity)}
          </span>
        )}
        <span className={styles.personText}>
          <span className={styles.personLine}>
            <span className={styles.personName}>
              {sheet ? (
                <Link href={hrefs.entity(place.release, entity.id)} className={styles.personLink}>
                  <PersonName entity={entity} />
                </Link>
              ) : (
                <PersonName entity={entity} />
              )}
            </span>
            <span className={styles.personRole}> · {item.roleLabel}</span>
          </span>
          {item.headline === null ? null : <span className={styles.headline}>{item.headline}</span>}
        </span>
        {links}
      </li>
    );
  };

  const list =
    mode !== 'reading' ? (
      groupByRole(shown).map((group) => (
        <li key={group.role} className={styles.group}>
          <div className={styles.groupHead}>
            <span className={styles.groupName}>{roleLabelOf(group.role)}</span>
            <span className={styles.groupCount}>
              {filters.q === ''
                ? (composition.roles.find((role) => role.role === group.role)?.count ??
                  group.items.length)
                : group.items.length}
            </span>
          </div>
          <ul className={styles.people}>{group.items.map(row)}</ul>
        </li>
      ))
    ) : (
      <li className={styles.flat}>
        <ul className={styles.people}>{shown.map(row)}</ul>
      </li>
    );

  const selectedLives = [...(life === null ? [] : [life.id]), ...selected];
  const weaveCount = selected.length;

  return (
    <>
      {mode === 'reading' ? (
        // On narrow screens the cast is a page of its own (M10); this link is all there is here.
        <Link
          href={hrefs.eventPeople(place.release, event.id, place.lifeId ?? undefined)}
          className={styles.castLink}
        >
          {fillTemplate(text.link, {
            event: event.title,
            composition: compositionText(composition),
          })}
          <span aria-hidden="true"> ›</span>
        </Link>
      ) : null}
      <section
        className={[
          styles.cast,
          mode === 'reading' ? styles.castWide : '',
          sheet ? styles.castBare : '',
        ].join(' ')}
        aria-label={text.label}
      >
        {mode === 'reading' ? (
          <div className={styles.head}>
            <h2 className={styles.title}>
              {fillTemplate(exclude === null ? text.everyone : text.withPart, {
                event: event.title,
              })}
            </h2>
            <span className={styles.summary}>
              {compositionText(composition)} · {text.order}
            </span>
            {props.weaveWith === null ? null : (
              <Link
                href={weaveHref(place.release, {
                  entities: [props.weaveWith],
                  mode: 'lanes',
                  eventId: event.id,
                })}
                className={styles.compare}
              >
                {text.compareWith}
              </Link>
            )}
          </div>
        ) : sheet ? null : (
          <label className={styles.search}>
            <span className="visually-hidden">{peopleText.search}</span>
            <input
              type="search"
              className={styles.searchInput}
              placeholder={peopleText.search}
              value={typed}
              onChange={(changed) => {
                setTyped(changed.target.value);
              }}
            />
          </label>
        )}

        {composition.roles.length > 1 ? (
          <div
            className={styles.chips}
            role="group"
            aria-label={mode === 'reading' ? text.rolesLabel : peopleText.roles}
          >
            <button
              type="button"
              className={styles.chip}
              aria-pressed={filters.role === null}
              onClick={() => {
                void reload({ role: null, q: typed });
              }}
            >
              {fillTemplate(text.all, { count: everyone })}
            </button>
            {composition.roles.map((role) => (
              <button
                key={role.role}
                type="button"
                className={styles.chip}
                aria-pressed={filters.role === role.role}
                onClick={() => {
                  void reload({ role: role.role, q: typed });
                }}
              >
                {fillTemplate(text.role, { role: role.roleLabel, count: role.count })}
              </button>
            ))}
          </div>
        ) : null}

        {loaded.items.length === 0 && !pending ? (
          <p className={styles.note}>{text.none}</p>
        ) : (
          <ul className={styles.list} aria-busy={pending}>
            {list}
          </ul>
        )}

        {call.status === 'done' && !call.result.ok ? (
          <p className={styles.note} role="alert">
            {text.failed}{' '}
            <button
              type="button"
              className={styles.more}
              onClick={() => {
                void reload(filters);
              }}
            >
              {text.retry}
            </button>
          </p>
        ) : null}

        <div className={styles.foot}>
          <span className={styles.note} aria-live="polite">
            {pending ? (
              <Spinner label={text.loading} />
            ) : (
              fillTemplate(text.showing, { shown: shown.length, total: loaded.total })
            )}
          </span>
          {hasMore ? (
            <button
              type="button"
              className={styles.more}
              disabled={pending}
              onClick={() => {
                void showMore();
              }}
            >
              {fillTemplate(text.showMore, { count: Math.min(PARTICIPANT_PAGE_SIZE, left) })}
            </button>
          ) : null}
        </div>

        {mode === 'people' ? (
          <div className={styles.weaveBar}>
            <span className={styles.note}>
              {fillTemplate(peopleText.selected, { count: weaveCount })}
              {life === null ? null : ` · ${fillTemplate(peopleText.inView, { name: life.name })}`}
              {selected.length >= maxSelected
                ? ` · ${fillTemplate(peopleText.limit, { count: MAX_SELECTED_ENTITIES })}`
                : ''}
            </span>
            {weaveCount === 0 ? (
              <span className={styles.weaveGo} aria-disabled="true">
                {peopleText.weaveNone}
              </span>
            ) : (
              <Link
                className={styles.weaveGo}
                href={weaveHref(place.release, {
                  entities: selectedLives,
                  mode: 'lanes',
                  eventId: event.id,
                })}
              >
                {fillTemplate(weaveCount === 1 ? peopleText.weave.one : peopleText.weave.other, {
                  count: weaveCount,
                })}
              </Link>
            )}
          </div>
        ) : null}
      </section>
    </>
  );
}
