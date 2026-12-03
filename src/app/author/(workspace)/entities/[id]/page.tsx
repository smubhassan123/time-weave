import { notFound } from 'next/navigation';

import { EntityEditor } from '@/client/author/entity-editor';
import { requireAuthorPage } from '@/server/auth';
import { listAuthorEvents, listAuthorSourceOptions, loadAuthorEntityEditor } from '@/server/author';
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
  const [events, sources] = await Promise.all([listAuthorEvents(db), listAuthorSourceOptions(db)]);
  return (
    <EntityEditor
      key={data.id}
      entityType={data.entityType}
      data={data}
      others={data.others}
      events={events}
      sources={sources}
    />
  );
}
