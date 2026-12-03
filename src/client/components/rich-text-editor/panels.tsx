'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { matchMentions } from '@/shared/editor';
import type { MentionIndex } from '@/shared/editor';
import type { SourceOption } from '@/shared/model';
import { strings } from '@/shared/strings';

import { eventLine } from './people';
import type { EventTarget } from './people';
import { PickerList } from './picker-panel';
import styles from './rich-text-editor.module.css';

const picker = strings.richTextEditor.picker;
const cite = strings.richTextEditor.cite;

/**
 * Links the selected words to an event: a search over the events, and the choice becomes the
 * mark on the selection (the toolbar's "# Event" with words selected).
 */
export function EventLinkPanel({
  events,
  onChoose,
  onClose,
}: {
  readonly events: MentionIndex<EventTarget>;
  readonly onChoose: (eventId: string) => void;
  readonly onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  // The panel opens because the author asked for it: the search is where they type next.
  useEffect(() => {
    search.current?.focus();
  }, []);
  const items = matchMentions(events, query).map(({ event }) => ({
    key: event.id,
    label: event.title,
    line: eventLine(event),
    color: null,
    choose: () => {
      onChoose(event.id);
    },
  }));
  return (
    <div className={styles.pickerInline}>
      <input
        type="search"
        ref={search}
        className={styles.search}
        aria-label={picker.searchEvents}
        placeholder={picker.searchEvents}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onClose();
          } else if (event.key === 'Enter') {
            event.preventDefault();
            items[0]?.choose();
          }
        }}
      />
      <PickerList items={items} selected={0} label={picker.events} empty={picker.noEvents} />
      <div className={styles.pickerFooter}>
        <button type="button" className={styles.pickerAction} onClick={onClose}>
          {picker.close}
        </button>
      </div>
    </div>
  );
}

/**
 * The citation marker: a source from the sources that exist, and where in it. It stores the
 * source's id and the locator only (the title is read from the source when the text is shown).
 */
export function CitePanel({
  sources,
  onCite,
  onClose,
}: {
  readonly sources: readonly SourceOption[];
  readonly onCite: (sourceId: string, locator: string | null) => void;
  readonly onClose: () => void;
}) {
  const sourceField = useId();
  const locatorField = useId();
  const [sourceId, setSourceId] = useState('');
  const [locator, setLocator] = useState('');

  function submit() {
    if (sourceId !== '') {
      onCite(sourceId, locator.trim() === '' ? null : locator.trim());
    }
  }

  return (
    // A group, not a form: the editor sits inside the record's own form.
    <div className={styles.panel} role="group" aria-label={cite.heading}>
      {sources.length === 0 ? (
        <p>{cite.noSources}</p>
      ) : (
        <div className={styles.panelRow}>
          <label className={styles.panelField} htmlFor={sourceField}>
            <span>{cite.source}</span>
            <select
              id={sourceField}
              value={sourceId}
              onChange={(event) => {
                setSourceId(event.target.value);
              }}
            >
              <option value="">{cite.choose}</option>
              {sources.map((source) => (
                <option key={source.id} value={source.id}>
                  {source.title}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.panelField} htmlFor={locatorField}>
            <span>{cite.locator}</span>
            <input
              id={locatorField}
              type="text"
              value={locator}
              placeholder={cite.locatorPlaceholder}
              onChange={(event) => {
                setLocator(event.target.value);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  submit();
                }
              }}
            />
          </label>
        </div>
      )}
      <div className={styles.panelRow}>
        {sources.length > 0 && (
          <button
            type="button"
            className={styles.panelButtonPrimary}
            disabled={sourceId === ''}
            onClick={submit}
          >
            {cite.insert}
          </button>
        )}
        <button type="button" className={styles.panelButton} onClick={onClose}>
          {cite.cancel}
        </button>
      </div>
    </div>
  );
}
