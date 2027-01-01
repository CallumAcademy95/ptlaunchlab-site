// CRM Prime ring list: which recent Prime leads Callum may contact, how, and
// whether anyone has. Pure: no env, no DB, so node --test loads it directly.
// Spec: docs/ring-list-spec.md (with the ChatGPT review changes at the end).
//
// Two rules matter more than the rest:
//  - Never offer a channel the lead did not agree to. A WhatsApp yes is not a
//    phone yes: "Ring now" is only for people with an open call hand-over
//    (they asked for a call, accepted an invite, or said yes to the ring ask).
//  - Fail closed. If any read the rules depend on failed, nobody gets a
//    contact action; everyone is listed under "Couldn't check".

export const RING_LIST_DAYS = 21;
export const RING_LIST_BANDS = ["prime"] as const;

export type Lane = "ring_now" | "done" | "message" | "email" | "no_permission" | "unchecked";

export interface PersonRow {
  id: string;
  kind: "person" | "site_only";
  name: string | null;
  phone: string | null;
  email: string | null;
  planner_band: string | null;
  setter_status: string | null;
  unsubscribed: boolean;
  created_at: string;
  site_lead_id: string | null;
  last_inbound_at: string | null;
}

/** leads.extra for a website enquiry: the band and the v2 per-channel choice (null = old form, no record). */
export interface SiteLeadFacts {
  band: string | null;
  contactConsent: { whatsapp: boolean; email: boolean } | null;
}

/** lead_identities for one consultation. */
export interface IdentityFacts {
  whatsapp: string | null; // consent_state: only "opted_in" / "opted_out" exist
  email: string | null;
}

export interface HandoverFacts {
  state: string;
  trigger: string;
  leadWords: string | null;
  dueAt: string | null;
}

export interface RingListInput {
  now: Date;
  people: PersonRow[];
  siteLeads: Map<string, SiteLeadFacts>;
  identities: Map<string, IdentityFacts>;
  openHandovers: Map<string, HandoverFacts>;
  /** Booking statuses keyed by consultation id and by lower-cased email (test bookings excluded by the reader). */
  bookingsByConsultation: Map<string, string[]>;
  bookingsByEmail: Map<string, string[]>;
  /** Last Callum (crm_owner) message per consultation. */
  ownerLastAt: Map<string, string>;
  ringAskSent: Set<string>;
  /** Names of reads that failed. Non-empty means no contact actions at all. */
  failedReads: string[];
}

export interface RingListEntry {
  id: string;
  kind: "person" | "site_only";
  name: string | null;
  phone: string | null;
  email: string | null;
  createdAt: string;
  ageHours: number;
  lane: Lane;
  /** Where Callum opens this person. */
  href: string;
  handover: HandoverFacts | null;
  ringAskSent: boolean;
  ownerLastAt: string | null;
  lastInboundAt: string | null;
  cancelledBooking: boolean;
  whatsappAllowed: boolean;
  emailAllowed: boolean;
  note: string | null;
}

export interface RingList {
  entries: RingListEntry[];
  byLane: Record<Lane, RingListEntry[]>;
  totals: { inWindow: number; withBooking: number; ownerMessaged: number; oldestMessageHours: number | null };
  failedReads: string[];
}

const HOUR = 3_600_000;
const OPEN_STATES = new Set(["booking", "needs_callum"]);

function bandOf(p: PersonRow, site: Map<string, SiteLeadFacts>): string | null {
  if (p.kind === "person") return p.planner_band;
  return p.site_lead_id ? site.get(p.site_lead_id)?.band ?? null : null;
}

function bookingsFor(p: PersonRow, inp: RingListInput): string[] {
  const out = [...(p.kind === "person" ? inp.bookingsByConsultation.get(p.id) ?? [] : [])];
  if (p.email) out.push(...(inp.bookingsByEmail.get(p.email.trim().toLowerCase()) ?? []));
  return out;
}

/** Consent, resolved once before lanes (review point 1). */
export function consentOf(p: PersonRow, inp: RingListInput): { whatsapp: boolean; email: boolean } {
  if (p.kind === "site_only") {
    const c = p.site_lead_id ? inp.siteLeads.get(p.site_lead_id)?.contactConsent ?? null : null;
    return c ? { whatsapp: c.whatsapp === true, email: c.email === true } : { whatsapp: false, email: false };
  }
  const id = inp.identities.get(p.id);
  if (!id) return { whatsapp: false, email: false };
  // Only an explicit opted_in counts; opted_out always wins (no "they wrote recently" exception).
  return { whatsapp: id.whatsapp === "opted_in", email: id.email === "opted_in" };
}

export function buildRingList(inp: RingListInput): RingList {
  const since = inp.now.getTime() - RING_LIST_DAYS * 24 * HOUR;
  const bands = new Set<string>(RING_LIST_BANDS);
  const blind = inp.failedReads.length > 0;
  const totals = { inWindow: 0, withBooking: 0, ownerMessaged: 0, oldestMessageHours: null as number | null };
  const entries: RingListEntry[] = [];

  for (const p of inp.people) {
    const created = Date.parse(p.created_at);
    if (!Number.isFinite(created) || created < since) continue;
    const band = bandOf(p, inp.siteLeads);
    if (!band || !bands.has(band)) continue;
    totals.inWindow++;

    const bookings = bookingsFor(p, inp);
    const hasCall = bookings.some((s) => s === "booked" || s === "done");
    if (hasCall) totals.withBooking++;
    const ownerLastAt = p.kind === "person" ? inp.ownerLastAt.get(p.id) ?? null : null;
    if (ownerLastAt) totals.ownerMessaged++;

    // Exclusions (counted above first, so the totals are before exclusions).
    if (hasCall || p.unsubscribed || p.setter_status === "closed") continue;

    const consent = consentOf(p, inp);
    const handover = p.kind === "person" ? inp.openHandovers.get(p.id) ?? null : null;
    const openHandover = handover && OPEN_STATES.has(handover.state) ? handover : null;

    let lane: Lane = "no_permission";
    let note: string | null = null;
    if (blind) { lane = "unchecked"; note = `Couldn't check: ${inp.failedReads.join(", ")}. No contact actions until it reads.`; }
    else if (openHandover) lane = "ring_now";
    else if (ownerLastAt) lane = "done";
    // A website-only lead is messaged from Callum's phone, so it needs a usable
    // mobile; a CRM person is messaged through their WhatsApp identity.
    const canWa = consent.whatsapp && (p.kind === "person" || waMeNumber(p.phone) !== null);
    const canEmail = consent.email && isRealEmail(p.email);
    if (blind) { /* set above */ }
    else if (openHandover || ownerLastAt) { /* set above */ }
    else if (canWa) lane = "message";
    else if (canEmail) lane = "email";
    else if (consent.whatsapp || consent.email) { lane = "no_permission"; note = "They OK'd contact, but there's no usable number or email on record."; }
    else { lane = "no_permission"; note = "No contact permission recorded. They can still book from their plan."; }

    const cancelledBooking = bookings.includes("cancelled");
    if (cancelledBooking && !note) note = "Cancelled a booked call.";

    entries.push({
      id: p.id, kind: p.kind, name: p.name,
      // Contact details only where an action is allowed.
      phone: lane === "ring_now" || lane === "message" ? p.phone : null,
      email: lane === "email" ? p.email : null,
      createdAt: p.created_at,
      ageHours: Math.floor((inp.now.getTime() - created) / HOUR),
      lane,
      href: p.kind === "person" ? `/admin/crm/${p.id}` : `/admin/site-leads/${p.site_lead_id ?? p.id}`,
      handover: openHandover,
      ringAskSent: p.kind === "person" && inp.ringAskSent.has(p.id),
      ownerLastAt,
      lastInboundAt: p.last_inbound_at,
      cancelledBooking,
      whatsappAllowed: !blind && canWa,
      emailAllowed: !blind && canEmail,
      note,
    });
  }

  const byLane: Record<Lane, RingListEntry[]> = { ring_now: [], done: [], message: [], email: [], no_permission: [], unchecked: [] };
  for (const e of entries) byLane[e.lane].push(e);
  const due = (e: RingListEntry) => Date.parse(e.handover?.dueAt ?? e.createdAt) || 0;
  byLane.ring_now.sort((a, b) => due(a) - due(b));
  for (const k of ["message", "email", "no_permission", "unchecked"] as const) byLane[k].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  byLane.done.sort((a, b) => Date.parse(b.ownerLastAt ?? "") - Date.parse(a.ownerLastAt ?? ""));
  totals.oldestMessageHours = byLane.message.length ? byLane.message[0].ageHours : null;
  return { entries, byLane, totals, failedReads: inp.failedReads };
}

/** An address, not a "whatsapp:<id>"-style placeholder (same test as crm.ts isRealEmail). */
export const isRealEmail = (v: unknown): v is string =>
  typeof v === "string" && !v.includes(":") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** A UK mobile as a wa.me number (digits, 44 prefix), or null. */
export function waMeNumber(phone: string | null): string | null {
  if (!phone) return null;
  let d = phone.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = `44${d.slice(1)}`;
  return /^447\d{9}$/.test(d) ? d : null;
}
