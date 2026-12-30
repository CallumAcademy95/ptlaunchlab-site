// app/lib/planReview.ts
// Career Planner booking v2 (spec 2026-12-30-planner-booking-v2-design.md): the
// "PT Plan Review with Callum" copy on the result page, the gate line, and the
// flags. Pure and client-safe (no node:crypto, no "@/" imports) so node --test
// and the browser can both load it. Fixed strings only: nothing the lead typed.
import { TIMEFRAME_PHRASE, type Band, type Blocker, type CareerPlanV2, type Goal, type Hours, type Job, type PlannerAnswers } from "./careerPlannerV2.ts";

type Env = Record<string, string | undefined>;

/** v2 result page + gate line. Server-read; unset or anything but "true" keeps today's page. */
export function bookingV2Enabled(env: Env = process.env): boolean {
  return env.PLANNER_BOOKING_V2 === "true";
}

/** The podcast pick needs both flags, so rolling back v2 also stops the pick (page and email). */
export function podcastPickEnabled(env: Env = process.env): boolean {
  return bookingV2Enabled(env) && env.PLANNER_PODCAST_PICK === "true";
}

export const LEGACY_GATE_WHAT_NEXT =
  "What happens next: you'll see your plan straight away and we'll email you a copy. Then someone from our team will WhatsApp you to talk it through and, if you'd like, arrange a short call.";

// No WhatsApp promise here: under v2 we only WhatsApp people who tick that box.
const V2_GATE_WHAT_NEXT =
  "What happens next: you'll see your plan straight away and we'll email you a copy. If you'd like to talk it through, you can pick a time with Callum on the next screen.";

export function gateWhatNext(v2: boolean): string {
  return v2 ? V2_GATE_WHAT_NEXT : LEGACY_GATE_WHAT_NEXT;
}

const JOB_AROUND: Record<Job, string> = {
  desk: "your office job", trades: "your trade", retail: "your retail work", hospitality: "your hospitality shifts",
  warehouse: "your shifts", forces: "your service commitments", health: "your shifts", other: "your work",
};
const HOURS_PHRASE: Record<Hours, string> = { lt3: "under 3", "3_5": "3–5", "5_10": "5–10", "10_plus": "10 or more" };
const WORRY_ITEM: Record<Blocker, string> = {
  cost: "The fees and payment options",
  time: "Fitting study around your working week",
  confidence: "Whether you'd be good at it, and the support you get",
  clients: "How you'd find your first clients",
  where_to_start: "The right starting point for you",
  other: "Anything else on your mind",
};
const GOAL_ROUTE: Record<Goal, string> = {
  full_time: "full-time work as a PT",
  part_time: "part-time PT work alongside your job",
  side_income: "some PT work on the side",
  alongside: "working in fitness alongside something else",
  not_sure: "working out whether PT is right for you",
};

export type ReviewLink = { kind: "book" | "whatsapp" | "start"; text: string };
export type PlanReviewCopy = {
  heading: string;
  intro: string;
  items: string[];
  primary: "book" | "whatsapp";
  primaryLabel: string;
  links: ReviewLink[];
};

type CopyAnswers = Pick<PlannerAnswers, "timeframe" | "job" | "hours" | "blocker" | "goal">;

export function planReviewCopy(a: CopyAnswers, band: Band): PlanReviewCopy {
  const when = TIMEFRAME_PHRASE[a.timeframe];
  const around = JOB_AROUND[a.job] ?? "your work";
  const worry = WORRY_ITEM[a.blocker] ?? WORRY_ITEM.other;
  if (band === "prime") {
    return {
      heading: "Your next step: a 30-minute PT Plan Review with Callum",
      intro: `You said you'd like to start ${when}. On a short phone call, Callum goes through this plan with you, so you finish with a start date and a study routine that fits around ${around}.`,
      items: [
        `Your start date and a weekly routine for ${HOURS_PHRASE[a.hours]} hours of study`,
        worry,
        a.blocker === "cost" ? "The course and what happens next. No obligation to enrol." : "The course, the fees and what happens next. No obligation to enrol.",
      ],
      primary: "book",
      primaryLabel: "Pick a time for your PT Plan Review",
      links: [{ kind: "whatsapp", text: "Rather message? Ask us on WhatsApp" }, { kind: "start", text: "Already decided? Enrol online" }],
    };
  }
  if (band === "strong") {
    return {
      heading: "See how this fits around your life",
      intro: `You're thinking about starting ${when}. A 30-minute PT Plan Review with Callum is the easiest way to work out what you'd need to put in place first.`,
      items: [`How studying fits around ${around}`, worry, `A realistic route towards ${GOAL_ROUTE[a.goal]}`],
      primary: "book",
      primaryLabel: "Pick a time to talk your plan through",
      links: [{ kind: "whatsapp", text: "Prefer to message? Ask us on WhatsApp" }, { kind: "start", text: "Ready now? Enrol online" }],
    };
  }
  return {
    heading: "No rush. Ask us anything.",
    intro: "If something in your plan has raised a question, send it to us on WhatsApp and we'll reply there.",
    items: [],
    primary: "whatsapp",
    primaryLabel: "Ask a question on WhatsApp",
    links: [{ kind: "book", text: "Or book a 30-minute PT Plan Review with Callum when you're ready" }, { kind: "start", text: "Enrol online" }],
  };
}

/** The start month for the WhatsApp prefill now the start-month question is gone: the plan's own, if it has one. */
export function waStartLabel(plan: Pick<CareerPlanV2, "timeline">): string | null {
  return plan.timeline.qualifyBy ? plan.timeline.start : null;
}

// ── Contact consent (v2) ────────────────────────────────────────────────────
// The plan is shown with no tick at all. Marketing contact is two separate,
// optional, unticked choices, one per channel, each stored with its own time.
// (Flag off: the single required CONSENT_TEXT box, exactly as before.)
// Calls are not a box: a call only happens when the lead books one themselves.
export const WA_CONSENT_TEXT = "OK for PT Launch Lab to WhatsApp or text me about my plan and the course. I can reply STOP any time.";
export const EMAIL_CONSENT_TEXT = "OK for PT Launch Lab to email me about becoming a PT and the course. I can unsubscribe any time.";
export const PLAN_EMAIL_NOTE = "We'll email you a copy of your plan either way. Both boxes are optional.";

export type ContactConsent = { whatsappAt: string | null; emailAt: string | null };

/** Only a literal true counts as a yes; anything else (missing, "true", 1) is no. */
export function contactConsentFrom(raw: unknown, nowIso: string): ContactConsent {
  const c = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return { whatsappAt: c.whatsapp === true ? nowIso : null, emailAt: c.email === true ? nowIso : null };
}

/** What is saved on the lead (leads.extra.contactConsent): the exact wording each yes was given to. */
export function consentRecord(c: ContactConsent) {
  return {
    whatsapp: c.whatsappAt ? { text: WA_CONSENT_TEXT, at: c.whatsappAt } : null,
    email: c.emailAt ? { text: EMAIL_CONSENT_TEXT, at: c.emailAt } : null,
  };
}

/**
 * The consent sent to Leads Central (the setter), or null = do not hand the lead
 * to the setter at all, because it opens with WhatsApp. `channels.email` tells the
 * setter app whether it may email them too.
 */
export function intakeConsent(c: ContactConsent): { text: string; at: string; channels: { whatsapp: true; email: boolean } } | null {
  if (!c.whatsappAt) return null;
  return { text: WA_CONSENT_TEXT, at: c.whatsappAt, channels: { whatsapp: true, email: !!c.emailAt } };
}

/** MailerLite runs the email nurture, so only an email yes goes there. */
export function mailerliteAllowed(c: ContactConsent): boolean {
  return !!c.emailAt;
}
