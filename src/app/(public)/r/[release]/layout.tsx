import type { ReactNode } from 'react';

import { PreviewBar, PreviewBlocked } from '@/client/components/preview-bar';
import { requireAuthorPage } from '@/server/auth';
import { currentPreview } from '@/server/preview';
import { PREVIEW_SEGMENT } from '@/shared/model';

import { setIncludeDraftsAction } from './preview-action';

/**
 * The layout of every page of a release. A published release has nothing of its own, so its
 * pages are drawn as they are. The author's preview (M70) has its bar above the page, and, when
 * the workspace has problems it cannot be drawn with, the problems in place of the page. Next.js
 * does not run a layout again when the visitor moves between pages that share it, so each page
 * checks the author itself too (`openLink`).
 */
export default async function ReleaseLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ release: string }>;
}) {
  if ((await params).release !== PREVIEW_SEGMENT) {
    return children;
  }
  const preview = await currentPreview(await requireAuthorPage());
  return (
    <>
      <PreviewBar
        includeDrafts={preview.includeDrafts}
        updatedAt={preview.updatedAt}
        setIncludeDrafts={setIncludeDraftsAction}
      />
      {preview.status === 'blocked' ? (
        <PreviewBlocked
          check={preview.check}
          includeDrafts={preview.includeDrafts}
          setIncludeDrafts={setIncludeDraftsAction}
        />
      ) : (
        children
      )}
    </>
  );
}
