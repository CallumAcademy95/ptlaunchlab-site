// app/lib/careerPlannerEmail.ts
// Instant "Your PT Career Plan" email, sent the moment the plan is shown.
// Deterministic, no AI. Makes no discount or deadline claim: there are none.
import { isNewYearSeason, type CareerPlanV2 } from "./careerPlannerV2.ts";
import { PODCAST_YOUTUBE_SUBSCRIBE_URL } from "./podcastTracking.ts";
import type { PodcastPick } from "./plannerPodcastPick.ts";
import { bookingV2Enabled } from "./planReview.ts";

const NAVY = "#072B4A"; const NAVY_DEEP = "#051D33"; const CARD = "#0D3559"; const GOLD = "#F5C518"; const SOFT = "#B4C2D6";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const UTM = "utm_source=email&utm_medium=lifecycle&utm_campaign=career_planner_v2";
const CALL = `https://ptlaunchlab.co.uk/book-call?${UTM}`;

/** The email's call button: the booking page, prefilled from the lead by a signed link token (no PII in the URL). */
export function planEmailBookUrl(linkToken: string): string {
  return `https://ptlaunchlab.co.uk/book/consultation?t=${encodeURIComponent(linkToken)}&${UTM}`;
}
const COURSE = `https://ptlaunchlab.co.uk/courses?${UTM}`;

const MENTORSHIP = [
  "A client profile worksheet to work out who you want to coach",
  "A 1:1 business call when you reach the business stage",
  "Recorded business training",
  "Live group Q&As",
  "Branded coaching templates: progress tracker, phase planner, logbook and meal planner",
];

function section(label: string, body: string): string {
  return `<tr><td style="padding:14px 20px;background:${CARD};border-radius:8px">
<div style="font:600 11px Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:${GOLD}">${esc(label)}</div>
<div style="font:15px/1.5 Arial,sans-serif;color:#fff;margin-top:4px">${body}</div></td></tr><tr><td style="height:10px"></td></tr>`;
}

/** pick: the Career Planner podcast pick, by default plan.pick (the API only sets it when PLANNER_BOOKING_V2 and PLANNER_PODCAST_PICK are both on); it replaces the channel P.P.S. */
export function buildCareerPlanEmail(firstName: string, plan: CareerPlanV2, now: Date = new Date(), pick: PodcastPick | undefined = plan.pick ?? undefined, bookingV2: boolean = bookingV2Enabled(), callUrl: string = CALL): { subject: string; html: string; text: string } {
  // Booking v2 names the call the same as the planner does; flag off keeps the old label.
  const callLabel = bookingV2 ? "Book your PT Plan Review with Callum (30 min)" : "Talk your plan through with Callum (30 min)";
  const first = firstName.trim() || "there";
  const title = isNewYearSeason(now) ? "2027 PT Career Plan" : "PT Career Plan";
  const subject = `${first}, here's your ${title}`;
  const t = plan.timeline;
  const by = t.qualifyBy ? `Could be qualified by: around ${t.qualifyBy}, if you keep to your study hours` : "";
  const text = [
    `Hi ${first},`,
    "",
    `Here's your ${title}. ${plan.headline}`,
    "",
    `YOUR GOAL\n${plan.goal}`,
    "",
    `YOUR ROUTE\n${plan.route}`,
    "",
    `YOUR TIMELINE\nStart: ${t.start}\nQualify: ${t.qualify} (the course takes 8–16 weeks)${by ? `\n${by}` : ""}\nThen: ${t.next}`,
    "",
    `YOUR BIGGEST CONCERN: ${plan.concern.title.toUpperCase()}\n${plan.concern.answer}`,
    "",
    "WHAT YOU GET",
    "NCFE Level 2 and Level 3 (Ofqual regulated, CIMSPA recognised), studied online with a personal tutor.",
    "Business mentorship included:",
    ...MENTORSHIP.map((m) => `- ${m}`),
    "",
    `SESSION RATES IN ${plan.rateRange.region.toUpperCase()}\nPTs typically charge £${plan.rateRange.low}–£${plan.rateRange.high} a session (PT Launch Lab estimate).`,
    "",
    `${callLabel}: ${callUrl}`,
    "",
    "Callum",
    "PT Launch Lab",
    "",
    `P.S. Rather look around first? See what the course covers: ${COURSE}`,
    "",
    pick
      ? `P.P.S. One you might like: ${pick.reason} Watch "${pick.episode.title}": ${pick.url}`
      : `P.P.S. Want to hear what the job is really like? Follow our podcast on YouTube: ${PODCAST_YOUTUBE_SUBSCRIBE_URL}`,
  ].join("\n");

  const html = `<!doctype html><html><body style="margin:0;background:${NAVY_DEEP}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${NAVY_DEEP}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${NAVY};border-radius:12px;padding:24px">
<tr><td style="font:700 26px Arial,sans-serif;color:#fff;padding:0 20px 6px">Your ${title}, ${esc(first)}</td></tr>
<tr><td style="font:16px Arial,sans-serif;color:${GOLD};padding:0 20px 18px">${esc(plan.headline)}</td></tr>
${section("Your goal", esc(plan.goal))}
${section("Your route", esc(plan.route))}
${section("Your timeline", `Start: ${esc(t.start)}<br>Qualify: ${esc(t.qualify)} <span style="color:${SOFT}">(the course takes 8–16 weeks)</span>${by ? `<br>${esc(by)}` : ""}<br>Then: ${esc(t.next)}`)}
${section(`Your biggest concern: ${plan.concern.title}`, esc(plan.concern.answer))}
${section("What you get", `NCFE Level 2 and Level 3 (Ofqual regulated, CIMSPA recognised), studied online with a personal tutor.<br><br><b>Business mentorship included:</b><br>${MENTORSHIP.map((m) => `• ${esc(m)}`).join("<br>")}`)}
${section(`Session rates in ${plan.rateRange.region}`, `PTs typically charge £${plan.rateRange.low}–£${plan.rateRange.high} a session <span style="color:${SOFT}">(PT Launch Lab estimate)</span>`)}
<tr><td style="padding:10px 20px"><a href="${esc(callUrl)}" style="display:inline-block;background:${GOLD};color:${NAVY};font:700 15px Arial,sans-serif;padding:12px 20px;border-radius:6px;text-decoration:none">${callLabel}</a></td></tr>
<tr><td style="font:14px Arial,sans-serif;color:${SOFT};padding:18px 20px 0">Callum<br>PT Launch Lab</td></tr>
<tr><td style="font:14px Arial,sans-serif;color:${SOFT};padding:14px 20px 0">P.S. Rather look around first? <a href="${COURSE}" style="color:#fff">See what the course covers</a>.</td></tr>
<tr><td style="font:14px Arial,sans-serif;color:${SOFT};padding:10px 20px 0">${pick
  ? `P.P.S. One you might like: ${esc(pick.reason)} <a href="${pick.url}" style="color:#fff">Watch: ${esc(pick.episode.title)}</a>.`
  : `P.P.S. Want to hear what the job is really like? <a href="${PODCAST_YOUTUBE_SUBSCRIBE_URL}" style="color:#fff">Follow our podcast on YouTube</a>.`}</td></tr>
</table></td></tr></table></body></html>`;

  return { subject, html, text };
}
