import { LoadingArea } from '@/client/components/loading';
import { PageHead } from '@/client/components/page-head';
import { PassagePage } from '@/client/components/passage-page';
import { strings } from '@/shared/strings';

/** The page while it waits for the release: its heading, which does not depend on it. */
export default function Loading() {
  const text = strings.passages.hadith;
  return (
    <PassagePage>
      <PageHead title={text.title} intro={text.intro} />
      <LoadingArea fill />
    </PassagePage>
  );
}
