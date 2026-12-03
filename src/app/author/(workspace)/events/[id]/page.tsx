import { notFound } from 'next/navigation';

import { EventEditor } from '@/client/author/event-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorEventEditor } from '@/server/author';
import { idSchema } from '@/shared/model';

/** The editor of one saved event. */
export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireAuthorPage();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) {
    notFound();
  }
  const page = await loadAuthorEventEditor(db, id.data);
  if (page === null) {
    notFound();
  }
  return <EventEditor key={id.data} data={page.data} options={page.options} />;
}
