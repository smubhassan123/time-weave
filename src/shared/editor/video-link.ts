/**
 * YouTube links and the start and end times of a video block (plan 7.9, "Video"). Pasting a
 * link makes a video block that keeps the link's start time; the author may add an end time.
 */

export interface YouTubeSpan {
  readonly provider: 'youtube';
  readonly videoId: string;
  /** Seconds into the video. */
  readonly start: number;
  /** Seconds into the video, after `start`; `null` plays to the end. */
  readonly end: number | null;
}

const HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'www.youtube-nocookie.com',
  'youtu.be',
]);

const VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/u;

/** Seconds from `90`, `90s`, `1m30s`, `1h2m3s`, `1:30`, or `1:02:03`; `null` when it is none of them. */
export function parseVideoTime(text: string): number | null {
  const value = text.trim().toLowerCase();
  if (/^\d+$/u.test(value)) {
    return Number(value);
  }
  const clock = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/u.exec(value);
  if (clock !== null) {
    return Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
  }
  const words = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/u.exec(value);
  if (words !== null && value !== '') {
    return Number(words[1] ?? 0) * 3600 + Number(words[2] ?? 0) * 60 + Number(words[3] ?? 0);
  }
  return null;
}

/** `4:12` for 252 seconds, `1:02:03` for an hour and more. */
export function formatVideoTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  return hours === 0
    ? `${String(minutes)}:${rest}`
    : `${String(hours)}:${String(minutes).padStart(2, '0')}:${rest}`;
}

function videoIdOf(url: URL): string | null {
  if (url.hostname === 'youtu.be') {
    return url.pathname.slice(1).split('/')[0] ?? null;
  }
  if (url.pathname === '/watch') {
    return url.searchParams.get('v');
  }
  const [, kind, id] = url.pathname.split('/');
  return kind === 'embed' || kind === 'shorts' || kind === 'live' ? (id ?? null) : null;
}

/**
 * The video a pasted text is a link to, with its start (`t` or `start`) and end (`end`) times,
 * or `null` when the text is anything else. Only YouTube links are video blocks: any other
 * pasted link stays plain text, as outside links always do.
 */
export function parseYouTubeLink(text: string): YouTubeSpan | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !HOSTS.has(url.hostname)) {
    return null;
  }
  const videoId = videoIdOf(url);
  if (videoId === null || !VIDEO_ID.test(videoId)) {
    return null;
  }
  const start = parseVideoTime(url.searchParams.get('start') ?? url.searchParams.get('t') ?? '0');
  const end = parseVideoTime(url.searchParams.get('end') ?? '');
  return {
    provider: 'youtube',
    videoId,
    start: start ?? 0,
    end: end !== null && end > (start ?? 0) ? end : null,
  };
}
