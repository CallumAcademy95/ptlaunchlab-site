# Career Planner booking v2: design

Date: 30 Dec 2026. Repo: ptlaunchlab-site. Source: the planner booking review of 30 Dec 2026 (sceptical review with ChatGPT), top five recommendations. Callum approved the direction ("yes turn the top five into a spec").

## Goal

Get more planner completers to book a call with Callum themselves, straight from the result page. The target is 5% booking within 60 minutes of finishing; today it is about 1.7% (4 of 230 in 90 days). Only 4 of 230 even opened the calendar, and 91% chose nothing on the result page.

## Decisions already made

- **Call slots: decided, weekdays only for now.** No evening or Saturday slots, and no changes to availability settings. The page only shows the real free times the booking system returns, and no copy implies evening or weekend calls.
- **Ring-me ask (setter app): stays off.** It's a separate system and isn't touched here.
- **The call stays 30 minutes.** A shorter call is a later test.

## Scope

All five changes ship behind **`PLANNER_BOOKING_V2`**, a server env var that must equal `"true"`. Unset means the result page and gate behave exactly as they do today, so it can be rolled back instantly. The podcast pick has its own flag, **`PLANNER_PODCAST_PICK`**, and only shows when both flags are on. Both default off. They're read in the server page (`app/career-planner/page.tsx`) and passed to the client as props, so there's no `NEXT_PUBLIC_` variable and no rebuild is needed to flip them. The plan email uses the same both-flags check (`podcastPickEnabled`), so rolling back v2 also stops personalised emails; tests cover all four flag combinations.

### 1. The call becomes a "PT Plan Review with Callum"

A new result-page block replaces the "Two quick ones" card and the three equal cards. Its copy is built by pure functions in a new `app/lib/planReview.ts`, with tests.

**Prime**
- Heading: "Your next step: a 30-minute plan review with Callum"
- Intro: "You said you'd like to start {timeframe phrase}. On a short phone call, Callum goes through this plan with you, so you finish with a start date and a study routine that fits around {job phrase}."
- "On the call:" list:
  - "Your start date and a weekly routine for {hours phrase} hours of study"
  - {worry line}
  - "The course, the fees and what happens next. No obligation to enrol." When the worry line already covers the fees, this becomes "The course and what happens next. No obligation to enrol."

**Strong**
- Heading: "See how this fits around your life"
- Intro: "You're thinking about starting {timeframe phrase}. A 30-minute plan review with Callum is the easiest way to work out what you'd need to put in place first."
- List:
  - "How studying fits around {job phrase}"
  - {worry line}
  - "A realistic route towards {goal phrase}"

**Prime and strong, shared**
- Directly under the list: the inline times (change 2) and the line "Callum rings you · 30 minutes · UK time".
- WhatsApp and enrol become small text links underneath:
  - Prime: "Rather message? Ask us on WhatsApp · Already decided? Enrol online"
  - Strong: "Prefer to message? Ask us on WhatsApp · Ready now? Enrol online"
- Callum's 75-second video stays available, behind a small "Meet Callum first (75 sec)" toggle, so it no longer gates the calendar.

**Nurture** keeps today's priority, with WhatsApp first:
- Heading: "No rush. Ask us anything."
- Primary button: "Ask a question on WhatsApp"
- Text link: "Or book a 30-minute plan review with Callum when you're ready". It opens the same booking block. Enrol online stays as a small link.

**Phrase maps** (fixed strings, no free text):

| Phrase | Values |
|---|---|
| timeframe | the existing `TIMEFRAME_PHRASE` |
| job | desk → your office job · trades → your trade · retail → your retail work · hospitality → your hospitality shifts · warehouse → your shifts · forces → your service commitments · health → your shifts · other → your work |
| hours | lt3 → under 3 · 3_5 → 3–5 · 5_10 → 5–10 · 10_plus → 10 or more |
| worry | cost → The fees and payment options · time → Fitting study around your working week · confidence → Whether you'd be good at it, and the support you get · clients → How you'd find your first clients · where_to_start → The right starting point for you · other → Anything else on your mind |
| goal (strong) | full_time → full-time work as a PT · part_time → part-time PT work alongside your job · side_income → some PT work on the side · alongside → working in fitness alongside something else · not_sure → working out whether PT is right for you |

### 2. Real times on the page without a click

The site runs its own booking system. `GET /api/booking/slots?type=consultation` returns live free slots from Callum's settings and Google busy times, with no new key needed. So the inline times are real, and no fallback is needed.

- `BookingFlow` gets an optional `quick` prop. When it's set, the first view shows "Next free times" as the next 3 slots (day plus time) and a "More times" button that opens today's day tabs. When `quick` is unset, behaviour is unchanged for `/book/*` and every other caller.
- Tapping a time opens the existing confirm step, already prefilled with name, email, mobile and "why".
- Prime and strong get the block mounted at once, so slots load with the result.
- When there are no slots, or the API fails, the existing phone-callback form shows, as it does today.
- Recording: `nextStep: "book"` is saved to the lead the first time a time is tapped (a new `onPick` callback), not when the block is shown. That's because the setter defers its WhatsApp opener when the step is `book`, and merely seeing the block mustn't do that. A successful booking still records `booked: true` and fires Meta `Schedule`, exactly as now.

### 3. Call slots: weekdays only

Decided, as above. Nothing to build.

### 4. Remove "Two quick ones" and change the gate line

**The card goes.** Fees stay reachable through a "See the fees and payment options" link that jumps to the existing pricing block (`id="cp-fees"`).

**Data check.** The removed answers are `extra.nextStep.priceFit` and `extra.nextStep.startMonth`. The setter app's ring ask reads both, through `nextStepFacts`, and treats a missing value as unanswered. 93 of 124 prime and strong leads already skipped the price question. So with v2:
- `priceFit` is always null, and the ring ask's "price_no" exclusion never fires. The planner's own payment answer (`answers.payment`) still reaches the CRM, MailerLite and Leads Central unchanged.
- `startMonth` is always null, and the ring ask falls back to `answers.timeframe`. That's the same Q4 answer the removed question duplicated.

Nothing else reads these fields: no admin/CRM code and no scoring. No schema change is needed. Follow-up for the setter app, not this PR: consider excluding `answers.payment === "save_first"` from the ring ask instead of `priceFit === "no"`.

**WhatsApp prefill.** The message used the start-month answer. In v2 it uses the plan's start month (`plan.timeline.start`) when there is one: everyone except "just researching".

**Gate line.** It changes from "Then someone from our team will WhatsApp you…" to:
> What happens next: you'll see your plan straight away and we'll email you a copy. If you'd like to talk it through, you can pick a time with Callum on the next screen.

(After ChatGPT's review this said "If you don't book, we'll WhatsApp you". The consent fix in §5b removed that, because v2 only WhatsApps leads who tick the WhatsApp box.)

The consent text is unchanged.

### 5. Personal podcast pick

A pure `app/lib/plannerPodcastPick.ts` picks one episode from a fixed table. It returns the episode and the rule used (`worry`, `job` or `goal`), plus one fixed reason line.

Order: worry first (time, confidence, clients, where_to_start), then job (desk, health, forces), then goal. A cost or "other" worry falls through to job, then goal.

| Rule | Episode | Reason line |
|---|---|---|
| worry time | Ep 42 Josh | You said finding the time is your biggest worry. Josh built his coaching business alongside his architecture job. |
| worry confidence | Ep 42 Josh | You said you're not sure you'd be good enough. Josh talks about going from an unconfident teenager to a coach people trust. |
| worry clients | Ep 43 Luke | You asked about finding clients. Luke Whiston, founder of PT Mentor Hub, covers how new PTs get clients when the gym isn't feeding them leads. |
| worry where_to_start | Ep 12 Gemma | Not sure where to start? Gemma talks through how she left her corporate job to become a PT. |
| job desk | Ep 12 Gemma | You're in an office job now. Gemma left her corporate job to become a PT. |
| job health | Ep 28 Maria | You work in health or care. Maria went from ICU nurse to running a fitness business. |
| job forces | Ep 31 | You're from the forces. This episode is one Royal Marine's route into personal training. |
| goal full_time | Ep 8 Mac Livock | You want PT to be a full-time career. Here's what PureGym looks for when it hires PTs. |
| goal part_time / side_income / alongside | Ep 43 Luke | You want PT alongside other work. Luke covers what to do in your first three months as a new PT. |
| goal not_sure (fallback) | Ep 12 Gemma | Not sure yet? Gemma talks through how she decided to leave her corporate job for PT. |

- **Episode 7 is excluded** ("Is it still worth it?"): it has income talk and an old course-spaces plug. Its two slots in the review's table (where_to_start, not_sure) go to Gemma, the site's own "start here" episode.
- **Also excluded** from the table: 46 stone, the addiction stories, the money and pricing episodes, the "brutal hours" short, and our own business story.
- **Links** go to the YouTube watch page, with no timestamp, until Josh's timestamp is checked against the upload.
- **Clicks** use `PodcastListenLink` with placement `career_planner_pick` and the episode slug, so they land in the existing `podcast_listen_click` event.

Placement, when both flags are on:
- **Nurture:** in place of the "Follow us on YouTube" block on the result page.
- **Prime and strong:** inside the booking confirmation (`CallPrep`, through a new optional `children` slot), headed "Before we speak, one you might like". It's never beside the call ask. Until they book, prime and strong keep the generic YouTube block at the bottom.
- **Plan email:** the P.P.S. becomes the pick ("{reason} Watch: {title}") instead of the channel link.

Before turning `PLANNER_PODCAST_PICK` on: Josh, Gemma, Luke, Maria, Mac Livock and the Ep 31 guest agree to being recommended by name, and Callum watches Ep 31 and Ep 28 for income or before/after content.

### 5b. Consent tick fix (added 30 Dec, Callum approved; same `PLANNER_BOOKING_V2` flag)

**Problem today:** the plan only shows after one required box is ticked, and that box bundles email, WhatsApp, text and calls together. Consent is made a condition of the service, and channels are bundled (UK GDPR / PECR concern).

**With the flag on:**
- **No tick is needed to see the plan.** The server schema accepts a missing `consent` field. With the flag off it still requires `consent: true`, as today.
- **Two separate, optional, unticked boxes** on the gate, under "We'll email you a copy of your plan either way. Both boxes are optional.":
  - WhatsApp/text: "OK for PT Launch Lab to WhatsApp or text me about my plan and the course. I can reply STOP any time."
  - Email: "OK for PT Launch Lab to email me about becoming a PT and the course. I can unsubscribe any time."
  - Calls have no box: a call only happens when the lead books one.
  - Both sit on the gate, not beside the booking button. The setter hand-off happens at submit, so a later opt-in on the result page would need a second hand-off path. That's a possible follow-up.
- **Stored on the lead**, with each wording and its own timestamp: `leads.extra.contactConsent = { whatsapp: {text, at} | null, email: {text, at} | null }`. `extra.consentAt` is the first yes, or null. It's a JSON column, so **no migration** is needed.
- **The gate line** no longer promises a WhatsApp follow-up.
- **The plan email** still goes to everyone. It's the copy of the plan they asked for, not marketing.

**Every consumer of the old consent, and what v2 does:**

| Consumer | Old | v2 |
|---|---|---|
| `validateCareerPlannerV2` (site) | requires `consent: true` | optional, per-channel `contact` |
| `leads.extra.consentAt` (site) | always set | first yes, or null, plus `contactConsent` |
| Leads Central intake → setter WhatsApp opener, nudges and ring ask (PT app) | always sent, `consent.text` = bundled text | **sent only with a WhatsApp yes**, with `consent.channels {whatsapp, email}`. No WhatsApp yes means no hand-off at all, so the setter never messages them. The owner push still fires, so Callum still sees the lead |
| PT app `lead_identities.consent_state` | both opted_in | WhatsApp opted_in. Email opted_in only with an email yes, otherwise "unknown". Not "opted_out", because the follow-up runs stop all channels when any identity is opted out |
| PT app `markOpenerSent` → MailerLite subscriber POST (creates the subscriber) | always | skipped without an email yes |
| MailerLite group add (14-day email nurture) | always | only with an email yes |
| MailerLite field `plan_consent_at` → the opener sweep's backstop WhatsApp hand-off (`lib/planner-opener.ts` `intakeFromFields`) | the bundled tick time | **the WhatsApp yes time only** (empty otherwise), so the sweep never WhatsApps someone who said no |
| Zapier backup | `consent_at` | plus `whatsapp_consent_at` and `email_consent_at` |
| Setter email sends (engine) | — | it never emails planner leads first. Owner manual sends check each identity's `consent_state` |

**Leads from before the flag flips** keep the old wording and timestamp, unchanged.

**Expected cost:** fewer leads will opt in to WhatsApp than ticked the required box, so the setter will reach fewer people. That's the trade-off Callum accepted. Watch the WhatsApp opt-in rate in the first week.

**Open questions for Callum:**
- The mobile number stays required. It's used for a booked call and, with a yes, WhatsApp. Making it optional is a further data-minimisation step.
- The privacy policy should describe the two choices.

### 6. Email button (follow-up, not in this PR)

The plan email's "Talk your plan through with Callum" button opens `/book-call`, where people re-type their details. A prefilled link needs a signed `/book/consultation?t=` token. That token carries the setter app's consultation id, which doesn't exist yet when the email is sent (Leads Central creates it afterwards). The fix needs either a new token type keyed on the lead id, or the setter app sending the link. That's more than a small change, so it's listed here as a follow-up.

### 7. Measurement

- **New GA event:** `career_planner_next_step` with step `review_seen`. It fires once, when the plan-review block is at least half in view (IntersectionObserver). Also `slots_shown` / `slots_none` once, when the inline times load or come back empty. Parameters: band and `v: 2`.
- **Existing GA events stay:** `time_pick` (new, on the first tap) and `booked`.
- **The headline number** comes from the database: distinct planner completers (deduplicated by email) with at least one self-booking (source Career Planner) made between their completion and 60 minutes after it, divided by distinct completers. Setter bookings are counted apart. The same rules apply to the before and after cohorts.
- **Compare** before and after the flag date.
- **Checkpoints:**
  - After 100 completers: the share who tap a time (new `time_pick`) should be clearly above the old share who opened the calendar (`book_open`: 4 of 230, about 2%), and `review_seen` should be above 70% of prime and strong completers (otherwise the block isn't being reached).
  - After about 300 completers: 15 or more self-bookings within 60 minutes means the target is hit.

## Out of scope

- The £/session block and the objection widget (review item 9).
- Podcast-page CTAs.
- The setter's message templates.
- Availability settings.
- The ring ask.

## Testing

**Unit tests** (`node --test`, pure, no network or DB):
- `planReview` copy for every band, worry, job, hours and goal value, including the copy rules: no income or earnings words, no "evening" or "weekend", no £ amounts.
- `plannerPodcastPick` rule order and the episode 7 exclusion.
- The `BookingFlow` source keeps the `onBooked` wiring and adds `quick` and `onPick`.
- The email P.P.S. with and without a pick.

**Browser check** on localhost, for flag combinations: both off (today's gate, cards and YouTube block unchanged), v2 only (no pick anywhere), pick only (behaves as off), and both on, with all non-GET requests intercepted and faked: prime, strong and nurture result pages, the inline times, and the confirmation with the pick. Never against production.

**Typecheck, lint and build.**
