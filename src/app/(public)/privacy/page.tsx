import { InfoPage } from '@/client/components/info-page';
import { titled } from '@/client/components/page-title';
import { strings } from '@/shared/strings';

export const metadata = titled(strings.privacy.title);

/** Static text from the strings: the same for every reader, so the page is built once. */
export default function PrivacyPage() {
  return <InfoPage page={strings.privacy} />;
}
