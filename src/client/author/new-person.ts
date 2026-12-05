'use client';

import { useCallback, useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import { fillTemplate } from '@/shared/helpers';
import type { SimilarEntityCandidate, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

import { planEntityEdit } from './entity-edit';
import { newEntityForm } from './entity-form';
import { emptyNameValues, namesPayload } from './name-parts';

const text = strings.richTextEditor.picker;

export type NewPersonPlan =
  | {
      readonly ok: true;
      readonly edit: WorkspaceEdit;
      /** The new person as the pickers list them. */
      readonly candidate: SimilarEntityCandidate;
    }
  | { readonly ok: false; readonly message: string };

/**
 * "+ New person" in the mention picker (plan 7.9): a draft person with just this name, made by
 * the same edit the person editor makes, so every rule of a person still applies. The author
 * fills in the rest on the person's own page.
 */
export function planNewPerson(
  name: string,
  ids: { readonly entityId: string; readonly lifespanEventId: string },
): NewPersonPlan {
  const names = { ...emptyNameValues(), english: name.trim() };
  const plan = planEntityEdit({ ...newEntityForm('person'), names }, null, {
    ...ids,
    sourceIds: [],
  });
  if (!plan.ok) {
    return { ok: false, message: Object.values(plan.errors.names)[0] ?? '' };
  }
  if (plan.edit === null) {
    return { ok: false, message: '' };
  }
  return {
    ok: true,
    edit: plan.edit,
    candidate: {
      id: ids.entityId,
      entityType: 'person',
      readiness: 'draft',
      displayName: names.english,
      aliases: [],
      names: namesPayload(names, 'person'),
      summary: null,
      honorificKey: null,
      imageryPolicy: 'default',
    },
  };
}

/**
 * The people an editor has added from a story so far, and the call that adds one: it saves the
 * draft through the usual edit and answers with its id, or `null` and a message when it could
 * not be made.
 */
export function useNewPeople() {
  const [, save] = useApiAction(authorApi.saveEdit);
  const [created, setCreated] = useState<readonly SimilarEntityCandidate[]>([]);
  const [error, setError] = useState<string | null>(null);

  const addPerson = useCallback(
    async (name: string): Promise<string | null> => {
      const plan = planNewPerson(name, {
        entityId: crypto.randomUUID(),
        lifespanEventId: crypto.randomUUID(),
      });
      if (!plan.ok) {
        setError(fillTemplate(text.newPersonFailed, { name, message: plan.message }));
        return null;
      }
      const result = await save(plan.edit);
      if (!result.ok) {
        setError(fillTemplate(text.newPersonFailed, { name, message: result.error.message }));
        return null;
      }
      setError(null);
      setCreated((people) => [...people, plan.candidate]);
      return plan.candidate.id;
    },
    [save],
  );

  return { created, error, addPerson } as const;
}
