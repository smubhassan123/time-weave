import { notFound } from 'next/navigation';

import { EventEditor } from '@/client/author/event-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorEventEditor } from '@/server/author';
import { idSchema } from '@/shared/model';

/** A new event; `?with=<entity id>` starts it with that entity as a participant. */
export default async function NewEventPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { db } = await requireAuthorPage();
  const page = await loadAuthorEventEditor(db, null);
  if (page === null) {
    notFound();
  }
  const withEntity = idSchema.safeParse((await searchParams).with);
  return (
    <EventEditor
      data={page.data}
      options={page.options}
      withEntityId={withEntity.success ? withEntity.data : null}
    />
  );
}
