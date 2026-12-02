import type { Metadata } from 'next';
import { Amiri, Inter, Newsreader } from 'next/font/google';
import type { ReactNode } from 'react';

import { readerInitScript } from '@/client/reader/init-script';
import { defaultDisplaySettings } from '@/shared/model';
import { strings } from '@/shared/strings';

import './globals.css';

// Self-hosted at build time: readers make no request to a font provider.
const newsreader = Newsreader({
  subsets: ['latin', 'latin-ext'],
  style: ['normal', 'italic'],
  axes: ['opsz'],
  variable: '--font-newsreader',
  display: 'swap',
});
const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600'],
  variable: '--font-inter',
  display: 'swap',
});
const amiri = Amiri({
  subsets: ['arabic'],
  weight: ['400', '700'],
  variable: '--font-amiri',
  display: 'swap',
});

export const metadata: Metadata = {
  title: strings.appName,
  description: 'A reading app for historical lives with honest, uncertain dates.',
};

/**
 * Every reader gets the same HTML: the default display settings as `data-*` attributes. The
 * inline script replaces them from the reader cookie before first paint, which is why
 * <html> suppresses the hydration warning for those attributes.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${inter.variable} ${amiri.variable}`}
      data-dates={defaultDisplaySettings.dates}
      data-ages={defaultDisplaySettings.ages}
      data-honorific={defaultDisplaySettings.honorific}
      data-names={defaultDisplaySettings.names}
      data-theme={defaultDisplaySettings.theme}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: readerInitScript() }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
