// CRM Wins: what worked for each course buyer. Pure: tag lists, suggestions,
// validation and totals. No I/O, so Node's test runner loads it directly.
// Spec: C:\Users\User\docs\superpowers\specs\2026-11-29-crm-wins-design.md

export const SOURCES = [
  { key: "meta_ad", label: "Meta ad" },
  { key: "youtube", label: "YouTube / podcast" },
  { key: "google", label: "Google / search" },
  { key: "social_organic", label: "Instagram / Facebook (organic)" },
  { key: "partner_gym", label: "Partner gym" },
  { key: "referral", label: "Referral / word of mouth" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "email", label: "Email" },
  { key: "direct", label: "Direct / unknown" },
] as const;

export const BARRIERS = [
  { key: "money", label: "Money / cost" },
  { key: "time", label: "Time alongside job or family" },
  { key: "confidence", label: "Confidence (fit or good enough?)" },
  { key: "trust", label: "Trust / accreditation (is it legit?)" },
  { key: "job_prospects", label: "Job prospects (will I get work?)" },
  { key: "online", label: "Online vs in person" },
  { key: "age", label: "Age / life stage" },
  { key: "timing", label: "Timing (not right now)" },
] as const;

export const METHODS = [
  { key: "call", label: "Call with Callum" },
  { key: "whatsapp_setter", label: "WhatsApp setter" },
  { key: "payment_plan", label: "Payment plan" },
  { key: "promo", label: "Black Friday / promo" },
  { key: "partner_gym", label: "Partner gym route" },
  { key: "podcast", label: "Podcast / YouTube" },
  { key: "vsl_planner", label: "VSL / Career Planner" },
  { key: "testimonial", label: "Testimonial / learner story" },
  { key: "follow_up", label: "Follow-up after going quiet" },
] as const;

export type SourceKey = (typeof SOURCES)[number]["key"];
export type BarrierKey = (typeof BARRIERS)[number]["key"];
export type MethodKey = (typeof METHODS)[number]["key"];

const SOURCE_KEYS = new Set<string>(SOURCES.map((s) => s.key));
const BARRIER_KEYS = new Set<string>(BARRIERS.map((s) => s.key));
const METHOD_KEYS = new Set<string>(METHODS.map((s) => s.key));

export const labelOf = (list: readonly { key: string; label: string }[], key: string) =>
  list.find((x) => x.key === key)?.label ?? key;

/** Flat first/last-touch tags as stored in leads.utm / crm_bookings.utm (attribution.ts shape),
 * plus the older {source, medium, campaign, content} shape the Career Planner writes. */
export type Utm = Record<string, unknown>;

/** What the database knows about a buyer, gathered by data.ts. */
export interface BuyerFacts {
  paidAt: string; // ISO
  plan: "PIF" | "deposit" | "monthly";
  promoCode?: string | null;
  gymSlug?: string | null;
  leadCreatedAt?: string | null; // earliest website lead for this email
  utm?: Utm | null; // from the earliest lead with tags, else a booking
  hasBooking?: boolean;
  hasHandover?: boolean;
  setterMessages?: number;
  intents?: string[]; // leads.intent values seen (e.g. "career_planner", "quiz")
}

export interface Auto {
  firstTouch: { source?: string; medium?: string; campaign?: string; content?: string } | null;
  lastTouch: { source?: string; medium?: string; campaign?: string; content?: string } | null;
  leadCreatedAt: string | null;
  daysLeadToPaid: number | null;
  hasBooking: boolean;
  hasHandover: boolean;
  setterMessages: number;
  intents: string[];
}

export interface Suggested {
  source: SourceKey | null;
  methods: MethodKey[];
}

const s = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);

function touches(utm: Utm | null | undefined): Pick<Auto, "firstTouch" | "lastTouch"> {
  const u = utm ?? {};
  const first = {
    source: s(u.fts) ?? s(u.source) ?? s(u.utm_source),
    medium: s(u.ftm) ?? s(u.medium) ?? s(u.utm_medium),
    campaign: s(u.ftc) ?? s(u.campaign) ?? s(u.utm_campaign),
    content: s(u.ftco) ?? s(u.content) ?? s(u.utm_content),
  };
  const last = { source: s(u.lts), medium: s(u.ltm), campaign: s(u.ltc), content: s(u.ltco) };
  const has = (t: Record<string, string | undefined>) => Object.values(t).some(Boolean);
  return { firstTouch: has(first) ? first : null, lastTouch: has(last) ? last : null };
}

export function buildAuto(f: BuyerFacts): Auto {
  const lead = f.leadCreatedAt ?? null;
  const days = lead ? Math.max(0, Math.floor((Date.parse(f.paidAt) - Date.parse(lead)) / 86_400_000)) : null;
  return {
    ...touches(f.utm),
    leadCreatedAt: lead,
    daysLeadToPaid: Number.isFinite(days as number) ? days : null,
    hasBooking: !!f.hasBooking,
    hasHandover: !!f.hasHandover,
    setterMessages: f.setterMessages ?? 0,
    intents: [...new Set(f.intents ?? [])],
  };
}

/** Which source a set of tags points at, or null when nothing says. */
export function sourceFromTouch(t: Auto["firstTouch"]): SourceKey | null {
  if (!t) return null;
  const src = (t.source ?? "").toLowerCase();
  const med = (t.medium ?? "").toLowerCase();
  if (/youtube|youtu/.test(src)) return "youtube";
  if (/^(meta|facebook|fb|instagram|ig)$/.test(src)) return /paid|cpc|ads?$/.test(med) ? "meta_ad" : "social_organic";
  if (/linkedin/.test(src)) return "linkedin";
  if (/google|bing/.test(src)) return "google";
  if (/mailerlite|email|newsletter/.test(src) || med === "email") return "email";
  if (/gym|partner/.test(src)) return "partner_gym";
  return null;
}

// Black Friday 2026 ran to the end of 30 Nov (UK; GMT in November).
const BF_START = Date.parse("2026-11-27T00:00:00Z");
const BF_END = Date.parse("2026-12-01T00:00:00Z");

export function suggest(f: BuyerFacts, auto: Auto = buildAuto(f)): Suggested {
  const methods: MethodKey[] = [];
  if (auto.hasBooking || auto.hasHandover) methods.push("call");
  if (auto.setterMessages > 0) methods.push("whatsapp_setter");
  if (f.plan !== "PIF") methods.push("payment_plan");
  const paid = Date.parse(f.paidAt);
  if ((paid >= BF_START && paid < BF_END) || s(f.promoCode)) methods.push("promo");
  if (s(f.gymSlug)) methods.push("partner_gym");
  const src = sourceFromTouch(auto.firstTouch) ?? sourceFromTouch(auto.lastTouch);
  if (src === "youtube") methods.push("podcast");
  if (auto.intents.includes("career_planner")) methods.push("vsl_planner");
  return { source: src ?? (s(f.gymSlug) ? "partner_gym" : null), methods: [...new Set(methods)] };
}

export interface WinInput {
  source: SourceKey | null;
  barriers: BarrierKey[];
  methods: MethodKey[];
  turningPoint: string | null;
  notes: string | null;
  confirm: boolean;
}

/** Validates Callum's edit. Unknown tags are rejected, not dropped, so a typo can't vanish silently. */
export function validateWinInput(raw: unknown): { ok: true; value: WinInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Missing details." };
  const r = raw as Record<string, unknown>;
  const source = r.source == null || r.source === "" ? null : String(r.source);
  if (source !== null && !SOURCE_KEYS.has(source)) return { ok: false, error: "Unknown source." };
  const list = (x: unknown, keys: Set<string>, what: string): string[] | string => {
    const arr = Array.isArray(x) ? x.map(String) : [];
    const bad = arr.find((k) => !keys.has(k));
    return bad ? `Unknown ${what}: ${bad}` : [...new Set(arr)];
  };
  const barriers = list(r.barriers, BARRIER_KEYS, "barrier");
  if (typeof barriers === "string") return { ok: false, error: barriers };
  const methods = list(r.methods, METHOD_KEYS, "method");
  if (typeof methods === "string") return { ok: false, error: methods };
  const text = (x: unknown, max: number) => {
    const t = typeof x === "string" ? x.trim() : "";
    return t ? t.slice(0, max) : null;
  };
  return {
    ok: true,
    value: {
      source: source as SourceKey | null,
      barriers: barriers as BarrierKey[],
      methods: methods as MethodKey[],
      turningPoint: text(r.turningPoint, 300),
      notes: text(r.notes, 2000),
      confirm: r.confirm === true,
    },
  };
}

export interface WinRow {
  source: string | null;
  barriers: string[];
  methods: string[];
  confirmed_at: string | null;
  amount_pence: number;
}

export interface Tallies {
  confirmed: number;
  unconfirmed: number;
  revenuePence: number; // confirmed only
  sources: { key: string; label: string; count: number }[];
  barriers: { key: string; label: string; count: number }[];
  methods: { key: string; label: string; count: number }[];
}

/** Totals over CONFIRMED wins only: an unconfirmed row is a guess and must not move the numbers. */
export function tally(rows: WinRow[]): Tallies {
  const done = rows.filter((r) => r.confirmed_at);
  const count = (list: readonly { key: string; label: string }[], pick: (r: WinRow) => string[]) =>
    list
      .map((x) => ({ key: x.key, label: x.label, count: done.filter((r) => pick(r).includes(x.key)).length }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count);
  return {
    confirmed: done.length,
    unconfirmed: rows.length - done.length,
    revenuePence: done.reduce((n, r) => n + (r.amount_pence ?? 0), 0),
    sources: count(SOURCES, (r) => (r.source ? [r.source] : [])),
    barriers: count(BARRIERS, (r) => r.barriers ?? []),
    methods: count(METHODS, (r) => r.methods ?? []),
  };
}
