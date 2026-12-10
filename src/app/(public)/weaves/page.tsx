import { LinkList } from '@/client/components/link-list';
import { PageHead } from '@/client/components/page-head';
import { titled } from '@/client/components/page-title';
import { ReaderSwitchLink } from '@/client/components/reader-switch-link';
import { WeavesPicker } from '@/client/components/weaves-picker';
import { getCurrentHome } from '@/server/public/current-home';
import { getCurrentLives } from '@/server/public/current-lives';
import { getCurrentSuggestedWeaves } from '@/server/public/current-suggested-weaves';
import { knownLifeIds, listedLives } from '@/server/public/lives';
import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs, weavesQuerySchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../r/[release]/link-address';

import styles from './page.module.css';

// The live release changes when the author publishes, and nothing here may need a database
// when the app is built.
export const dynamic = 'force-dynamic';

export const metadata = titled(strings.weaves.title);

/**
 * The Weaves page (the shell's "Weaves"): the picker of lives, where `?entities=` holds the
 * lives picked so far, then weaves suggested from the lives that share the most events, then the
 * author's featured weaves (the same list as the home page's "Or open a weave"), none left out.
 */
export default async function WeavesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [home, lives, suggested] = await Promise.all([
    getCurrentHome(),
    getCurrentLives(),
    getCurrentSuggestedWeaves(),
  ]);
  const text = strings.weaves;
  // A query that is not a list of lives is the same as none: the page still opens.
  const asked = weavesQuerySchema.safeParse(await searchParams);
  const listed = lives === null ? [] : listedLives(lives);
  return (
    <div className={styles.weaves}>
      <PageHead title={text.heading} intro={text.intro} />
      <ReaderSwitchLink href={hrefs.weavesV2(null)} label={strings.weavesV2.try} />
      {lives === null || listed.length === 0 ? (
        <p className={styles.empty}>{strings.lives.empty}</p>
      ) : (
        <WeavesPicker
          release={lives.release}
          lives={listed}
          picked={knownLifeIds(listed, (asked.success ? asked.data.entities : undefined) ?? [])}
        />
      )}
      {suggested === null || suggested.weaves.length === 0 ? null : (
        <LinkList
          heading={text.suggestedHeading}
          items={suggested.weaves.map(({ lives: [first, second], shared }) => ({
            id: `${first.id}-${second.id}`,
            href: hrefs.comparison(suggested.release, {
              entities: [first.id, second.id],
              mode: 'lanes',
            }),
            title: fillTemplate(text.suggestedTitle, { first: first.name, second: second.name }),
            meta: plural(shared, strings.compare.sharedCount),
          }))}
        />
      )}
      {home === null || home.weaves.length === 0 ? null : (
        <LinkList
          heading={text.listHeading}
          items={home.weaves.map((weave) => ({
            id: weave.id,
            href: weave.href,
            title: weave.title,
            meta: plural(weave.count, strings.home.weaves[weave.kind]),
          }))}
        />
      )}
    </div>
  );
}
