import { z } from 'zod';

/**
 * The page looks an event can have, as the keys stored in `event_versions.look` (W6t, "The look
 * of its page"). Every look but one is a plain, geometric treatment of the event's page: no
 * figurative pattern. `event_image` draws one of the event's own images behind the title, under
 * a darkening layer so the title reads (plan 11.9). The default is the database default.
 */
export const pageLooks = {
  default: { label: 'Plain vellum' },
  night_stars: { label: 'Night, star pattern' },
  earth_dust: { label: 'Earth and dust' },
  event_image: { label: 'One of its images' },
} as const;

export type PageLook = keyof typeof pageLooks;

export const pageLookSchema = z.enum(Object.keys(pageLooks) as [PageLook, ...PageLook[]]);

/** The look of a stored key, or `null` for one these conventions do not name. */
export function pageLookOf(key: string): PageLook | null {
  const look = pageLookSchema.safeParse(key);
  return look.success ? look.data : null;
}
