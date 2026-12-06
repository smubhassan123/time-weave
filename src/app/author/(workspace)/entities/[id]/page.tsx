import { notFound } from 'next/navigation';

import { EntityEditor } from '@/client/author/entity-editor';
import { requireAuthorPage } from '@/server/auth';
import {
  listAuthorEvents,
  listAuthorSourceOptions,
  loadAuthorEntityEditor,
  loadAuthorEntityEvents,
} from '@/server/author';
import { idSchema } from '@/shared/model';

/** The editor of one saved person, polity, or group. */
export default async function EditEntityPage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireAuthorPage();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) {
    notFound();
  }
  const data = await loadAuthorEntityEditor(db, id.data);
  if (data === null) {
    notFound();
  }
  const [events, sources, personEvents] = await Promise.all([
    listAuthorEvents(db),
    listAuthorSourceOptions(db),
    loadAuthorEntityEvents(db, data.id),
  ]);
  return (
    <EntityEditor
      key={data.id}
      entityType={data.entityType}
      data={data}
      others={data.others}
      events={events}
      sources={sources}
      personEvents={personEvents}
    />
  );
}
