import type { Metadata } from 'next';

/** The `<title>` of a page: what is read, then where it is read ("Battle of Badr · The life of ʿAlī"). */
export const titled = (...parts: readonly string[]): Metadata => ({ title: parts.join(' · ') });
