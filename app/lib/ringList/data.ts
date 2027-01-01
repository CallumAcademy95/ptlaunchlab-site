import "server-only";
import { getSupabaseAdmin } from "@/app/lib/supabase-admin";
import {
  buildRingList, RING_LIST_DAYS,
  type RingList, type PersonRow, type SiteLeadFacts, type IdentityFacts, type HandoverFacts,
} from "./core";

// Reads for the CRM Prime ring list. Service role, server only, read-only.
// Any read that fails is named in failedReads, and buildRingList then shows no
// contact actions at all (fail closed, spec review point 2).

type Db = ReturnType<typeof getSupabaseAdmin>;
const CHUNK = 100;
const PAGE = 1000;

const chunks = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / CHUNK) }, (_, i) => xs.slice(i * CHUNK, i * CHUNK + CHUNK));
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);

async function readPeople(db: Db, sinceIso: string): Promise<PersonRow[]> {
  const rows: Record<string, unknown>[] = [];
  for (let page = 0; page < 20; page++) {
    const { data, error } = await db.from("crm_people")
      .select("id, kind, name, email, phone, planner_band, setter_status, unsubscribed, created_at, site_lead_id, last_inbound_at")
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: true }).order("id", { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if ((data ?? []).length < PAGE) break;
  }
  return rows.flatMap((r) => {
    const id = str(r.id);
    const created = str(r.created_at);
    if (!id || !created) return [];
    return [{
      id, kind: r.kind === "site_only" ? "site_only" : "person",
      name: str(r.name), phone: str(r.phone), email: str(r.email),
      planner_band: str(r.planner_band), setter_status: str(r.setter_status),
      unsubscribed: r.unsubscribed === true, created_at: created,
      site_lead_id: str(r.site_lead_id), last_inbound_at: str(r.last_inbound_at),
    } satisfies PersonRow];
  });
}

/** leads.extra.contactConsent as saved by the site (planReview.consentRecord): { whatsapp: {text,at}|null, email: {text,at}|null }. */
export function siteFactsFromExtra(extra: unknown): SiteLeadFacts {
  const x = (extra && typeof extra === "object" ? extra : {}) as Record<string, unknown>;
  const cc = x.contactConsent && typeof x.contactConsent === "object" ? (x.contactConsent as Record<string, unknown>) : null;
  const yes = (v: unknown) => !!v && typeof v === "object" && typeof (v as { at?: unknown }).at === "string";
  return { band: str(x.band), contactConsent: cc ? { whatsapp: yes(cc.whatsapp), email: yes(cc.email) } : null };
}

export async function loadRingList(now = new Date()): Promise<RingList & { problem: string | null }> {
  let db: Db;
  try { db = getSupabaseAdmin(); } catch (e) {
    return { ...buildRingList(empty(now, ["database"])), problem: e instanceof Error ? e.message : "Supabase is not configured." };
  }
  const since = new Date(now.getTime() - RING_LIST_DAYS * 86_400_000).toISOString();
  let people: PersonRow[];
  try { people = await readPeople(db, since); } catch (e) {
    return { ...buildRingList(empty(now, ["people"])), problem: e instanceof Error ? e.message : "Could not read the CRM." };
  }

  const failed: string[] = [];
  const personIds = people.filter((p) => p.kind === "person").map((p) => p.id);
  const siteIds = people.filter((p) => p.kind === "site_only" && p.site_lead_id).map((p) => p.site_lead_id!);
  // Both as typed and lower-cased: .in() is case-sensitive, and bookings store the email as typed.
  const emails = [...new Set(people.flatMap((p) => (p.email ? [p.email.trim(), p.email.trim().toLowerCase()] : [])))];

  const siteLeads = new Map<string, SiteLeadFacts>();
  const identities = new Map<string, IdentityFacts>();
  const openHandovers = new Map<string, HandoverFacts>();
  const bookingsByConsultation = new Map<string, string[]>();
  const bookingsByEmail = new Map<string, string[]>();
  const ownerLastAt = new Map<string, string>();
  const ringAskSent = new Set<string>();
  const push = (m: Map<string, string[]>, k: string, v: string) => m.set(k, [...(m.get(k) ?? []), v]);

  const run = async (name: string, fn: () => Promise<void>) => {
    try { await fn(); } catch (e) { console.error(`[ring-list] ${name} read failed`, e instanceof Error ? e.message : e); failed.push(name); }
  };
  const ok = <T,>(res: { data: T | null; error: { message: string } | null }): T => {
    if (res.error) throw new Error(res.error.message);
    return (res.data ?? ([] as unknown as T));
  };

  await Promise.all([
    run("website enquiries", async () => {
      for (const ids of chunks(siteIds)) {
        for (const r of ok(await db.from("leads").select("id, extra").in("id", ids)) as { id: string; extra: unknown }[]) {
          siteLeads.set(r.id, siteFactsFromExtra(r.extra));
        }
      }
    }),
    run("consent", async () => {
      for (const ids of chunks(personIds)) {
        const rows = ok(await db.from("lead_identities").select("consultation_id, channel, consent_state, created_at").in("consultation_id", ids)) as
          { consultation_id: string; channel: string; consent_state: string | null; created_at: string | null }[];
        // Oldest first, so the newest identity per channel wins (as pickReplyIdentity does).
        rows.sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")));
        for (const r of rows) {
          const cur = identities.get(r.consultation_id) ?? { whatsapp: null, email: null };
          if (r.channel === "whatsapp") cur.whatsapp = r.consent_state;
          if (r.channel === "email") cur.email = r.consent_state;
          identities.set(r.consultation_id, cur);
        }
      }
    }),
    run("call hand-overs", async () => {
      for (const ids of chunks(personIds)) {
        const rows = ok(await db.from("call_handovers").select("consultation_id, state, trigger, lead_words, due_at, opened_at")
          .in("consultation_id", ids).in("state", ["booking", "needs_callum"]).order("opened_at", { ascending: true })) as
          { consultation_id: string; state: string; trigger: string; lead_words: string | null; due_at: string | null }[];
        for (const r of rows) openHandovers.set(r.consultation_id, { state: r.state, trigger: r.trigger, leadWords: r.lead_words, dueAt: r.due_at });
      }
    }),
    run("bookings", async () => {
      for (const ids of chunks(personIds)) {
        for (const r of ok(await db.from("crm_bookings").select("consultation_id, status").in("consultation_id", ids).eq("is_test", false)) as { consultation_id: string; status: string }[]) {
          push(bookingsByConsultation, r.consultation_id, r.status);
        }
      }
      for (const es of chunks(emails)) {
        // Booking emails are stored as typed; compare lower-cased on our side.
        for (const r of ok(await db.from("crm_bookings").select("email, status").in("email", es).eq("is_test", false)) as { email: string | null; status: string }[]) {
          if (r.email) push(bookingsByEmail, r.email.trim().toLowerCase(), r.status);
        }
      }
    }),
    run("messages", async () => {
      for (const ids of chunks(personIds)) {
        const rows = ok(await db.from("lead_messages").select("consultation_id, created_at, meta")
          .in("consultation_id", ids).eq("direction", "outbound").in("meta->>via", ["crm_owner", "planner_ring_ask"])
          .order("created_at", { ascending: true })) as { consultation_id: string; created_at: string; meta: { via?: string } | null }[];
        for (const r of rows) {
          if (r.meta?.via === "crm_owner") ownerLastAt.set(r.consultation_id, r.created_at);
          if (r.meta?.via === "planner_ring_ask") ringAskSent.add(r.consultation_id);
        }
      }
    }),
  ]);

  const list = buildRingList({ now, people, siteLeads, identities, openHandovers, bookingsByConsultation, bookingsByEmail, ownerLastAt, ringAskSent, failedReads: failed });
  return { ...list, problem: null };
}

function empty(now: Date, failedReads: string[]) {
  return {
    now, people: [], siteLeads: new Map(), identities: new Map(), openHandovers: new Map(),
    bookingsByConsultation: new Map(), bookingsByEmail: new Map(), ownerLastAt: new Map(), ringAskSent: new Set<string>(), failedReads,
  };
}
