import { WorkspaceOverview } from '@/client/author/workspace-overview';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorOverview } from '@/server/author';

/** The workspace screen (W13): what needs attention, what changed, and publishing. */
export default async function WorkspacePage() {
  const { db } = await requireAuthorPage();
  return <WorkspaceOverview overview={await loadAuthorOverview(db)} />;
}
