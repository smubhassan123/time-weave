import { notFound } from 'next/navigation';

import { EntityEditor } from '@/client/author/entity-editor';
import { requireAuthorPage } from '@/server/auth';
import {
  listAuthorEntityCandidates,
  listAuthorEvents,
  listAuthorSourceOptions,
} from '@/server/author';
import { entityTypeSchema } from '@/shared/model';

/** A new person, polity, or group (`?type=person|polity|group`). */
export default async function NewEntityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { db } = await requireAuthorPage();
  const type = entityTypeSchema.safeParse((await searchParams).type);
  if (!type.success) {
    notFound();
  }
  const [others, events, sources] = await Promise.all([
    listAuthorEntityCandidates(db),
    listAuthorEvents(db),
    listAuthorSourceOptions(db),
  ]);
  return (
    <EntityEditor
      entityType={type.data}
      data={null}
      others={others}
      events={events}
      sources={sources}
    />
  );
}
