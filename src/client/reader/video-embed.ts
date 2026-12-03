/** What a video figure of rich text says (the renderer's `data-*` attributes). */
export interface VideoSpan {
  readonly provider: string;
  readonly videoId: string;
  /** Seconds into the video. */
  readonly start: string;
  readonly end: string | undefined;
}

/**
 * The address of the player for the cited part of a video, or `null` for a provider this app
 * does not embed. It uses the provider's no-cookie host, and it is only built when the reader
 * presses play: until then the page loads nothing from the provider.
 */
export function videoEmbedUrl(video: VideoSpan): string | null {
  if (video.provider !== 'youtube' || !/^[A-Za-z0-9_-]+$/.test(video.videoId)) {
    return null;
  }
  const params = new URLSearchParams({ autoplay: '1', rel: '0', start: video.start });
  if (video.end !== undefined) {
    params.set('end', video.end);
  }
  return `https://www.youtube-nocookie.com/embed/${video.videoId}?${params.toString()}`;
}
