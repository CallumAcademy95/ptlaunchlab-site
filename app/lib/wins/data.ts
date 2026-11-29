// CRM Wins: reads and writes (server only, service role). Spec 2026-11-29-crm-wins-design.md.
//
// - Stripe is read-only here: paid checkout sessions, classified as course sales with the SAME
//   helpers the webhook uses (app/lib/courseSale.ts), so the two can never disagree.
// - A refresh upserts only the sale facts plus `auto`/`suggested`. Callum's fields (source, barriers,
//   methods, turning_point, notes, confirmed_at) are never in the upsert, so a refresh can't overwrite them.
import { getSupabaseAdmin } from "@/app/lib/supabase-admin";
import { isCourseSale, saleShape, type CourseSessionLike } from "@/app/lib/courseSale";
import { planKindForSale } from "@/app/lib/coursePlan";
import { buildAuto, suggest, type BuyerFacts, type WinInput } from "./core";

const SINCE = Date.parse("2026-01-01T00:00:00Z") / 1000;
const TABLE = "crm_wins";

export type StripeSessionLite = CourseSessionLike & {
  id: string;
  created: number;
  payment_status?: string;
  customer_email?: string | null;
  customer_details?: { email?: string | null; name?: string | null } | null;
};

export interface WinRecord {
  id: string;
  stripe_session_id: string;
  email: string;
  name: string | null;
  paid_at: string;
  amount_pence: number;
  plan: "PIF" | "deposit" | "monthly";
  auto: ReturnType<typeof buildAuto>;
  suggested: ReturnType<typeof suggest>;
  source: string | null;
  barriers: string[];
  methods: string[];
  turning_point: string | null;
  notes: string | null;
  confirmed_at: string | null;
}

async function stripeGet<T>(url: string): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
  const json = await res.json();
  if (!res.ok) throw new Error(`Stripe ${res.status}: ${json?.error?.message ?? "error"}`);
  return json as T;
}

/** Paid course sales since 1 Jan 2026, newest first. Pages through Stripe's 100-per-page limit. */
export async function paidCourseSessions(): Promise<StripeSessionLite[]> {
  const out: StripeSessionLite[] = [];
  let after: string | null = null;
  for (let page = 0; page < 50; page++) {
    const u = new URL("https://api.stripe.com/v1/checkout/sessions");
    u.searchParams.set("limit", "100");
    u.searchParams.set("status", "complete");
    u.searchParams.set("created[gte]", String(SINCE));
    if (after) u.searchParams.set("starting_after", after);
    const r = await stripeGet<{ data: StripeSessionLite[]; has_more: boolean }>(u.toString());
    out.push(...r.data);
    if (!r.has_more || r.data.length === 0) break;
    after = r.data[r.data.length - 1].id;
  }
  return out.filter((s) => s.payment_status === "paid" && isCourseSale(s));
}

const emailOf = (s: StripeSessionLite) => (s.customer_details?.email ?? s.customer_email ?? "").trim().toLowerCase();

function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

/** Everything the database knows about these emails, in a few bulk reads. */
async function factsByEmail(emails: string[]) {
  const db = getSupabaseAdmin();
  type Lead = { email: string; created_at: string; intent: string | null; utm: Record<string, unknown> | null; gym_slug: string | null };
  const leads: Lead[] = [];
  const cons: { id: string; email: string }[] = [];
  const books: { email: string; utm: Record<string, unknown> | null }[] = [];
  for (const part of chunk(emails, 50)) {
    const [l, c, b] = await Promise.all([
      db.from("leads").select("email,created_at,intent,utm,gym_slug").in("email", part).eq("is_test", false).order("created_at", { ascending: true }),
      db.from("consultations").select("id,email").in("email", part),
      db.from("crm_bookings").select("email,utm").in("email", part).eq("is_test", false),
    ]);
    if (l.error) throw new Error(`leads: ${l.error.message}`);
    if (c.error) throw new Error(`consultations: ${c.error.message}`);
    if (b.error) throw new Error(`crm_bookings: ${b.error.message}`);
    leads.push(...((l.data ?? []) as Lead[]));
    cons.push(...((c.data ?? []) as { id: string; email: string }[]));
    books.push(...((b.data ?? []) as { email: string; utm: Record<string, unknown> | null }[]));
  }
  const ids = cons.map((c) => c.id);
  const msgCount = new Map<string, number>();
  const handover = new Set<string>();
  for (const part of chunk(ids, 50)) {
    const [m, h] = await Promise.all([
      db.from("lead_messages").select("consultation_id").in("consultation_id", part).limit(5000),
      db.from("call_handovers").select("consultation_id").in("consultation_id", part),
    ]);
    if (m.error) throw new Error(`lead_messages: ${m.error.message}`);
    if (h.error) throw new Error(`call_handovers: ${h.error.message}`);
    for (const r of (m.data ?? []) as { consultation_id: string }[]) msgCount.set(r.consultation_id, (msgCount.get(r.consultation_id) ?? 0) + 1);
    for (const r of (h.data ?? []) as { consultation_id: string }[]) handover.add(r.consultation_id);
  }
  const lc = (x: string | null | undefined) => (x ?? "").toLowerCase();
  return (email: string) => {
    const myLeads = leads.filter((l) => lc(l.email) === email);
    const myCons = cons.filter((c) => lc(c.email) === email);
    const myBooks = books.filter((b) => lc(b.email) === email);
    const tagged = myLeads.find((l) => l.utm && Object.keys(l.utm).length > 0)?.utm ?? myBooks.find((b) => b.utm && Object.keys(b.utm).length > 0)?.utm ?? null;
    return {
      leadCreatedAt: myLeads[0]?.created_at ?? null,
      utm: tagged,
      gymSlug: myLeads.find((l) => l.gym_slug)?.gym_slug ?? null,
      intents: myLeads.map((l) => l.intent).filter((x): x is string => !!x),
      hasBooking: myBooks.length > 0,
      hasHandover: myCons.some((c) => handover.has(c.id)),
      setterMessages: myCons.reduce((n, c) => n + (msgCount.get(c.id) ?? 0), 0),
    };
  };
}

function saleRow(s: StripeSessionLite, facts: Omit<BuyerFacts, "paidAt" | "plan" | "promoCode">) {
  const paidAt = new Date(s.created * 1000).toISOString();
  const plan = planKindForSale(saleShape(s));
  const meta = s.metadata ?? {};
  const f: BuyerFacts = {
    ...facts,
    paidAt,
    plan,
    promoCode: meta.promo_code ?? meta.promo ?? null,
    gymSlug: facts.gymSlug ?? meta.gym_slug ?? meta.gym ?? null,
  };
  const auto = buildAuto(f);
  return {
    stripe_session_id: s.id,
    email: emailOf(s),
    name: s.customer_details?.name ?? null,
    paid_at: paidAt,
    amount_pence: s.amount_total ?? 0,
    plan,
    auto,
    suggested: suggest(f, auto),
  };
}

/** Pull paid course sales from Stripe and refresh crm_wins. Never touches Callum's fields. */
export async function syncWins(): Promise<{ sales: number; added: number }> {
  const sessions = (await paidCourseSessions()).filter((s) => emailOf(s));
  const db = getSupabaseAdmin();
  const before = await db.from(TABLE).select("stripe_session_id");
  if (before.error) throw new Error(`crm_wins: ${before.error.message}`);
  const known = new Set(((before.data ?? []) as { stripe_session_id: string }[]).map((r) => r.stripe_session_id));
  const factsFor = await factsByEmail([...new Set(sessions.map(emailOf))]);
  const rows = sessions.map((s) => saleRow(s, factsFor(emailOf(s))));
  for (const part of chunk(rows, 100)) {
    const { error } = await db.from(TABLE).upsert(part, { onConflict: "stripe_session_id" });
    if (error) throw new Error(`crm_wins upsert: ${error.message}`);
  }
  return { sales: rows.length, added: rows.filter((r) => !known.has(r.stripe_session_id)).length };
}

/** Webhook path: record one new course sale. Best effort; the caller must not fail the webhook on error. */
export async function recordWinFromSession(s: StripeSessionLite): Promise<void> {
  if (s.payment_status !== "paid" || !isCourseSale(s) || !emailOf(s)) return;
  const factsFor = await factsByEmail([emailOf(s)]);
  const { error } = await getSupabaseAdmin().from(TABLE).upsert([saleRow(s, factsFor(emailOf(s)))], { onConflict: "stripe_session_id" });
  if (error) throw new Error(`crm_wins upsert: ${error.message}`);
}

export async function loadWins(): Promise<{ wins: WinRecord[]; problem: string | null }> {
  const { data, error } = await getSupabaseAdmin().from(TABLE).select("*").order("paid_at", { ascending: false }).limit(2000);
  if (error) return { wins: [], problem: error.message };
  return { wins: (data ?? []) as WinRecord[], problem: null };
}

export async function loadWinsForEmail(email: string | null | undefined): Promise<WinRecord[]> {
  const e = (email ?? "").trim().toLowerCase();
  if (!e) return [];
  const { data, error } = await getSupabaseAdmin().from(TABLE).select("*").eq("email", e).order("paid_at", { ascending: false });
  if (error) return [];
  return (data ?? []) as WinRecord[];
}

export async function saveWin(id: string, input: WinInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const patch: Record<string, unknown> = {
    source: input.source,
    barriers: input.barriers,
    methods: input.methods,
    turning_point: input.turningPoint,
    notes: input.notes,
  };
  if (input.confirm) patch.confirmed_at = new Date().toISOString();
  const { data, error } = await getSupabaseAdmin().from(TABLE).update(patch).eq("id", id).select("id").maybeSingle();
  if (error) return { ok: false, error: error.message };
  if (!data) return { ok: false, error: "That buyer wasn't found." };
  return { ok: true };
}
