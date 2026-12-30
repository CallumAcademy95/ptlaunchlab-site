// Website leads: saved FIRST, then everything else.
//
// processLead() is pure apart from its injected deps so the order of
// operations is unit-tested: validate → insert → respond → after-steps.
// Nothing after the insert can lose the lead or block the response.
// No `@/` imports so node --test can load it.
import { validateAnyPhone } from "./security/phone.ts";
import { withCleanStage } from "./leadStage.ts";

export const LEAD_INTENTS = ["call", "prospectus", "quiz", "career_planner", "gym_callback", "whatsapp", "live", "salary", "checkout_start", "contact", "gym_partnership"] as const;
export type LeadIntent = (typeof LEAD_INTENTS)[number];

/**
 * Intents that call notifySetter. contact/prospectus/quiz since 11 Oct 2026;
 * `call` from 20 Nov 2026 for the setter's WhatsApp opener (Leads Central
 * ignores call leads unless its WEBSITE_WA_OPENER flag is on). Zapier for
 * `call` is unchanged.
 */
export const SETTER_INTENTS: ReadonlySet<LeadIntent> = new Set<LeadIntent>(["contact", "prospectus", "quiz", "call"]);
export function setterSourceFor(intent: LeadIntent): string { return intent; }

/** Intents whose setter payload carries the WhatsApp fields (phone, form source, question, consent marker). */
export const SETTER_WA_INTENTS: ReadonlySet<LeadIntent> = new Set<LeadIntent>(["call", "prospectus", "quiz", "contact"]);

export type SetterPayload = {
  name: string; email: string; message?: string; source: string;
  phone?: string; intent?: LeadIntent; lead_source?: string; question?: string; wa_consent_copy?: string;
};

/**
 * What notifySetter receives. `source` stays the intent (the setter's first-touch
 * email is worded from it); the form's own source goes in `lead_source`.
 * wa_consent_copy is passed only when the form sent a well-formed marker.
 */
export function setterPayloadFor(lead: CleanLead): SetterPayload {
  const base: SetterPayload = {
    name: lead.name, email: lead.email,
    // /api/contact always sent `message` (it was required there); the others never did.
    ...(lead.intent === "contact" ? { message: lead.question ?? "" } : {}),
    source: setterSourceFor(lead.intent),
  };
  if (!SETTER_WA_INTENTS.has(lead.intent)) return base;
  const marker = lead.extra.wa_consent_copy;
  return {
    ...base,
    ...(lead.phone ? { phone: lead.phone } : {}),
    intent: lead.intent,
    lead_source: lead.source,
    ...(lead.question ? { question: lead.question } : {}),
    ...(typeof marker === "string" && /^\d{4}-\d{2}-\d{2}$/.test(marker) ? { wa_consent_copy: marker } : {}),
  };
}

export const INTENT_LABEL: Record<LeadIntent, string> = {
  call: "Book a call", prospectus: "Prospectus", quiz: "Quiz", career_planner: "Career planner",
  gym_callback: "Gym page callback", whatsapp: "WhatsApp enquiry", live: "Live session",
  salary: "Salary calculator", checkout_start: "Started checkout", contact: "Contact form",
  gym_partnership: "Gym partnership",
};

export type CleanLead = {
  name: string; phone: string | null; email: string; question: string | null;
  intent: LeadIntent; source: string; pagePath: string | null; gymSlug: string | null;
  extra: Record<string, unknown>; utm: Record<string, unknown>; referrer: string | null;
  isTest: boolean; isSpam: boolean;
};

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** UK number → digits with a leading 0 (07…, 01…, 02…, 03…), or null. */
export function normaliseUkPhone(raw: string): string | null {
  // Drop a "(0)" that follows the country code: "+44 (0)7700…", "0044 (0) 7700…".
  const s = raw.trim().replace(/^(\+44|0044|44)\s*\(0\)\s*/, "$1");
  let d = s.replace(/[^\d+]/g, "");
  if (d.startsWith("+44")) d = "0" + d.slice(3);
  else if (d.startsWith("0044")) d = "0" + d.slice(4);
  else if (d.startsWith("44") && d.length === 12) d = "0" + d.slice(2);
  // Mobiles are exactly 11 digits; landlines (01, 02, 03…) are 10 or 11.
  if (/^07/.test(d)) return /^07\d{9}$/.test(d) ? d : null;
  return /^0[1-36]\d{8,9}$/.test(d) ? d : null;
}

/** Largest `extra` / `utm` we store, measured as JSON. Bigger is replaced, never rejected. */
export const JSON_FIELD_MAX = 8 * 1024;
export function capJson(o: Record<string, unknown>): Record<string, unknown> {
  try {
    return JSON.stringify(o).length > JSON_FIELD_MAX ? { truncated: true } : o;
  } catch {
    return { truncated: true };
  }
}

/**
 * Phone for gym_partnership, which (as /api/gym-partnership did) takes any
 * valid number: UK numbers in the national 0… form like every other lead,
 * anything else as validateAnyPhone's +… form.
 */
function partnerPhone(raw: string): string | null {
  const uk = normaliseUkPhone(raw);
  if (uk) return uk;
  const any = validateAnyPhone(raw);
  return any.ok ? any.normalised : null;
}

export function validateLead(raw: unknown): { ok: true; lead: CleanLead } | { ok: false; field: string; message: string } {
  const r = obj(raw);
  const intent = str(r.intent, 40) as LeadIntent;
  if (!(LEAD_INTENTS as readonly string[]).includes(intent)) return { ok: false, field: "intent", message: "Unknown form." };
  const name = str(r.name, 120).replace(/\s+/g, " ");
  if (!name) return { ok: false, field: "name", message: "Enter your name." };
  const email = str(r.email, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, field: "email", message: "Enter a valid email address." };
  const phoneRaw = str(r.phone, 40);
  const partner = intent === "gym_partnership";
  const phone = phoneRaw ? (partner ? partnerPhone(phoneRaw) : normaliseUkPhone(phoneRaw)) : null;
  const phoneMsg = partner ? "Enter a valid phone number." : "Enter a UK phone number.";
  if (intent !== "checkout_start" && !phone) return { ok: false, field: "phone", message: phoneMsg };
  if (intent === "checkout_start" && phoneRaw && !phone) return { ok: false, field: "phone", message: phoneMsg };
  const extra = withCleanStage(obj(r.extra));
  // /api/gym-partnership required the gym's name (gymPartnershipSchema, min 2).
  if (partner && str(extra.gymName, 200).length < 2) return { ok: false, field: "gymName", message: "Enter your gym's name." };
  const source = str(r.source, 80) || intent;
  return {
    ok: true,
    lead: {
      name, phone, email,
      question: str(r.question, 1000) || null,
      intent, source,
      pagePath: str(r.pagePath, 300) || null,
      gymSlug: str(r.gymSlug, 60) || null,
      extra: capJson(extra), utm: capJson(obj(r.utm)),
      referrer: str(r.referrer, 500) || null,
      isTest: name.startsWith("TEST "),
      isSpam: str(r.honeypot, 200) !== "",
    },
  };
}

export type LeadRow = {
  name: string; phone: string | null; email: string; question: string | null; intent: string; source: string;
  page_path: string | null; gym_slug: string | null; extra: Record<string, unknown>; utm: Record<string, unknown>;
  referrer: string | null; event_id: string; is_test: boolean; is_spam: boolean;
};
export type StepStatus = "ok" | "skipped" | string;

/** The `leads` row for a validated lead. Shared by processLead and the routes that insert directly. */
export function leadRowFrom(lead: CleanLead, eventId: string): LeadRow {
  return {
    name: lead.name, phone: lead.phone, email: lead.email, question: lead.question, intent: lead.intent,
    source: lead.source, page_path: lead.pagePath, gym_slug: lead.gymSlug, extra: lead.extra, utm: lead.utm,
    referrer: lead.referrer, event_id: eventId, is_test: lead.isTest, is_spam: lead.isSpam,
  };
}

type PushPayload = { title: string; body?: string; url?: string; tag?: string };

/** The owner alert when a lead could not be saved. */
export function notSavedPush(lead: CleanLead, eventId: string): PushPayload {
  return {
    title: `NOT SAVED — lead: ${lead.name}`,
    body: `${lead.phone ?? "no phone"} · ${lead.email} · ${INTENT_LABEL[lead.intent]} · ${lead.pagePath ?? ""}`,
    url: "/admin/site-leads",
    tag: `lead-unsaved-${eventId}`,
  };
}

/** The owner alert for a saved lead. */
export function newLeadPush(lead: CleanLead, id: string): PushPayload {
  return {
    title: `New lead: ${lead.name}`,
    body: `${lead.phone ?? "no phone"} · ${INTENT_LABEL[lead.intent]} · ${lead.pagePath ?? lead.source}`,
    url: `/admin/site-leads/${id}`,
    tag: `lead-${id}`,
  };
}

/** push_status value from a sendOwnerPush result. Every no-device case starts "failed: no device". */
export function pushStatus(r: { sent: number; removed?: number; failed?: number; disabled?: boolean; error?: string }): StepStatus {
  if (r.error) return `failed: ${r.error}`;
  if (r.sent > 0) return "ok";
  if (r.disabled) return "failed: push disabled (VAPID keys not set)";
  const failed = r.failed ?? 0, removed = r.removed ?? 0;
  if (failed > 0) return `failed: all ${failed + removed} devices failed`;
  if (removed > 0) return `failed: no device (${removed} expired, removed)`;
  return "failed: no device subscribed";
}

/** Admin badge colour for a push_status value ("ok", "skipped", "failed: <reason>"). */
export function pushTone(s: string | null): "green" | "red" | "neutral" {
  return s === "ok" ? "green" : s?.startsWith("failed") ? "red" : "neutral";
}

/**
 * Resolve `p`, or `{ error }` after `ms`. Used where a save must never hold up
 * the visitor (checkout start). The underlying promise is not cancelled.
 */
export async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | { error: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ error: string }>((resolve) => { timer = setTimeout(() => resolve({ error: `timeout after ${ms} ms` }), ms); });
  try {
    return await Promise.race([p.catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) })), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export interface LeadDeps {
  insert(row: LeadRow): Promise<{ id: string } | { error: string }>;
  update(id: string, patch: Record<string, unknown>): Promise<void>;
  push(payload: { title: string; body?: string; url?: string; tag?: string }): Promise<{ sent: number; removed?: number; failed?: number; disabled?: boolean; error?: string }>;
  setter(lead: SetterPayload): Promise<void>;
  zapier(intent: LeadIntent, lead: CleanLead & { id: string }): Promise<StepStatus>;
  mailerlite(intent: LeadIntent, lead: CleanLead & { id: string }): Promise<StepStatus>;
  capi(intent: LeadIntent, lead: CleanLead & { id: string }, eventId: string): Promise<StepStatus>;
  newEventId(): string;
  /**
   * Today's bot/junk gates (sec nonce + time-trap, junk names, disposable/role
   * emails). A reason flags the lead as spam: it is still saved, but nothing
   * external runs. Optional so tests and direct callers can omit it.
   */
  spamCheck?(raw: unknown): string | null;
}

export type LeadResult =
  | { status: 200; body: { ok: true; id: string; eventId: string; track: boolean }; after: () => Promise<void> }
  | { status: 400 | 500; body: { ok: false; field?: string; message: string }; after?: () => Promise<void> };

const failed = (e: unknown) => `failed: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300);

export async function processLead(raw: unknown, deps: LeadDeps): Promise<LeadResult> {
  const v = validateLead(raw);
  if (!v.ok) return { status: 400, body: { ok: false, field: v.field, message: v.message } };
  const lead = v.lead;
  if (!lead.isSpam && deps.spamCheck) {
    let reason: string | null = null;
    try { reason = deps.spamCheck(raw); } catch (e) { console.error("[lead] spam check threw", e); }
    if (reason) { lead.isSpam = true; lead.extra = { ...lead.extra, spamReason: reason }; }
  } else if (lead.isSpam) {
    lead.extra = { ...lead.extra, spamReason: "honeypot" };
  }
  const eventId = deps.newEventId();

  let inserted: { id: string } | { error: string };
  try {
    inserted = await deps.insert(leadRowFrom(lead, eventId));
  } catch (e) {
    inserted = { error: failed(e) };
  }

  if ("error" in inserted) {
    console.error("[lead] insert failed", inserted.error);
    if (!lead.isSpam) {
      try {
        await deps.push(notSavedPush(lead, eventId));
      } catch (e) { console.error("[lead] push after failed insert also failed", e); }
    }
    return { status: 500, body: { ok: false, message: "Something went wrong. Call us on 01977 285014 or try again." } };
  }

  const id = inserted.id;
  const full = { ...lead, id };
  const after = async () => {
    const step = async (col: string, fn: () => Promise<StepStatus>) => {
      let status: StepStatus;
      try { status = await fn(); } catch (e) { status = failed(e); }
      try { await deps.update(id, { [col]: status }); } catch (e) { console.error(`[lead] ${col} status write failed`, e); }
    };
    await step("push_status", async () => {
      if (lead.isSpam || lead.isTest) return "skipped";
      return pushStatus(await deps.push(newLeadPush(lead, id)));
    });
    if (lead.isSpam) return;
    // TEST leads are saved and pushed-skipped, and never reach external systems.
    await step("setter_status", async () => {
      if (lead.isTest || !SETTER_INTENTS.has(lead.intent)) return "skipped";
      await deps.setter(setterPayloadFor(lead));
      return "ok";
    });
    await step("zapier_status", async () => (lead.isTest ? "skipped" : deps.zapier(lead.intent, full)));
    await step("mailerlite_status", async () => (lead.isTest ? "skipped" : deps.mailerlite(lead.intent, full)));
    await step("capi_status", async () => (lead.isTest ? "skipped" : deps.capi(lead.intent, full, eventId)));
  };
  // track: false tells the browser not to fire the Pixel Lead for TEST or spam rows.
  return { status: 200, body: { ok: true, id, eventId, track: !lead.isSpam && !lead.isTest }, after };
}
