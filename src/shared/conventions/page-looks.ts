import { z } from 'zod';

/**
 * The page looks an event can have, as the keys stored in `event_versions.look` (W6t, "The look
 * of its page"). Every look is a plain, geometric treatment of the event's page: no figurative
 * pattern. The look "from an image" needs an event's images and waits for the attachments
 * milestone (M46). The default is the database default.
 */
export const pageLooks = {
  default: { label: 'Plain vellum' },
  night_stars: { label: 'Night, star pattern' },
  earth_dust: { label: 'Earth and dust' },
} as const;

export type PageLook = keyof typeof pageLooks;

export const pageLookSchema = z.enum(Object.keys(pageLooks) as [PageLook, ...PageLook[]]);

/** The look of a stored key, or `null` for one these conventions do not name. */
export function pageLookOf(key: string): PageLook | null {
  const look = pageLookSchema.safeParse(key);
  return look.success ? look.data : null;
}
