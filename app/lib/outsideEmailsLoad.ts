// The reads behind the CRM drawer's "Emails outside the setter" card. Each one
// fails soft (a short timeout, then "could not be read"), so a slow Resend or
// MailerLite never holds up the drawer. Rules: app/lib/outsideEmails.ts.
import "server-only";
import type { getSupabaseAdmin } from "./supabase-admin";
import type { MailerLiteState, SiteLeadEmailRow } from "./outsideEmails";

const TIMEOUT_MS = 3_000;
/** Plan emails whose delivery is read live; older ones show their recorded status. */
const RESEND_READS = 5;

/** The person's website enquiries, newest first. Emails are matched exactly, as stored or lowercased. */
export async function loadSiteLeadEmails(
  client: ReturnType<typeof getSupabaseAdmin>,
  email: string | null,
): Promise<{ rows: SiteLeadEmailRow[]; problem: string | null }> {
  const e = email?.trim();
  if (!e || e.startsWith("whatsapp:") || e.startsWith("instagram:")) return { rows: [], problem: null };
  const { data, error } = await client
    .from("leads")
    .select("id, created_at, intent, plan_email_status, plan_email_id, plan_email_at")
    .in("email", [...new Set([e, e.toLowerCase()])])
    // Only planner enquiries send a plan email: filter before the limit, so newer
    // enquiries of other kinds can't push them out.
    .eq("intent", "career_planner")
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) return { rows: [], problem: `site emails: ${error.message}` };
  return { rows: (data ?? []) as SiteLeadEmailRow[], problem: null };
}

/** Resend last_event for each id; an id that could not be read is left out. */
export async function loadResendEvents(ids: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  const key = process.env.RESEND_API_KEY;
  if (!key) return out;
  await Promise.all(
    ids.slice(0, RESEND_READS).map(async (id) => {
      try {
        const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: "no-store",
        });
        if (!res.ok) return;
        const j = (await res.json()) as { last_event?: unknown };
        out.set(id, typeof j.last_event === "string" ? j.last_event : null);
      } catch {
        // Left out: the card says delivery was not checked.
      }
    }),
  );
  return out;
}

export async function loadMailerLite(email: string | null): Promise<MailerLiteState> {
  const token = process.env.MAILERLITE_TOKEN;
  if (!token) return { kind: "not_configured" };
  const e = email?.trim().toLowerCase();
  // No usable address: nothing was looked up, so say nothing rather than "Not in MailerLite".
  if (!e || e.startsWith("whatsapp:") || e.startsWith("instagram:")) return { kind: "no_email" };
  try {
    const res = await fetch(`https://connect.mailerlite.com/api/subscribers/${encodeURIComponent(e)}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.status === 404) return { kind: "absent" };
    if (!res.ok) return { kind: "unreadable" };
    const j = (await res.json()) as { data?: Record<string, unknown> };
    const d = j.data ?? {};
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
    const groups = Array.isArray(d.groups)
      ? (d.groups as { name?: unknown }[]).map((g) => (typeof g.name === "string" ? g.name : "")).filter(Boolean)
      : [];
    return {
      kind: "found",
      status: typeof d.status === "string" ? d.status : "unknown",
      groups,
      sent: num(d.sent),
      opens: num(d.opens_count),
      clicks: num(d.clicks_count),
    };
  } catch {
    return { kind: "unreadable" };
  }
}
