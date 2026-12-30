# Career Planner booking v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the five planner booking changes from the spec, behind flags that default off.

**Architecture:**
- The copy and the podcast pick live in two pure modules with tests.
- A new client component, `PlanReview`, replaces `NextStep` only when the server-read flag is on. `BookingFlow` gains two optional props, and other callers are unchanged.
- The confirmation (`CallPrep`) gains an optional slot, and the plan email gains an optional pick.

**Tech Stack:** Next.js 16 app router, React 19, TypeScript, `node --test` for pure tests, Tailwind.

## Global Constraints

- Flags:
  - `PLANNER_BOOKING_V2 === "true"` turns v2 on.
  - The pick needs both `PLANNER_BOOKING_V2` and `PLANNER_PODCAST_PICK` to equal `"true"`.
  - Both are read on the server only, with no `NEXT_PUBLIC_` variable.
- With the flags off, the gate, result page and email are byte-identical in behaviour to today.
- Copy:
  - no income or earnings words, no £ amounts in the new copy, no evening or weekend wording, no urgency;
  - price labels unchanged;
  - call slots are weekdays only (decided), and the page shows only real slots.
- `nextStep: "book"` is recorded on the first time tap, never on view.
- No schema change. No change to the setter app. Never run broad test scripts against production; only `node --test` on named pure files.

---

### Task 1: Pure modules (copy, flags and podcast pick)

**Files:**
- Create: `app/lib/planReview.ts`, `app/lib/plannerPodcastPick.ts`
- Test: `tests/planReview.test.mts`

**Interfaces:**
- `bookingV2Enabled(env?) => boolean`
- `podcastPickEnabled(env?) => boolean`
- `gateWhatNext(v2: boolean) => string`, plus `LEGACY_GATE_WHAT_NEXT`
- `planReviewCopy(answers, band) => { heading, intro, items: string[], primary: "book"|"whatsapp", primaryLabel, links: {kind, text}[] }`
- `waStartLabel(plan) => string|null`
- `podcastPick(answers) => { episode: {id, slug, ep, title, guest}, rule: "worry"|"job"|"goal", reason, url }`, plus `PICK_EPISODES`

Steps:
- [ ] Write the tests. Done (the test file is part of this task).
- [ ] Run `node --test tests/planReview.test.mts`. Expect a FAIL: the module isn't found.
- [ ] Write both modules with the exact strings in the spec.
- [ ] Run it again. The pure tests pass; the wiring tests fail until Tasks 2–4.

### Task 2: `BookingFlow` quick picks, and the `CallPrep` slot

**Files:**
- Modify: `app/book/BookingFlow.tsx`, `app/book/CallPrep.tsx`

**What changes:**
- `BookingFlow` gets optional props:
  - `quick?: number`: the first view shows the next N slots plus a "More times" button that reveals the day tabs;
  - `onPick?: () => void`: called when a slot is tapped;
  - `onSlots?: (n: number) => void`;
  - `afterBooked?: ReactNode`: passed to `CallPrep` as children.
- `CallPrep` renders `children` after the first section.
- With none of these props set, behaviour is unchanged.

Steps:
- [ ] Make the change.
- [ ] Run `node --test tests/planReview.test.mts tests/plannerNextStepWiring.test.mts tests/callPrep.test.mts`.

### Task 3: The `PlanReview` component

**Files:**
- Create: `app/career-planner/PlanReview.tsx`

**What it does:**
- Uses `planReviewCopy`.
- Prime and strong: `BookingFlow` with `quick={3}` is mounted at once. The WhatsApp and enrol text links reuse the same recording as `NextStep`: a keepalive POST to `/api/career-planner/next-step`, the Meta Contact event on WhatsApp, and GA `career_planner_next_step`.
- Nurture: a WhatsApp primary button, and a text link that reveals `BookingFlow` with `quick={3}`.
- The "Meet Callum first (75 sec)" toggle shows `ClickToPlay`.
- A "See the fees and payment options" link points to `#cp-fees`.
- An IntersectionObserver fires `review_seen` once.
- `slots_shown` and `slots_none` fire once from `onSlots`.
- `onPick` fires `time_pick` and records `{ nextStep: "book" }` once.
- `onBooked` records `booked` and fires Meta Schedule, as `NextStep` does.
- `afterBooked` shows the pick when `pick` is set.

### Task 4: Wiring (page, planner, email)

**Files:**
- Modify: `app/career-planner/page.tsx`, `app/career-planner/CareerPlanner.tsx`, `app/lib/careerPlannerEmail.ts`, `app/api/career-planner/route.ts`
- Test: `tests/careerPlannerEmail.test.mts`

**Planner page and component:**
- `page.tsx` passes `bookingV2={bookingV2Enabled()}` and `podcastPick={podcastPickEnabled()}`.
- `CareerPlanner`:
  - the gate line uses `gateWhatNext(bookingV2)`;
  - the results use `bookingV2 ? <PlanReview …/> : <NextStep …/>`;
  - add `id="cp-fees"` around the pricing block;
  - for nurture with the pick on, the YouTube block becomes a "Something to listen to" pick block.

**Email:**
- `buildCareerPlanEmail(first, plan, now, pick?)`: when `pick` is given, the P.P.S. becomes the pick.
- The route passes `podcastPickEnabled() ? podcastPick(a) : undefined`.
- Add an email test: no pick gives today's P.P.S.; with a pick, the reason and URL are in both the text and the HTML.

### Task 4b: Consent tick fix (spec §5b)

**Files:**
- Modify: `app/lib/planReview.ts`, `app/lib/security/validate.ts`, `app/lib/directLeads.ts`, `app/api/career-planner/route.ts`, `app/career-planner/CareerPlanner.tsx`, tests
- PT app, separate PR: `lib/setter/planner.ts` (`plannerEmailAllowed`), `lib/setter/planner-intake.ts`, plus a new test

**Steps:**
- Pure helpers: `contactConsentFrom`, `consentRecord`, `intakeConsent`, `mailerliteAllowed`, and the two consent texts.
- The v2 schema doesn't require a tick.
- The route:
  - hands the lead to the setter only with a WhatsApp yes;
  - adds to MailerLite only with an email yes;
  - sets `plan_consent_at` to the WhatsApp yes only.
- The gate shows two unticked, optional boxes.
- PT app: the email identity is "unknown" without an email yes, and the MailerLite marker is skipped.
- The browser walk checks that the boxes are unticked by default, that the plan shows with no tick, and what the POST body sends.

### Task 5: Verify, review, ship (as a PR, not merged)

- [ ] Run the named pure tests: `node --test tests/planReview.test.mts tests/careerPlannerEmail.test.mts tests/plannerNextStep.test.mts tests/plannerNextStepWiring.test.mts tests/callPrep.test.mts tests/careerPlannerV2.test.mts`.
- [ ] Run `npx tsc --noEmit`, `npx eslint <changed files>` and `npx next build`.
- [ ] Browser check: run a production build (`next build --webpack`, with dummy build-only env) and `next start` on localhost, with **no env file**, so no route has production credentials. (`next dev --webpack` can't run here, because the CSP blocks eval.) In the Playwright context:
  - route-abort every non-GET request to any host except localhost;
  - fulfil POST `/api/career-planner` with a canned plan and no token;
  - fulfil POST `/api/booking` with a fake success;
  - fulfil GET `/api/booking/slots` with a saved copy of the live public slot list (the real endpoint can write a calendar-health row);
  - fulfil POST `/api/career-planner/next-step` and record each body, with a fake token, so the walk checks that viewing records nothing, the first tap records `book` once, and a booking records `booked`;
  - abort any other localhost non-GET as unexpected;
  - count the intercepts and assert they are non-zero.
- [ ] Walk prime, strong and nurture with both flags on, plus flags off, v2 only, and the pick alone. Take screenshots.
- [ ] Run gpt-check on the diff. Commit, push `feat/planner-booking-v2:feat/planner-booking-v2`, check with ls-remote, and open the PR. Don't merge.
