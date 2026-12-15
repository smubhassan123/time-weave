---
name: screenshot-and-compare
description: Screenshot Siyar's screens (production, or a local build with no database) on web and phone, in light and dark, and compare them with the designs in docs/design. Use for a design review, to check how a built milestone looks, or to show the person a screen. Use this rather than the generic run skill for Siyar screenshots.
---

# Screenshot and compare the live site

Pictures are evidence for the person and for later threads. Take the screens and sizes that answer the question, not every page. These are guidelines; adapt them to what you're checking.

## 1. Decide what to capture

- List the screens, states and data that matter (for example: weave v2 with Muhammad ﷺ and Abū Bakr, the event pane open). Prefer production data when the question is "how does it look to readers".
- Sizes: web 1280×800 (or 1024×768) and phone 375×812; add a width around 720–900 only when the question is about where layouts switch.
- Light first. Add dark when the change touches colour, borders or images. The site follows the device by default, so use the browser's dark colour scheme or pick Dark in Display settings.

## 2. Pick a way in

**Production** (`https://time-weave-pearl.vercel.app`, release `/r/1/…`). The container's proxy blocks `*.vercel.app`, so use a browser tool, not `curl` or Playwright:

- **Built-in browser pane** (`mcp__remote-devices__Claude_Browser__*`, when the person's computer is linked): does both web and 375×812 phone.
- **Cloud browser** (`mcp__remote-browser__*`): always available, but 500px is its narrowest width. `browser_take_screenshot` with `save: true` keeps a file to attach.
- For a real phone check with no linked computer, ask once to connect it. If that doesn't happen, check at 500px in the cloud browser (or use a local build) and say the phone check was not at 375.

**A local build with no database** (for a branch that isn't deployed, or one component). Docker Hub rate limits often stop the local Supabase stack here, so don't depend on it:

- Start Next with no database: `SKIP_LOCAL_DB=1 SUPABASE_URL=http://127.0.0.1:9 SUPABASE_ANON_KEY=x SUPABASE_SERVICE_ROLE_KEY=x npx next dev`.
- Feed it data through a throwaway page such as `src/app/zz-check/page.tsx` that renders the component with sample props. For realistic whole pages, dump a scenario from `createScenario()` (`src/server/public/testing/memory-public.ts`) to JSON with a throwaway vitest test (it imports vitest, so `next dev` can't load it) and render from the JSON.
- Screenshot with the preinstalled Playwright (`colorScheme: 'dark'` for dark, `deviceScaleFactor: 2` for pictures the person sees).
- Delete the throwaway files and `.next/` afterwards (stale dev types break `npm run typecheck`). Never commit them.

Previews share the production database, so never write test data through one.

## 3. Compare with the designs

- For one milestone, its acceptance criteria are the checklist. For a wider review, `docs/design/README.md` maps board codes (W web, M mobile) to `docs/design/canvas/*.dc.html`; reader v2, weave v2 and brand have folders with a README spec and pictures.
- Use the design folder's pictures and README first. `.dc.html` boards don't render alone (their `support.js` isn't in the repo), so read their HTML for layout, copy and tokens; render them (stub `support.js` via Playwright route interception) only if you really need a picture. Names and dates in boards are sample data.
- Look for what a reader would notice: layout and spacing (tokens in `src/app/globals.css`), copy, missing states (empty, loading, error), clipped text on phones, contrast in dark, overlaps. Keep content issues (data the person fixes in the editor) apart from code issues.
- Rank findings high (broken, misleading, unreadable), medium (off the design in a way readers see), low (polish). For each: what you saw, the likely place in the code, and the picture.

## 4. Deliver

- Save pictures under `/mnt/project-files/<topic>/img/` with names like `live-weave-1280.png` and `design-W3-Canvas.png`, and attach the ones that matter.
- A single check is a short reply with two or three pictures; resolve the thread unless something is left to do. A full review gets one page with side-by-side pictures and ranked findings (an Artifact, or `index.html` in that folder as in `design-review/`).
- Build nothing from the findings unless the person asks; the usual next step is `plan-milestones-from-feedback`.
- Save any new gotcha about reaching the site or taking pictures to project memory.
