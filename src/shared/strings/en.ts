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
    eyebrow: 'Islamic history · the first collection',
    headingLead: 'The early history of Islam,',
    headingEmphasis: 'through the lives that shaped it.',
    intro:
      'Drawn from the classical sources. Every date and role is cited, and where the record is uncertain, the uncertainty is shown rather than hidden.',
    continueReading: {
      label: 'Continue reading',
      position: '{position} of {total}',
      action: 'Continue',
    },
    start: {
      heading: 'Start with a life',
      allLives: 'All lives',
      filter: 'Kinds of lives',
      tabs: { person: 'People', polity: 'Empires', group: 'Tribes' },
      events: { one: '{count} event', other: '{count} events' },
      lifespan: {
        range: '{start} – {end}',
        born: 'b. {start}',
        died: 'd. {end}',
        since: '{start} –',
      },
    },
    how: {
      heading: 'How Time Weave works',
      steps: [
        {
          title: 'Read one life',
          body: 'Follow a person event by event, like the chapters of a book, with the sources beside the story.',
        },
        {
          title: 'Weave in others',
          body: 'Add the people they met. Their lives run on one calendar and draw together wherever they shared a moment.',
        },
        {
          title: 'Stop at any moment',
          body: 'Scroll to any year and see who was alive, how old they were, and which era it was.',
        },
      ],
    },
    weaves: {
      heading: 'Or open a weave',
      lives: { one: '{count} life', other: '{count} lives' },
      polities: { one: '{count} polity', other: '{count} polities' },
    },
    paths: {
      heading: 'The author’s tellings',
      events: { one: '{count} event', other: '{count} events' },
    },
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
