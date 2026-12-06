'use client';

import { recoveryWays } from '@/client/components/status-page';
import { strings } from '@/shared/strings';

const text = strings.statusPages.error;

/**
 * The last resort, when the root layout itself breaks: it replaces the whole document, so it
 * brings its own <html> and <body>, has no stylesheet or server data, and uses plain links.
 */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          padding: '48px 16px',
          background: '#faf7f2',
          color: '#2a2420',
          fontFamily: 'Georgia, serif',
          lineHeight: 1.5,
        }}
      >
        <main style={{ maxWidth: 640, margin: '0 auto' }}>
          <p style={{ margin: '0 0 16px', fontFamily: 'system-ui, sans-serif', fontWeight: 600 }}>
            {strings.appName}
          </p>
          <h1 style={{ margin: '0 0 16px', fontWeight: 500 }}>{text.title}</h1>
          <p style={{ margin: '0 0 24px', color: '#5c5249' }}>{text.text}</p>
          <p style={{ display: 'flex', flexWrap: 'wrap', gap: 16, margin: 0 }}>
            <button
              type="button"
              onClick={reset}
              style={{
                padding: 0,
                border: 'none',
                background: 'none',
                font: 'inherit',
                textDecoration: 'underline',
                cursor: 'pointer',
              }}
            >
              {text.retry}
            </button>
            {recoveryWays.map((way) => (
              <a key={way.href} href={way.href} style={{ color: '#2a2420' }}>
                {way.label}
              </a>
            ))}
          </p>
        </main>
      </body>
    </html>
  );
}
