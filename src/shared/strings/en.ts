/**
 * Every UI string, in English (the launch language). One plain object: a later milestone adds
 * the other languages next to it. Labels for the display settings follow W12.
 */

const prophetHonorific = {
  ligature: 'ﷺ',
  english: 'peace be upon him',
  abbreviation: '(pbuh)',
};

export const en = {
  appName: 'Time Weave',
  nav: {
    label: 'Main',
    home: 'Home',
    read: 'Read',
    weave: 'Weave',
    lives: 'Lives',
    weaves: 'Weaves',
    howDatesWork: 'How dates work',
    search: 'Search',
    searchPlaceholder: 'Search any name',
  },
  footer: {
    disclaimer:
      "Dates and roles are the author's curation, and every event cites its sources. Where the sources are vague, Time Weave shows the uncertainty instead of choosing a date.",
    sourcesAndMethod: 'Sources and method',
    displaySettings: 'Display settings',
  },
  home: {
    heading: 'Time Weave',
    placeholder: 'Placeholder page. The reading app is under construction.',
  },
  author: {
    signIn: {
      title: 'Author sign-in',
      email: 'Email',
      password: 'Password',
      submit: 'Sign in',
      errors: {
        input: 'Enter your email and password.',
        // The same words for a wrong password and for someone who is not the author, so the page
        // never says which emails exist.
        refused: 'That email and password do not match the author account.',
      },
    },
    workspace: {
      heading: 'Workspace',
      placeholder: 'The workspace is under construction.',
      signOut: 'Sign out',
    },
  },
  honorific: { prophet: prophetHonorific },
  richText: { playVideo: 'Play video', source: 'Source' },
  settings: {
    title: 'Display settings',
    done: 'Done',
    close: 'Close',
    dates: {
      label: 'Dates',
      note: 'CE dates before 1582 follow the Julian calendar, as historians write them.',
      options: {
        'ah-ce': 'AH, then CE',
        'ce-ah': 'CE, then AH',
        ah: 'AH only',
        ce: 'CE only',
      },
    },
    ages: {
      label: 'Ages',
      note: 'Most early sources count ages in lunar years.',
      options: { lunar: 'Lunar years', solar: 'Solar years' },
    },
    honorific: {
      label: 'After the Prophet’s name',
      note: 'Honorifics for others follow the same choice.',
      options: prophetHonorific,
    },
    names: {
      label: 'Names',
      note: 'Transliteration, Arabic script, or both side by side.',
      options: { transliteration: 'ʿAlī', arabic: 'علي', both: 'Both' },
    },
    theme: {
      label: 'Appearance',
      note: 'Text size follows your browser’s zoom.',
      options: { light: 'Light', dark: 'Dark', system: 'Match my device' },
    },
  },
};
