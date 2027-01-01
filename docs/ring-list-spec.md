# CRM Prime ring list: spec (1 Jan 2027)

## Why
In December 0 of 22 Prime Career Planner leads were booked and none were rung. Callum's own messages get about 58% replies vs about 16% for the AI openers. The ring ask (Callum's WhatsApp "when can I ring you?") went live today at a 50/50 split. Callum needs one screen that says, for every recent Prime lead, what he is allowed to do next and whether anyone has done it.

## What
A new admin page `/admin/crm/ring-list` ("Ring list" in the Marketing nav, after Calls). Read-only. The service role reads server side only, like the other CRM pages. No new tables and no migrations.

### Who is on it
Prime leads created in the last 21 days, from both:
- CRM people (`crm_people.kind = 'person'`, `planner_band = 'prime'`);
- website-only enquiries (`kind = 'site_only'`): the view gives these no band, so read `leads.extra.band` through `site_lead_id`.

Off the list: unsubscribed; setter status closed (do not contact); an upcoming or completed call in `crm_bookings` (status booked or done, not is_test); a `crm_bookings` row with status cancelled is kept on the list with a note.

### Lanes (each lead in exactly one, first match wins)
1. **Ring now**: an open call hand-over (`call_handovers.state` in booking or needs_callum), which means they asked for a call, accepted an invite, or said yes to the ring ask. Shows the phone number (tap to call), their words (`lead_words`), the due time, and the trigger. Sorted by due time.
2. **Message them yourself**: WhatsApp allowed (a WhatsApp `lead_identities` row with `consent_state = 'opted_in'`, or they wrote to us on WhatsApp in the last 24h) and no owner message yet (`lead_messages` with `meta.via = 'crm_owner'`). Links to the CRM person to reply from the CRM. Shows whether the ring ask went to them (`meta.via = 'planner_ring_ask'`), their last inbound time, and the age of the lead. Sorted oldest first (they have waited longest).
3. **Email only**: email consent only (email identity opted_in, or `leads.extra.contactConsent.email` set for website-only rows), no WhatsApp. Shows the email as a mailto link.
4. **Plan only (no contact permission)**: neither. Shown as a count plus a collapsed list with no contact buttons and a line explaining why: they said no to marketing, and the plan email already went.

Already contacted by Callum (an owner message exists) and not in lane 1: a small "Done" section with the last owner message time, so he can see the list shrink.

### Consent rule (must hold)
The page never offers a channel the lead did not agree to. Ring is offered only in lane 1 (they asked for or agreed to a call). A WhatsApp consent is not phone consent. Website-only leads are judged only on `leads.extra.contactConsent` (v2) or, for the old single-tick form (no contactConsent), the stored consent on their identity if any; with no record, they go to Plan only.

### Numbers at the top
Counts per lane, plus "Prime leads in 21 days", "rung/booked", and "oldest waiting in lane 2 (hours)".

### Failure handling
Every read degrades: a failed read shows a Notice naming it, and that lane says "couldn't check". A lead is never shown in a contact lane on a failed consent read (fail closed: it goes to Plan only with "consent unreadable"). PostgREST's 1000-row cap is handled by filtering on created_at and paging.

### Pure core for tests
`app/lib/ringList/core.ts` takes the rows and returns the lanes. `app/lib/ringList/data.ts` does the reads. Tests in `tests/ringList.test.mts` cover: lane precedence; a WhatsApp consent never producing a ring action; a site-only row with no consent going to Plan only; a failed consent read going to Plan only; booked and unsubscribed excluded; a cancelled booking kept with a note; owner-messaged people going to Done; the 21-day window.

## Out of scope
Sending from this page; the ring ask wording; Strong leads (can be added by changing one constant).

## Changes after ChatGPT spec review (1 Jan 2027)
1. **Consent is resolved once, before lanes.** CRM people: the `lead_identities` consent_state per channel (the PT app keeps it ordered by consent time). Website-only rows: `leads.extra.contactConsent` only; a row without it (old form) has no recorded permission. An identity opt-in never overrides a v2 choice, because website-only rows have no identities.
2. **Any failed read hides every contact action** (consent, unsubscribe/status from the view, bookings, hand-overs, messages). The page shows which read failed; all leads are listed under "Couldn't check" with no buttons.
3. **Precedence:** Ring now → Done (owner already messaged) → Message yourself → Email only → No contact permission recorded.
4. **Website-only rows** link to their enquiry page (`/admin/site-leads/<lead id>`), and, where WhatsApp is allowed, a wa.me link to message from Callum's phone.
5. **Top numbers** are only what the data shows: Prime leads in 21 days; with a call booked (booked/done, counted before exclusions); owner has messaged; in each lane; oldest waiting in "Message yourself" (hours).
6. **Neutral wording:** "No contact permission recorded. They can still book from their plan."
