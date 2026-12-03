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
  api: {
    errors: {
      // The browser could not reach the server, or got an answer that is not the app's.
      network: 'The server could not be reached. Check your connection and try again.',
      invalid_response: 'The server answered in a way this page does not understand.',
    },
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
  weave: {
    title: { one: '{count} life', other: '{count} lives' },
    livesLabel: 'Lives in this view',
    canvasLabel: 'Weave of lives. Time runs from top to bottom.',
    axisLabel: 'Time',
    empty: 'None of these lives has an event with a date yet.',
    noDates: 'No dates are known for this life.',
    undated: '{count} undated',
    undatedLabel: '{count} events with no date. They are not placed on the calendar.',
    continues: 'Continues',
    open: {
      earlier: 'Nothing known limits it on the earlier side.',
      later: 'Nothing known limits it on the later side.',
    },
    frayed: {
      start: 'Birth date uncertain.',
      end: 'Death date uncertain.',
    },
    badge: { approximate: 'approximate', pending: '?' },
    words: {
      inYears: 'In {years}',
      sometimeInYears: 'Sometime in {years}',
      range: '{start} – {end}',
      from: 'From {when}',
      until: 'Until {when}',
      since: 'From {when}, continues',
      sharedWith: 'Shared with {names}.',
      role: 'Role: {role}.',
      approximate: 'Approximate: “{text}”.',
      approximateBare: 'The date is approximate.',
      pending: 'Date being worked out: “{text}”.',
      pendingBare: 'Date being worked out.',
    },
    legend: {
      heading: 'Marks in this weave',
      items: {
        'known-day': { name: 'Known day.', text: 'A solid bead.' },
        'known-period': {
          name: 'Known month or year.',
          text: 'The bead stretches across the whole month or year.',
        },
        between: {
          name: 'Sometime between.',
          text: 'Even, never shaded. It is not a “most likely” date.',
        },
        after: {
          name: 'After.',
          text: 'One side is open: nothing known limits it on the later side.',
        },
        before: {
          name: 'Before.',
          text: 'One side is open: nothing known limits it on the earlier side.',
        },
        span: { name: 'A span.', text: 'The thread thickens for a tenure or phase.' },
        'uncertain-span': {
          name: 'Span with uncertain ends.',
          text: 'Solid where it is certain, hatched where it might be.',
        },
        life: { name: 'A life.', text: 'The thread frays where birth or death is uncertain.' },
        continues: { name: 'Continues.', text: 'A tribe or group that still exists today.' },
        shared: {
          name: 'A shared moment.',
          text: 'Threads draw together and a gilt stitch ties them. One event; each life keeps its own role and story.',
        },
        period: {
          name: 'A period.',
          text: 'A wash behind every lane. Its edges move with the events that define them.',
        },
        undated: {
          name: 'Loose beads.',
          text: 'Events with no date. They are not placed on the calendar.',
        },
        approximate: {
          name: 'Approximate.',
          text: '“Around” in a source. A word badge only, never a placed range.',
        },
        pending: {
          name: 'Date being worked out.',
          text: 'The source’s wording is shown until it becomes a rule.',
        },
      },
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
      placeholder: 'The workspace screen is still to come. For now, start with the entities.',
      toEntities: 'Go to Entities',
    },
    shell: {
      title: 'Author workspace',
      navLabel: 'Author',
      nav: {
        overview: 'Overview',
        entities: 'Entities',
        events: 'Events',
        paths: 'Reading paths',
        sources: 'Sources',
        releases: 'Releases',
      },
      signOut: 'Sign out',
      check: {
        label: 'Consistency of the workspace',
        checking: 'Checking…',
        unavailable: 'Check unavailable',
        consistent: 'Consistent',
        contradictions: { one: '1 contradiction', other: '{count} contradictions' },
        problems: { one: '1 problem', other: '{count} problems' },
      },
      publish: {
        button: 'Publish release',
        pending: 'Publishing…',
        published: 'Published as release {number}.',
        publishedWithWarnings: {
          one: 'Published as release {number}, with 1 warning.',
          other: 'Published as release {number}, with {count} warnings.',
        },
        blockedByProblems: {
          one: 'Not published: 1 problem to fix first.',
          other: 'Not published: {count} problems to fix first.',
        },
        blockedByContradictions: {
          one: 'Not published: 1 contradiction to resolve first.',
          other: 'Not published: {count} contradictions to resolve first.',
        },
        failed: 'Publishing failed, and the live release is unchanged. {message}',
        error: 'Publishing did not start. {message}',
      },
    },
    entity: {
      list: {
        heading: 'Entities',
        empty: 'No entities yet. Start with a person, a polity, or a group.',
        newPerson: 'New person',
        newPolity: 'New polity',
        newGroup: 'New group',
        edit: 'Edit',
        ready: 'Ready',
        draft: 'Draft',
      },
      kinds: {
        person: 'Person',
        polity: 'Polity: empire, caliphate, state',
        group: 'Group: tribe, clan, movement',
      },
      editor: {
        breadcrumbRoot: 'Entities',
        newTitle: 'New {kind}',
        notSaved: 'Not saved yet',
        saved: 'Saved',
        unsaved: 'Unsaved changes',
        save: 'Save',
        saving: 'Saving…',
        fixFirst: 'Fix these before saving:',
        readiness: {
          ready: 'Ready',
          draft: 'Draft',
          markReady: 'Mark as ready',
          markDraft: 'Move back to draft',
          newNote: 'A new {kind} starts as a draft. Mark it ready after it is saved.',
        },
        sections: {
          names: '1 · Names',
          type: '2 · Type, honorific and images',
          lifespan: '3 · {start} and {end}',
          summary: '4 · Summary',
        },
        names: {
          parts: {
            ism: 'Ism · given name',
            nasab: 'Nasab · lineage',
            kunya: 'Kunya',
            laqab: 'Laqab · title',
            nisba: 'Nisba · affiliation',
          },
          arabic: 'Full name in Arabic',
          transliteration: 'Full name, transliterated',
          english: 'Name readers see',
          aliases: 'Also found by',
          addAlias: '+ Alias',
          aliasLabel: 'New alias',
          aliasAdd: 'Add',
          aliasCancel: 'Cancel',
          aliasRemove: 'Remove {alias}',
          errors: {
            required: 'Enter the name readers see.',
            honorific: 'Leave the honorific out of the name; choose it below.',
            notArabic: 'Write this name in Arabic script.',
            invalid: 'This name cannot be saved.',
          },
        },
        type: {
          kind: 'Kind of entity',
          kindFixed: 'Fixed once it is created.',
          honorific: 'Honorific after the name',
          honorificNone: 'None',
          honorificNote: "Readers choose how it is written; it's never stored in the name.",
          imagery: 'Pictures of this {kind}',
          imageryNote: 'Calligraphy, maps, places and objects are always fine.',
          imageryProphet: 'Pictures of a prophet can never be allowed.',
        },
        lifespan: {
          ongoing: 'Still exists today (for tribes and groups)',
          ongoingWithEnd: 'Remove the {end} rules first: a lifespan that continues has no {end}.',
          addDate: '+ {name} date',
          addAge: '+ Age at {end}',
          empty: 'No rules yet. A missing date stays missing; nothing is guessed.',
        },
        summary: 'Summary',
        aside: {
          check: {
            notChecked: 'Nothing has been checked yet.',
            consistent: 'The rules fit with everything else.',
            contradiction: 'Some rules cannot all be true.',
            invalid: 'The data has problems that stop a release.',
            pending: {
              one: '1 date is still waiting to be interpreted. It blocks nothing.',
              other: '{count} dates are still waiting to be interpreted. They block nothing.',
            },
            more: 'and {count} more',
          },
          find: {
            heading: 'How readers will find this {kind}',
            empty: 'The names you enter will appear here.',
          },
          duplicates: {
            heading: 'Possible duplicate',
            body: '“{name}” ({state}) has a similar name. Merging is always your call.',
            open: 'Open',
          },
        },
        summaries: { created: 'Created {kind} “{name}”', edited: 'Edited {kind} “{name}”' },
        lifespanTitle: 'Life of {name}',
        error: 'The entity was not saved. {message}',
      },
      date: {
        calendar: 'Calendar',
        calendars: {
          hijri: 'Hijri (AH)',
          julian: 'Julian (CE)',
          gregorian: 'Gregorian (CE)',
        },
        mode: 'Kind of date',
        modes: { on: 'One date', between: 'Between two dates' },
        precision: 'Known to the',
        precisions: { year: 'Year', month: 'Month', day: 'Day' },
        era: 'Era',
        eras: { ce: 'CE', bce: 'BCE' },
        year: 'Year',
        month: 'Month (1 to 12)',
        day: 'Day',
        from: 'From',
        to: 'To',
        betweenWording: 'between {from} and {to}',
        errors: {
          year: 'Enter the year as a whole number, 1 or more.',
          month: 'Enter the month as a number from 1 to 12.',
          day: 'Enter the day as a number from 1 to 31.',
          unsupported: 'This date cannot be used as a rule yet.',
        },
      },
      rules: {
        edit: 'Edit',
        done: 'Done',
        remove: 'Remove',
        ageCalendar: 'Years are counted in',
        ageCalendars: {
          hijri: 'Lunar years (Hijri)',
          julian: 'Solar years (Julian)',
          gregorian: 'Solar years (Gregorian)',
        },
        ageYears: 'Age in full years',
        verbs: {
          birth: 'Born',
          death: 'Died',
          founding: 'Founded',
          end: 'Ended',
          emergence: 'Emerged',
        },
        onDay: 'on',
        inPeriod: 'in',
        between: 'sometime between {from} and {to}',
        means: 'Means: {window}.',
        hijriTolerance: 'Hijri dates allow {days} days either way for the sighting of the moon.',
        pendingMeans:
          'Means: the date is saved as written but not interpreted yet. It blocks nothing.',
        age: '{verb} aged {years}, in {kind} years',
        lunar: 'lunar',
        solar: 'solar',
        ageMeans: 'Means: {years} full {kind} years pass from the {start} to the {end}.',
        incomplete: 'Not finished yet',
        kept: 'Another rule on this lifespan',
        keptMeans: 'It is edited with the events it connects. You can remove it here.',
        errors: { years: 'Enter the age as a whole number from 0 to {max}.' },
      },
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
