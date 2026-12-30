// app/lib/plannerNextStep.ts
// The step after the Career Planner plan: two commitment questions (Prime/Strong)
// and a choice of book / WhatsApp / start. Pure and client-safe: no node:crypto,
// no "@/" imports, so node --test and the browser can both load it.
// Spec: docs/superpowers/specs/2026-10-21-career-planner-next-step-design.md
import { QUESTIONS, type Band, type Blocker, type Why } from "./careerPlannerV2.ts";

export const PRICE_FIT_VALUES = ["yes", "plan", "no"] as const;
export const NEXT_STEP_VALUES = ["book", "whatsapp", "start"] as const;
export type PriceFit = (typeof PRICE_FIT_VALUES)[number];
export type NextStepChoice = (typeof NEXT_STEP_VALUES)[number];

export type NextStepBody = {
  token: string;
  priceFit?: PriceFit;
  startMonth?: string;
  nextStep?: NextStepChoice;
  booked?: true;
  eventId?: string;
  /** Client clock (ms), strictly increasing per page. A step older than the stored one is ignored. */
  seq?: number;
};

export function showCommitmentCard(band: Band): boolean {
  return band === "prime" || band === "strong";
}

/**
 * Next step by band: every option is always shown; only the order, which one is
 * highlighted, and the one-line framing change. Ready soon (prime/strong) leads
 * with the call; still exploring (nurture) leads with a WhatsApp question.
 */
export function nextStepLayout(band: Band): { order: NextStepChoice[]; primary: NextStepChoice; framing: string } {
  if (band === "prime") {
    return { order: ["book", "start", "whatsapp"], primary: "book",
      framing: "You're ready to go. A short call is the quickest way to agree your start date and check the course fits." };
  }
  if (band === "strong") {
    return { order: ["book", "whatsapp", "start"], primary: "book",
      framing: "You're close. A short call is the easiest way to plan your start and get your questions answered." };
  }
  return { order: ["whatsapp", "book", "start"], primary: "whatsapp",
    framing: "No rush. If you've got a question, send us a WhatsApp. You can book a call whenever you're ready." };
}

function londonYearMonth(now: Date): { y: number; m: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "numeric" }).formatToParts(now);
  return { y: Number(parts.find((p) => p.type === "year")!.value), m: Number(parts.find((p) => p.type === "month")!.value) };
}

/** The current London month and the next two, as YYYY-MM with a month-name label. */
export function startMonthOptions(now: Date): { value: string; label: string }[] {
  const { y, m } = londonYearMonth(now);
  return [0, 1, 2].map((i) => {
    const d = new Date(Date.UTC(y, m - 1 + i, 1));
    return {
      value: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleString("en-GB", { month: "long", timeZone: "UTC" }),
    };
  });
}

/** Accepts today's options, or the options from 2 days ago (a page left open over a month end). */
export function isValidStartMonth(v: unknown, now: Date): v is string {
  if (v === "not_sure") return true;
  if (typeof v !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return false;
  const earlier = new Date(now.getTime() - 2 * 864e5);
  return [...startMonthOptions(now), ...startMonthOptions(earlier)].some((o) => o.value === v);
}

// First person, because the lead sends this message (BLOCKER_PHRASE in
// careerPlannerV2 is written to the lead, so it says "you'd").
const WA_BLOCKER: Record<Exclude<Blocker, "other">, string> = {
  cost: "the cost",
  time: "finding the time",
  confidence: "whether I'd be good enough",
  clients: "finding clients once I'm qualified",
  where_to_start: "knowing where to start",
};

export function whatsappMessage(p: { startMonthLabel?: string | null; blocker?: Blocker | null }): string {
  const parts = ["Hi, I've just done my PT career plan."];
  if (p.startMonthLabel) parts.push(`I'm aiming to start in ${p.startMonthLabel}.`);
  if (p.blocker && p.blocker !== "other") parts.push(`My main worry is ${WA_BLOCKER[p.blocker]}.`);
  parts.push("Can we talk it through?");
  return parts.join(" ");
}

export function whatsappHref(base: string, message: string): string {
  return `${base}?text=${encodeURIComponent(message)}`;
}

/** Prefill for BookingFlow's consultation questions ("why" and "source" are both required). */
export function bookingPrefill(p: { name: string; email: string; phone: string; why?: Why | null; blocker?: Blocker | null }) {
  const whyLabel = p.why ? (QUESTIONS.why.options as readonly (readonly [string, string])[]).find(([v]) => v === p.why)?.[1] ?? "" : "";
  const worry = p.blocker && p.blocker !== "other" ? ` Biggest worry: ${WA_BLOCKER[p.blocker]}.` : "";
  const why = whyLabel ? `${whyLabel}.${worry}` : worry.trim();
  return { name: p.name, email: p.email, phone: p.phone, answers: { why, source: "Career Planner" } };
}

export function validateNextStepBody(raw: unknown, now: Date): { ok: true; value: NextStepBody } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "bad body" };
  const r = raw as Record<string, unknown>;
  if (typeof r.token !== "string" || !r.token || r.token.length > 500) return { ok: false, error: "token required" };
  const value: NextStepBody = { token: r.token };
  if (r.priceFit !== undefined) {
    if (!(PRICE_FIT_VALUES as readonly unknown[]).includes(r.priceFit)) return { ok: false, error: "bad priceFit" };
    value.priceFit = r.priceFit as PriceFit;
  }
  if (r.startMonth !== undefined) {
    if (!isValidStartMonth(r.startMonth, now)) return { ok: false, error: "bad startMonth" };
    value.startMonth = r.startMonth;
  }
  if (r.nextStep !== undefined) {
    if (!(NEXT_STEP_VALUES as readonly unknown[]).includes(r.nextStep)) return { ok: false, error: "bad nextStep" };
    value.nextStep = r.nextStep as NextStepChoice;
  }
  if (r.booked !== undefined) {
    if (r.booked !== true) return { ok: false, error: "bad booked" };
    value.booked = true;
  }
  if (r.eventId !== undefined) {
    if (typeof r.eventId !== "string" || !r.eventId || r.eventId.length > 100) return { ok: false, error: "bad eventId" };
    value.eventId = r.eventId;
  }
  if (r.seq !== undefined) {
    if (typeof r.seq !== "number" || !Number.isSafeInteger(r.seq) || r.seq <= 0) return { ok: false, error: "bad seq" };
    value.seq = r.seq;
  }
  if (!value.priceFit && !value.startMonth && !value.nextStep && !value.booked) return { ok: false, error: "nothing to record" };
  return { ok: true, value };
}

/** Merge into leads.extra under `nextStep`. Earlier answers survive; the latest of each wins. */
export function mergeNextStep(extra: unknown, b: NextStepBody, nowIso: string): Record<string, unknown> {
  const base = extra && typeof extra === "object" ? { ...(extra as Record<string, unknown>) } : {};
  const prev = base.nextStep && typeof base.nextStep === "object" ? { ...(base.nextStep as Record<string, unknown>) } : {};
  const next: Record<string, unknown> = { ...prev };
  if (b.priceFit) next.priceFit = b.priceFit;
  if (b.startMonth) next.startMonth = b.startMonth;
  // Order rule: a step carrying seq is applied only if it is newer than the stored
  // one. No seq (a page from before this change) keeps last-arrival-wins.
  // A row from before contactAt existed: keep its WhatsApp tap as the contact marker
  // before a later step replaces it, so Contact never fires twice for one lead.
  if (prev.step === "whatsapp" && typeof prev.contactAt !== "string") {
    next.contactAt = typeof prev.stepAt === "string" ? prev.stepAt : nowIso;
  }
  const prevSeq = typeof prev.stepSeq === "number" ? prev.stepSeq : null;
  const stale = typeof b.seq === "number" && prevSeq !== null && b.seq <= prevSeq;
  if (b.nextStep && !stale) {
    next.step = b.nextStep; next.stepAt = nowIso;
    if (typeof b.seq === "number") next.stepSeq = b.seq;
  }
  // The first WhatsApp tap is a fact whatever the order, and it gates Meta Contact.
  if (b.nextStep === "whatsapp" && typeof next.contactAt !== "string") next.contactAt = nowIso;
  if (b.booked) { next.booked = true; next.bookedAt = nowIso; }
  delete next.updatedAt;
  next.updatedAt = nowIso;
  return { ...base, nextStep: next };
}

/** True once Meta Contact has been sent for this lead (contactAt, or a stored whatsapp step from before contactAt existed). */
export function contactAlreadySent(prevNextStep: unknown): boolean {
  if (!prevNextStep || typeof prevNextStep !== "object") return false;
  const p = prevNextStep as Record<string, unknown>;
  return typeof p.contactAt === "string" || p.step === "whatsapp";
}

let lastSeq = 0;
/** Strictly increasing per page: the wall clock, bumped if two writes share a millisecond. */
export function nextSeq(nowMs: number = Date.now()): number {
  lastSeq = Math.max(nowMs, lastSeq + 1);
  return lastSeq;
}

export function capiEventFor(b: NextStepBody): "Schedule" | "Contact" | null {
  if (b.booked) return "Schedule";
  if (b.nextStep === "whatsapp") return "Contact";
  return null;
}
