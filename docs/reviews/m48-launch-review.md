# M48 launch review: accessibility, right-to-left, and honorifics

[← M48](../milestones/m48-launch-readiness.md) · Plan §10.9, §10.10, §11.3 · [ADR 0001](../adr/0001-stack.md)

This is the review M48a left for the launch (M48b). It covers the **public pages and the components they use** (`src/app/(public)`, `src/client/components`, the renderer in `src/shared/editor`, and the strings), and it was done by reading the code: there is no browser test before M49, so everything that needs a browser, a screen reader, or a measurement is a follow-up for M49. The author's workspace (`src/app/author`, `src/client/author`) was not reviewed.

## What was checked

| Area | What was looked at | Result |
|---|---|---|
| Real controls | Every `onClick`, `onKeyDown`, `tabIndex` and `role` in the public components and pages. | Every action is a `<button type="button">` or a link. The eslint `jsx-a11y` rules are on, and the only two disables are explained in place (the scrolling weave region takes focus so the keyboard can scroll it, WCAG 2.1.1; the pane and the sheet close on Esc from inside). The display settings are a native `<dialog>` with a radio group that takes the arrow keys. A weave mark is a link with its place among all (`aria-posinset`). |
| Keyboard order and focus | Header, bottom tabs, footer, display settings, the weave pane and its sheet, reading controls, search. | Nothing works by gesture alone. The one missing piece was a way past the header, **fixed**. Focus return and trap behaviour needs a browser: [FU-167](../follow-ups.md). |
| Images | The renderer's `image` and `video` nodes, attachments, the hero image. | An image is a `<figure>` with a caption, and publishing refuses one without a caption (`image_incomplete`), so `alt` is never empty. The hero image of the "event image" look is a decorative background. See FU-176 and FU-177 for what is weak. |
| Color is never the only signal | The weave legend (`weave-legend.tsx`), marks, lane heads, badges, order notes. | Each kind of mark has a shape or hatch and a legend line in words, "approximate" and "?" are text badges, and a lane is named beside its dot everywhere. Nothing found. Contrast of the tokens is already a unit test (`src/app/tokens.test.ts`). |
| Headings | Every `<h1>` to `<h6>` of the public components and pages. | One `<h1>` on every page (the search page's is visually hidden), and the static pages are one `<h1>` and `<h2>` sections (tested). On the reading pages the contents rail, with its `<h2>` and `<h3>`s, comes before the article's `<h1>` in the page: [FU-169](../follow-ups.md). |
| Page title and language | `<html lang>`, `generateMetadata` and `titled`. | `<html lang="en">` is set in `src/app/layout.tsx`, and Arabic runs carry `lang="ar"`. A life's page and `/lives` had no title, so their tabs read "Time Weave": **fixed**. The weave, compare and undated pages still have none: FU-171. |
| Arabic and right-to-left names | Every place a name, title, source or search text is shown: `EntityName`, `ArabicText`, the renderer, search results, source lists, link lists, page titles, aria-labels, share lines. | Names go through `EntityName`/`ArabicText` (a `<bdi lang="ar" dir="rtl">`) everywhere a life is shown, and rich text isolates Arabic itself. The gaps below were **fixed**: plain strings with Arabic in them (source titles, a search match, weave and path titles, event titles), page titles, and aria-labels. A transliteration is assumed to be Latin and is not checked: FU-174. |
| Honorifics | Every component that shows a life's name; `namesOf` in `src/server/public/views.ts`; the renderer's mention; the strings. | A life's name carries its honorific wherever it is shown as a name (`PersonName`, `Name`, `LifeCard`, `PersonHero`, `ReadingChrome`, the continue card, the chooser, the mention). All of them take the forms from `honorifics` in the conventions and the reader's choice from CSS on `data-honorific`; nothing joins an honorific to a stored name, and the name validator refuses one. One copy of the Prophet's forms in the strings differed from the conventions: **fixed**, with a test. Gaps: FU-172, FU-173. |

## What was fixed

| Finding | Fix | Files |
|---|---|---|
| No way past the header to the page (WCAG 2.4.1). | A skip link, first in the page, to `<main id="main">`, visible on focus. | `src/app/(public)/layout.tsx`, `layout.module.css`, `layout.test.tsx`, `strings.nav.skip` |
| Pages with no title. | `/lives` and a life's page are titled (a life by its name). | `src/app/(public)/lives/page.tsx`, `src/app/(public)/r/[release]/lives/[id]/page.tsx` and their tests |
| A page title is plain text, so an Arabic name in it could reorder the words around it (plan §10.9). | `titled` isolates each part with Unicode isolates (new `isolate`). | `src/client/components/page-title.ts`, `src/shared/helpers/isolate.ts` and tests |
| A citation's `aria-label` held a source title and a locator, which can be Arabic. | The title and locator are isolated. | `src/shared/editor/render.ts` |
| The search result's meta line ("Matched “…”", a match that is often an Arabic-script alias) and the step links' `aria-label` held Arabic unisolated. | The line goes through the isolating component; the label isolates the result's name. | `src/client/components/search-results.tsx` |
| Source titles and notes (often Arabic books), weave and path titles, an event's title and summary, and the pane's title were plain text. | One `IsolatedText` component (moved out of the search results) isolates the Arabic phrases in them and sets them in Arabic type. | `src/client/components/isolated-text.tsx`, `source-list.tsx`, `link-list.tsx`, `reading-article.tsx`, `weave/weave-pane.tsx` |
| The weave scrolled smoothly even for a reader who asked for less motion. | `scrollToLine` scrolls at once when `prefers-reduced-motion: reduce`. | `src/client/components/weave/weave-view.tsx` (not unit-testable without a browser: FU-168) |
| The display settings previewed "peace be upon him" for the Prophet, but the conventions render "peace and blessings be upon him". | The strings match the conventions, and a test holds them equal. | `src/shared/strings/en.ts`, `src/client/components/components.test.tsx` |

FU-48 (a citation linked to a page nothing builds) is closed in the same PR: a citation links to `#source-{id}` and each listed source has that id, once per page.

## What remains

Every item below is in [`docs/follow-ups.md`](../follow-ups.md):

- Needs a browser, so → M49: FU-167 (keyboard and focus), FU-168 (screen reader, right-to-left in tabs and labels, large text, dark appearance, reduced motion).
- Left for a later change: FU-169 (heading order on the reading pages), FU-170 (the header does not mark the current page), FU-171 (titles for the weave, compare and undated pages), FU-172 (a life in search has no honorific or Arabic form), FU-173 (sentences name a life without its honorific), FU-174 (a transliteration is not checked for script), FU-175 (a citation can name a source the page does not list), FU-176 and FU-177 (an image's `alt` repeats its caption, a video's button has no name), FU-178 (no custom 404 or error page), FU-179 (the author approves the wording of the new pages).

## Not checked

The author's workspace; a screen reader, a browser, or a measured contrast of any hover or pigment state; printing; the sharing preview that other apps draw from a link (the pages set no Open Graph data).
