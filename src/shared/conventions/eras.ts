export interface StarterEra {
  key: string;
  name: string;
  /** The key of the era this one sits inside. */
  parentKey?: string;
}

/**
 * The starter eras the author may seed (plan 11.6). Data only: every boundary is a rule
 * relative to events, chosen by the author.
 */
export const starterEras = [
  { key: 'pre-islamic-arabia', name: 'Pre-Islamic Arabia' },
  { key: 'prophetic-era', name: 'Prophetic era' },
  { key: 'meccan-phase', name: 'Meccan phase', parentKey: 'prophetic-era' },
  { key: 'medinan-phase', name: 'Medinan phase', parentKey: 'prophetic-era' },
  { key: 'rashidun-era', name: 'Rashidun era' },
  { key: 'umayyad-era', name: 'Umayyad era' },
  { key: 'abbasid-era', name: 'Abbasid era' },
] as const satisfies readonly StarterEra[];
