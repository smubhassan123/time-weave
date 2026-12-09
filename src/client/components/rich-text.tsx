'use client';

import { useEffect, useRef } from 'react';

import { videoEmbedUrl } from '@/client/reader/video-embed';

import styles from './rich-text.module.css';

/**
 * Stored rich text as readers see it (plan 10.10). `html` is only ever the output of the one
 * shared renderer (`renderStored` on the server): text and attributes are escaped there, and a
 * link can only be a URL from the release, so this is the one place the page sets HTML.
 *
 * A video is a figure with a play button and nothing from the provider. Pressing the button swaps
 * in the player for the cited span; before that the page makes no request to the provider.
 */
export function RichText({
  html,
  dropCap = false,
  quiet = false,
}: {
  html: string;
  dropCap?: boolean;
  /** Small and faded, for the part of someone in an event beside its story (reader v2). */
  quiet?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = root.current;
    if (container === null) {
      return;
    }
    const onClick = (event: MouseEvent) => {
      const figure =
        event.target instanceof Element
          ? event.target.closest('button.video-play')?.closest<HTMLElement>('figure.video')
          : null;
      if (figure === null || figure === undefined) {
        return;
      }
      const { provider = '', videoId = '', start = '0', end } = figure.dataset;
      const src = videoEmbedUrl({ provider, videoId, start, end });
      if (src === null) {
        return;
      }
      const player = document.createElement('iframe');
      player.src = src;
      player.title = figure.querySelector('button')?.textContent ?? '';
      player.allow = 'autoplay; encrypted-media; picture-in-picture';
      player.allowFullscreen = true;
      figure.replaceChildren(player);
    };
    container.addEventListener('click', onClick);
    return () => {
      container.removeEventListener('click', onClick);
    };
  }, [html]);

  return (
    <div
      ref={root}
      className={[styles.rich, dropCap ? styles.dropCap : '', quiet ? styles.quiet : ''].join(' ')}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
