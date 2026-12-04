import {
  parseReaderCookie,
  readMarkOf,
  READER_COOKIE_NAME,
  type ReaderCookie,
  type ReaderProgress,
  type DisplaySettings,
} from '@/shared/model';

const ONE_YEAR = 'Max-Age=31536000';

/**
 * What a browser keeps of one cookie is 4096 bytes of name and value together. The value is
 * URL-encoded, so every character is one byte; this leaves room under the limit.
 */
export const COOKIE_BUDGET = 4000;

const encodeValue = (cookie: ReaderCookie) => encodeURIComponent(JSON.stringify(cookie));

/**
 * The cookie value: URL-encoded JSON that fits the budget. When it does not, the oldest read
 * marks go first, then the oldest places, so the settings and the latest place always stay.
 */
export function encodeReaderCookie(cookie: ReaderCookie): string {
  let kept = cookie;
  let value = encodeValue(kept);
  while (READER_COOKIE_NAME.length + 1 + value.length > COOKIE_BUDGET) {
    if (kept.read.length > 0) {
      kept = { ...kept, read: kept.read.slice(0, -1) };
    } else if (kept.progress.length > 0) {
      kept = { ...kept, progress: kept.progress.slice(0, -1) };
    } else {
      break;
    }
    value = encodeValue(kept);
  }
  return value;
}

/** Never throws: a missing, corrupt, or old cookie gives the defaults. */
export function decodeReaderCookie(value: string | undefined): ReaderCookie {
  if (value === undefined) {
    return parseReaderCookie(undefined);
  }
  try {
    return parseReaderCookie(JSON.parse(decodeURIComponent(value)));
  } catch {
    // Bad percent-encoding or bad JSON is the same as no cookie.
    return parseReaderCookie(undefined);
  }
}

/** Reads the reader cookie out of a `document.cookie`-style string ("a=1; tw_reader=…"). */
export function readReaderCookie(cookieString: string): ReaderCookie {
  const prefix = `${READER_COOKIE_NAME}=`;
  const entry = cookieString
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return decodeReaderCookie(entry?.slice(prefix.length));
}

/** Gives the setter a full `Set-Cookie`-style string, as `document.cookie = …` takes it. */
export function writeReaderCookie(
  cookie: ReaderCookie,
  setCookie: (cookieString: string) => void,
  secure: boolean,
): void {
  const attributes = ['Path=/', ONE_YEAR, 'SameSite=Lax'];
  if (secure) {
    attributes.push('Secure');
  }
  setCookie([`${READER_COOKIE_NAME}=${encodeReaderCookie(cookie)}`, ...attributes].join('; '));
}

/** Changes the settings and keeps everything else in the cookie. */
export function saveDisplaySettings(
  settings: DisplaySettings,
  cookieString: string,
  setCookie: (cookieString: string) => void,
  secure: boolean,
): void {
  writeReaderCookie({ ...readReaderCookie(cookieString), settings }, setCookie, secure);
}

/** Remembers where the reader stopped in a life or path: one place per scope, moved to the front. */
export function saveProgress(
  entry: ReaderProgress,
  cookieString: string,
  setCookie: (cookieString: string) => void,
  secure: boolean,
): void {
  const cookie = readReaderCookie(cookieString);
  const others = cookie.progress.filter(
    (saved) => saved.scope !== entry.scope || saved.id !== entry.id,
  );
  writeReaderCookie(
    parseReaderCookie({ ...cookie, progress: [entry, ...others] }),
    setCookie,
    secure,
  );
}

/** Marks an event as read: it moves to the front of the read marks. */
export function markRead(
  eventId: string,
  cookieString: string,
  setCookie: (cookieString: string) => void,
  secure: boolean,
): void {
  const cookie = readReaderCookie(cookieString);
  const mark = readMarkOf(eventId);
  writeReaderCookie(
    parseReaderCookie({
      ...cookie,
      read: [mark, ...cookie.read.filter((saved) => saved !== mark)],
    }),
    setCookie,
    secure,
  );
}

/**
 * What opening a place of a life or a reading path does: the place is where "Continue reading"
 * returns to, and its event or step is marked read. `cookies` reads the cookie string afresh,
 * since saving the place changes it.
 */
export function rememberPlace(
  place: ReaderProgress,
  cookies: () => string,
  setCookie: (cookieString: string) => void,
  secure: boolean,
): void {
  saveProgress(place, cookies(), setCookie, secure);
  markRead(place.target, cookies(), setCookie, secure);
}

/** The events the reader has read, as the short marks the cookie keeps. */
export function readMarks(cookieString: string): ReadonlySet<string> {
  return new Set(readReaderCookie(cookieString).read);
}

export function isRead(eventId: string, cookieString: string): boolean {
  return readMarks(cookieString).has(readMarkOf(eventId));
}
