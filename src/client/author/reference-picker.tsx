'use client';

import { useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { passageLabel } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import { QURAN_SURAHS, collectionKeySchema, passageKindSchema, surahOf } from '@/shared/model';
import type { HadithCollection } from '@/shared/model';
import { strings } from '@/shared/strings';

import controls from './form-controls.module.css';
import { SegmentedField, SelectField, TextField, choose, optionsOf } from './form-fields';
import { referenceOfForm } from './passage-form';
import type { PassageForm, PassageFormErrors } from './passage-form';

const text = strings.author.passage.editor.reference;
const KINDS = passageKindSchema.options;

/**
 * "Add a collection" (FU-189): a hadith collection is reference data, written directly by the
 * author with a key and an English name, and offered at once.
 */
function AddCollection({ onAdded }: { readonly onAdded: (collection: HadithCollection) => void }) {
  const words = text.addCollection;
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<{ key?: string; name?: string; failed?: string }>({});
  const [state, add] = useApiAction(authorApi.addHadithCollection);
  const adding = state.status === 'pending';

  async function submit() {
    const found = {
      ...(collectionKeySchema.safeParse(key.trim()).success ? {} : { key: words.errors.key }),
      ...(name.trim() === '' ? { name: words.errors.name } : {}),
    };
    setProblem(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    const result = await add({ key: key.trim(), nameEn: name.trim() });
    if (!result.ok) {
      setProblem({ failed: fillTemplate(words.errors.failed, { message: result.error.message }) });
      return;
    }
    onAdded(result.data);
    setOpen(false);
    setKey('');
    setName('');
  }

  return (
    <div className={controls.field}>
      <div className={controls.actions}>
        <button
          type="button"
          className={controls.addButton}
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          {words.open}
        </button>
      </div>
      {open && (
        <div className={controls.newSource} role="group" aria-label={words.open}>
          <TextField
            label={words.key}
            value={key}
            note={words.keyNote}
            error={problem.key}
            onEnter={() => void submit()}
            onChange={setKey}
          />
          <TextField
            label={words.name}
            value={name}
            note={words.nameNote}
            error={problem.name}
            onEnter={() => void submit()}
            onChange={setName}
          />
          {problem.failed !== undefined && (
            <span role="alert" className={controls.error}>
              {problem.failed}
            </span>
          )}
          <div className={controls.actions}>
            <button
              type="button"
              className={controls.pillButton}
              disabled={adding}
              onClick={() => void submit()}
            >
              {adding ? words.adding : words.add}
            </button>
            <button
              type="button"
              className={controls.pillButton}
              onClick={() => {
                setOpen(false);
              }}
            >
              {words.cancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The reference picker (M54): a Qur'an verse by surah and ayah range, held to the surah's
 * length, or a hadith by collection and number. A saved passage keeps its kind. The form owns
 * the values and `passage-form.ts` the rules; this only shows them and the problems found.
 */
export function ReferencePicker({
  form,
  errors,
  collections,
  kindLocked,
  onChange,
  onCollectionAdded,
}: {
  readonly form: PassageForm;
  readonly errors: PassageFormErrors | null;
  readonly collections: readonly HadithCollection[];
  /** A saved passage's kind never changes. */
  readonly kindLocked: boolean;
  readonly onChange: (change: Partial<PassageForm>) => void;
  readonly onCollectionAdded: (collection: HadithCollection) => void;
}) {
  const reference = referenceOfForm(form);
  const surah = surahOf(Number(form.surah));
  return (
    <>
      {kindLocked ? (
        <TextField
          label={text.kind}
          value={strings.author.passage.kinds[form.kind]}
          note={text.kindLocked}
          readOnly
          onChange={() => undefined}
        />
      ) : (
        <SegmentedField
          label={text.kind}
          value={form.kind}
          options={optionsOf(KINDS, strings.author.passage.kinds)}
          onChange={(raw) => {
            onChange({ kind: choose(KINDS, raw) ?? form.kind });
          }}
        />
      )}
      {form.kind === 'quran' ? (
        <div className={controls.gridWide}>
          <SelectField
            label={text.surah}
            value={form.surah}
            error={errors?.surah}
            options={[
              { value: '', label: text.surahChoose },
              ...QURAN_SURAHS.map((entry) => ({
                value: String(entry.number),
                label: fillTemplate(text.surahOption, {
                  number: entry.number,
                  name: entry.nameEn,
                  count: entry.ayahCount,
                }),
              })),
            ]}
            onChange={(next) => {
              onChange({ surah: next });
            }}
          />
          <TextField
            label={text.firstAyah}
            value={form.firstAyah}
            error={errors?.firstAyah}
            onChange={(firstAyah) => {
              onChange({ firstAyah });
            }}
          />
          <TextField
            label={text.lastAyah}
            value={form.lastAyah}
            error={errors?.lastAyah}
            note={
              surah === undefined
                ? undefined
                : fillTemplate(text.lastAyahNote, { count: surah.ayahCount })
            }
            onChange={(lastAyah) => {
              onChange({ lastAyah });
            }}
          />
        </div>
      ) : (
        <>
          <div className={controls.gridWide}>
            <SelectField
              label={text.collection}
              value={form.collectionKey}
              error={errors?.collection}
              options={[
                { value: '', label: text.collectionChoose },
                ...collections.map((collection) => ({
                  value: collection.key,
                  label: collection.nameEn,
                })),
              ]}
              onChange={(collectionKey) => {
                onChange({ collectionKey });
              }}
            />
            <TextField
              label={text.number}
              value={form.number}
              error={errors?.number}
              note={text.numberNote}
              onChange={(number) => {
                onChange({ number });
              }}
            />
          </div>
          <AddCollection
            onAdded={(collection) => {
              onCollectionAdded(collection);
              onChange({ collectionKey: collection.key });
            }}
          />
        </>
      )}
      {reference !== null && (
        <span className={controls.note}>
          {fillTemplate(text.reads, { reference: passageLabel(reference, collections) })}
        </span>
      )}
    </>
  );
}
