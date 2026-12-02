import {
  parseReaderCookie,
  READER_COOKIE_NAME,
  type ReaderCookie,
  type DisplaySettings,
} from '@/shared/model';

const ONE_YEAR = 'Max-Age=31536000';

/** The cookie value: URL-encoded JSON. */
export function encodeReaderCookie(cookie: ReaderCookie): string {
  return encodeURIComponent(JSON.stringify(cookie));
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

/** Changes the settings and keeps everything else in the cookie (M35 adds reading progress). */
export function saveDisplaySettings(
  settings: DisplaySettings,
  cookieString: string,
  setCookie: (cookieString: string) => void,
  secure: boolean,
): void {
  writeReaderCookie({ ...readReaderCookie(cookieString), settings }, setCookie, secure);
}
