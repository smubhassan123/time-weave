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
    undatedLabel:
      '{count} events with no date. They are not placed on the calendar. Open them to see how they fit.',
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
        approximate: 'Approximate wording (“around”)',
        approximateNote: 'On its own this fixes no dates. Add a tolerance to let rules use it.',
        toleranceYears: 'Give or take (years)',
        toleranceNote: 'Only for a date known to the year.',
        intercalation: 'Intercalation uncertain (early Hijri dates)',
        intercalationDays: 'Widen by (days either way, at least {min})',
        intercalationNote:
          'Leave the days empty and the date is saved as written, not interpreted.',
        errors: {
          approximateAndIntercalation:
            'Choose either approximate wording or intercalation uncertain, not both.',
          tolerance: 'Enter the years either side as a whole number, 0 or more.',
          toleranceNeedsYear: 'A tolerance in years needs a date known to the year.',
          intercalationDays: 'Enter the days either way as a whole number, {min} or more.',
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
        onDay: 'on',
        inPeriod: 'in',
        between: 'sometime between {from} and {to}',
        means: 'Means: {window}.',
        hijriTolerance: 'Hijri dates allow {days} days either way for the sighting of the moon.',
        toleranceSentence: { one: 'give or take 1 year', other: 'give or take {count} years' },
        intercalationSentence: 'intercalation uncertain',
        intercalationMeans:
          'The date is widened by {days} days either way, because early Hijri dates may be shifted by intercalation.',
        pendingMeans:
          'Means: the date is saved as written but not interpreted yet. It blocks nothing.',
        intercalationPendingMeans:
          'Means: this early Hijri date is saved as written. Give a number of days to widen it by to let rules use it.',
        approximateMeans:
          'Means: this fixes no dates. It is shown as “around”, and no rule uses it until you give a tolerance.',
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
    event: {
      list: {
        heading: 'Events',
        empty: 'No events yet. Start with something that happened.',
        newEvent: 'New event',
        ready: 'Ready',
        draft: 'Draft',
        kinds: { momentary: 'A moment', duration: 'Lasted a while' },
      },
      editor: {
        breadcrumbRoot: 'Events',
        newTitle: 'New event',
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
          newNote: 'A new event starts as a draft. Mark it ready after it is saved.',
        },
        sections: {
          what: '1 · What happened',
          when: '2 · When',
          who: '3 · Who was there, and each one’s part',
        },
        what: {
          title: 'Title',
          titleAr: 'Title in Arabic',
          kind: 'Kind',
          kinds: { momentary: 'A moment', duration: 'Lasted a while' },
          showAs: 'Show it as',
          displayClasses: {
            event: 'An event on each thread',
            period: 'A period across all threads',
            phase: 'A phase of one thread',
            tenure: 'A tenure (an office held)',
            residence: 'A residence',
          },
          showAsMoment: 'A moment is always shown as an event.',
          place: 'Place',
          placeNone: 'No place',
          placeNote: 'Chosen from the places already in the workspace.',
          errors: {
            title: 'Enter a title.',
            titleAr: 'Write this title in Arabic script.',
          },
        },
        similar: {
          heading: 'Is this already here?',
          body: '“{title}” is a {state} event with a similar title. Adding people to one event keeps a shared event shared.',
          bodyShared:
            '“{title}” is a {state} event with a similar title and the same participants. Adding people to one event keeps a shared event shared.',
          open: 'Open that event',
          different: 'It’s a different event',
        },
        when: {
          empty: 'No timing rules yet. A missing date stays missing; nothing is guessed.',
          add: '+ Add a timing rule',
          addNote: 'date, order, gap, duration or age',
          addKinds: {
            date: 'A date',
            order: 'Order against another event',
            gap: 'A gap before or after another event',
            duration: 'How long it lasted',
            age: 'Someone’s age at this event',
            years: 'Years after another event',
          },
        },
        who: {
          empty: 'Nobody yet. Add the people, polities and groups who were there.',
          add: '+ Add a person, polity or group',
          note: 'Each role implies they were alive during the event. Switch that off per person if needed.',
          entity: 'Person, polity or group',
          entityChoose: 'Choose…',
          role: 'Role',
          roleLabel: 'Own wording for the role',
          roleLabelNote: 'Optional. Readers see this instead of the role’s name.',
          headline: 'Headline',
          headlineNote: 'Optional: one line, up to 200 characters.',
          implied: 'Apply the role’s timing rule',
          impliedRules: {
            exists_during: 'Implies they were alive at some point during the event.',
            ends_in_event: 'Implies their life ended during the event.',
            begins_in_event: 'Implies their life began during the event.',
            after_end: 'Implies their life ended before the event began.',
            none: 'This role implies no timing.',
          },
          remove: 'Remove',
          removeLabel: 'Remove {name}',
          errors: {
            entity: 'Choose who this is.',
            role: 'Choose a role.',
            headline: 'A headline is at most 200 characters.',
            duplicate: 'This one already has this role in the event.',
          },
        },
        summaries: { created: 'Created event “{title}”', edited: 'Edited event “{title}”' },
        error: 'The event was not saved. {message}',
      },
      rules: {
        unknownEvent: 'another event',
        lifespanTitle: 'Life of {name}',
        endpoints: { start: 'start', end: 'end' },
        points: { event: 'the {endpoint} of {title}', lifespan: 'the {name} of {person}' },
        incomplete: 'Not finished yet',
        kept: 'Another rule on this event',
        keptMeans: 'It is edited with the events it connects. You can remove it here.',
        date: {
          verbs: { start: 'It began', end: 'It ended', occurrence: 'It happened' },
          target: 'The date is for',
          targets: { start: 'When it began', end: 'When it ended' },
        },
        relationHelp: {
          after: 'Compares when the other event ended with when this one began.',
          before: 'Compares when this one ended with when the other began.',
        },
        relations: {
          after: {
            label: 'It came after',
            sentence: 'It came after {other}',
            means: 'Means: it began after {other} had ended.',
          },
          before: {
            label: 'It came before',
            sentence: 'It came before {other}',
            means: 'Means: it ended before {other} began.',
          },
          starts_before: {
            label: 'It began before the start of',
            sentence: 'It began before {other} began',
            means: 'Means: its start is earlier than the start of {other}. Either may end first.',
          },
          starts_after: {
            label: 'It began after the start of',
            sentence: 'It began after {other} began',
            means: 'Means: its start is later than the start of {other}. Either may end first.',
          },
          at_or_before: { label: 'Is at or before (choose the endpoints)' },
          same_time: {
            label: 'It began at the same moment as',
            sentence: 'It began at the same time as {other}',
            means: 'Means: it began at exactly the moment {other} began.',
          },
          meets: {
            label: 'It leads straight into',
            sentence: 'It ended just as {other} began',
            means: 'Means: it ended at exactly the moment {other} began, with no gap.',
          },
          met_by: {
            label: 'It follows straight on from',
            sentence: 'It began right after {other}',
            means: 'Means: it began at exactly the moment {other} ended, with no gap.',
          },
          inside: {
            label: 'It happened inside',
            sentence: 'It happened inside {other}',
            means:
              'Means: it began no earlier than {other} began, and ended no later than {other} ended.',
          },
          contains: {
            label: 'It contains',
            sentence: 'It contains {other}',
            means: 'Means: {other} began no earlier than it did, and ended no later than it did.',
          },
        },
        atOrBefore: {
          sentence: 'Its {mine} came at or before {point}',
          means: 'Means: its {mine} is not later than {point}.',
        },
        gap: {
          after: {
            sentence: 'It began {span} after {other} ended',
            means: 'Means: the time from the end of {other} to the start of this event is {span}.',
          },
          before: {
            sentence: 'It ended {span} before {other} began',
            means: 'Means: the time from the end of this event to the start of {other} is {span}.',
          },
        },
        duration: {
          sentence: 'It lasted {span}',
          means: 'Means: it ended {span} after it began.',
        },
        span: {
          exactly: 'exactly {min} {unit}',
          between: 'between {min} and {max} {unit}',
          atLeast: 'at least {min} {unit}',
          atMost: 'at most {max} {unit}',
        },
        units: {
          seconds: { one: 'second', other: 'seconds' },
          minutes: { one: 'minute', other: 'minutes' },
          hours: { one: 'hour', other: 'hours' },
          days: { one: 'day', other: 'days' },
        },
        age: {
          sentence: '{person} was aged {years} when it began, counting {kind} years',
          means: 'Means: {years} full {kind} years pass from {point} to the start of this event.',
        },
        years: {
          verbs: { start: 'It began', end: 'It ended' },
          age: {
            sentence: '{verb} {years} full {kind} years after {point}',
            means:
              'Means: {years} full {kind} years have passed since {point}, but not yet {next}.',
          },
          era: {
            sentence: '{verb} in {kind} year {years} after {point}',
            means:
              'Means: {previous} full {kind} years have passed since {point}, but not yet {years}.',
          },
        },
        fields: {
          relation: 'How it relates',
          otherEvent: 'Other event',
          chooseEvent: 'Choose an event…',
          mine: 'This event’s',
          theirs: 'The other event’s',
          endpoints: { start: 'Start', end: 'End' },
          direction: 'Which way',
          directions: {
            after: 'It began after the other event ended',
            before: 'It ended before the other event began',
          },
          min: 'At least',
          max: 'At most',
          unit: 'In',
          units: { seconds: 'seconds', minutes: 'minutes', hours: 'hours', days: 'days' },
          elapsedNote:
            'Give at least one. Months and years are not units here; use “years after” for them.',
          person: 'Whose age',
          choosePerson: 'Choose a person…',
          years: 'Years',
          calendar: 'Years are counted in',
          chooseCalendar: 'Choose a calendar…',
          calendars: {
            hijri: 'Lunar years (Hijri)',
            julian: 'Solar years (Julian)',
            gregorian: 'Solar years (Gregorian)',
          },
          form: 'How the years count',
          chooseForm: 'Choose how they count…',
          forms: { age: 'N full years after', era: 'In the Nth year after' },
          formNote: 'Sources say “three years after” both ways, so the choice is yours.',
        },
        errors: {
          chooseEvent: 'Choose the other event.',
          itself: 'A rule needs another event, not this one.',
          amount: 'Enter amounts as numbers, 0 or more.',
          noAmount: 'Give at least one of the least and the most.',
          minOverMax: 'The least is more than the most.',
          choosePerson: 'Choose whose age this is.',
          chooseCalendar: 'Choose the calendar the years are counted in.',
          chooseForm: 'Choose how the years count: N full years after, or in the Nth year after.',
          years: 'Enter the years as a whole number from {min} to {max}.',
        },
      },
    },
  },
  reading: {
    // The bar above a life being read (W2, M2).
    bar: {
      position: '{position} of {total}',
      pageControls: 'Turn the page',
      previous: 'Previous event',
      next: 'Next event',
      settings: 'Aa',
      settingsLabel: 'Reading settings',
    },
    contents: {
      label: 'Contents of this life',
      open: 'Contents · {position} / {total}',
      close: 'Close contents',
      order: 'Order',
      time: 'Time order',
      telling: 'Author’s telling',
      progress: '{read} of {total} read · progress kept on this device',
      undated: 'Undated · order only',
      otherEvents: 'Not placed in a chapter',
      current: 'Reading now',
      read: 'Read',
      unread: 'Not read yet',
    },
    empty: 'This life has no events to read in this release yet.',
    // The title of a page: the name of what is read, then where it is read.
    pageTitle: 'The life of {name}',
    eyebrow: '{chapter} · event {position} of {total}',
    eyebrowNoChapter: 'Event {position} of {total}',
    undated: 'No date known · placed by its order',
    // Age at the event. "He was 52 to 54" needs a pronoun the release does not have, so the
    // words are neutral.
    age: {
      exact: 'Age {years}',
      range: 'Age {min} to {max}',
      atLeast: 'Age {min} or more',
    },
    howLink: 'How do we know when?',
    part: {
      heading: 'Their part · {role}',
      label: 'Their part in this event',
    },
    // The switcher that picks whose part leads the event; the date never changes.
    readAs: {
      label: 'Read this event as',
      lead: 'Read as',
      someoneElse: 'Someone else…',
      everyone: 'Everyone',
      link: 'Read as {name}',
    },
    // Events with a time of their own, placed inside this one by a rule of the author.
    within: {
      heading: 'Within this event',
      placed: 'its own event, placed inside {event}',
      open: 'Open ›',
      others: 'and {count} more',
    },
    event: { heading: 'The event' },
    how: {
      heading: 'How we know',
      dateUndated: 'No date known',
      source: 'The sources date this event directly.',
      inferred:
        'No source gives this date. It is worked out from the dates of other events and the order between them.',
      undated: 'No source dates this event. It is placed only by its order in the story.',
      rules: { one: 'Based on 1 dating rule.', other: 'Based on {count} dating rules.' },
      // What taking part in the event says about a life, by the timing property of the role.
      presence: {
        exists_during: {
          claim: '{name} was alive and present',
          basis: 'Took part as {role}, and taking part means being alive during the event.',
        },
        ends_in_event: {
          claim: 'The life of {name} ended in this event',
          basis: 'Took part as {role}, and that part means the life ended during the event.',
        },
        begins_in_event: {
          claim: 'The life of {name} began in this event',
          basis: 'Took part as {role}, and that part means the life began during the event.',
        },
        after_end: {
          claim: 'The life of {name} was already over',
          basis: 'Took part as {role}, and that part comes after the life has ended.',
        },
      },
      ageBasis:
        'Worked out from the possible dates of the birth and of this event, so it is a range.',
      method: 'How dates work',
    },
    order: {
      heading: 'Before or after?',
      compare: 'Compare {event} with',
      // Words for how another event stands to the one being read.
      after: {
        head: 'After {event}.',
        detail: '{other} begins after {event} begins, by the author’s rules.',
      },
      before: {
        head: 'Before {event}.',
        detail: '{other} begins before {event} begins, by the author’s rules.',
      },
      sameTime: {
        head: 'Same time as {event}.',
        detail: '{other} and {event} begin together, by the author’s rules.',
      },
      unknown: {
        head: '{other}: order not known.',
        detail: 'Their possible dates overlap and no rule decides it, so we don’t guess.',
      },
    },
    sources: {
      heading: 'Sources',
      part: 'Sources for their part',
      event: 'Sources for the event',
      kinds: { book: 'Book', article: 'Article', video: 'Video', web: 'Web', other: 'Other' },
    },
    // The rest of the cast, a page at a time (W8, M10, W2b, M2b).
    others: {
      label: 'Others in this event',
      withPart: 'Others at {event}',
      everyone: 'Everyone at {event}',
      people: { one: '1 person', other: '{count} people' },
      groups: { one: '1 group', other: '{count} groups' },
      and: '{people} and {groups}',
      order: 'in the author’s order',
      weaveIn: '+ Weave in',
      weaveInLabel: 'Weave in {name}',
      readAs: 'Read as {name}',
      rolesLabel: 'Filter by role',
      all: 'All {count}',
      role: '{role} {count}',
      showing: 'Showing {shown} of {total} · only headlines load here, so long lists stay fast',
      showMore: 'Show {count} more',
      loading: 'Loading…',
      failed: 'The list could not be loaded.',
      retry: 'Try again',
      none: 'No one matches.',
      link: 'Others at {event} · {composition}',
    },
    turn: {
      previous: 'Previous',
      next: 'Next',
      tip: 'Tip: the ← and → keys turn the page.',
    },
  },
  // How the start and end of a lifespan are worded for each kind of entity (plan 11.1).
  lifespanVerbs: {
    birth: 'Born',
    death: 'Died',
    founding: 'Founded',
    end: 'Ended',
    emergence: 'Emerged',
  },
  lives: {
    heading: 'All lives',
    intro: 'Every person, empire and tribe in this release. Open one to see who they were.',
    listHeading: 'Every life in this release',
    empty: 'No lives are published yet.',
  },
  person: {
    // A person's page (W7, M9). The release has no pronouns for a life, so the words are neutral.
    kinds: { person: 'Person', polity: 'Polity', group: 'Group' },
    breadcrumb: 'Lives',
    breadcrumbLabel: 'You are here',
    read: { one: 'Read this life · 1 event', other: 'Read this life · {count} events' },
    weave: {
      beside: 'Weave beside someone',
      short: '+ Weave',
    },
    actionsLabel: 'Read or weave this life',
    names: {
      label: 'Names',
      parts: {
        ism: 'Given name',
        nasab: 'Lineage',
        kunya: 'Kunya',
        laqab: 'Title',
        nisba: 'Affiliation',
      },
      alsoKnownAs: 'Also known as',
    },
    chapters: {
      heading: 'Chapters',
      events: { one: '1 event', other: '{count} events' },
      noEvents: 'No events placed in it',
      office: 'Office',
    },
    shared: {
      heading: 'Shared the most with',
      hint: 'Weave either life in to see every moment they shared',
      count: { one: '1 shared event', other: '{count} shared events' },
      weaveLabel: 'Weave {name} beside this life',
    },
    glance: {
      heading: 'Life at a glance',
      continues: 'Continues',
      continuesNote: 'It has not ended.',
      unknown: 'Date unknown',
      rangeNote: 'A dashed marker means the sources give a range, not a day.',
      rangeLabel: 'Sources give a range, not a day',
      lived: {
        // "Lived about 61 to 63 lunar years": the engine's bound on the lifespan, in whole years.
        kinds: { lunar: 'lunar', solar: 'solar' },
        exact: { one: 'Lived about 1 {kind} year', other: 'Lived about {count} {kind} years' },
        range: 'Lived about {min} to {max} {kind} years',
        atLeast: {
          one: 'Lived at least 1 {kind} year',
          other: 'Lived at least {count} {kind} years',
        },
      },
    },
    undated: {
      heading: { one: '1 event without a date', other: '{count} events without a date' },
      body: 'We know some of their order, not their years.',
      more: 'and {count} more',
      link: 'See how they fit',
    },
    paths: {
      heading: 'Reading paths with this life',
      steps: { one: '1 event', other: '{count} events' },
    },
    sources: { heading: 'Sources for this life' },
  },
  undated: {
    // The page of a life's undated events (W9, M11): a branching order, never dates.
    eyebrow: 'Without a date',
    heading: 'Events we can order, but not date',
    intro:
      'The sources tell us what came before what, but not the year. Here, spacing shows order only, never time.',
    close: 'Close',
    closeLabel: 'Close and go back to the page of this life',
    dateUnknown: 'Date unknown',
    after: 'After {titles}',
    orderUnknown: 'Order between these is not known',
    groupLabel: 'Events with a known order, from first to last',
    separate: 'These groups are separate: how they line up with each other is not known.',
    alone: {
      heading: 'Not yet tied to anything dated',
      note: "Its place in this life isn't known yet, so it sits apart rather than being guessed.",
    },
    weaveNote:
      'In the weave these sit in an “undated” chip at the end of the thread. They never get a dot on the time axis until the author adds a rule that dates them.',
    empty: 'This life has no events without a date.',
  },
  // Everyone in one event (W2b, M2b).
  people: {
    title: 'Everyone in this event',
    summary: '{composition}, with the part each played',
    close: 'Close',
    search: 'Find a person or role',
    roles: 'Filter by part played',
    selected: '{count} selected',
    inView: '{name} is already in your view',
    weave: { one: 'Weave 1 life in', other: 'Weave {count} lives in' },
    weaveNone: 'Weave lives in',
    select: 'Weave in {name}',
    limit: 'The weave takes {count} lives at most.',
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
