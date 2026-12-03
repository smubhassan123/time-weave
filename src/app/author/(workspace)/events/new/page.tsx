import { notFound } from 'next/navigation';

import { EventEditor } from '@/client/author/event-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorEventEditor } from '@/server/author';

/** A new event. */
export default async function NewEventPage() {
  const { db } = await requireAuthorPage();
  const page = await loadAuthorEventEditor(db, null);
  if (page === null) {
    notFound();
  }
  return <EventEditor data={page.data} options={page.options} />;
}
