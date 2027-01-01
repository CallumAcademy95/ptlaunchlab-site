// Emails a lead gets from outside the setter: the Career Plan email the site
// sends (Resend) and the MailerLite nurture. Neither writes to lead_messages,
// so without this the CRM drawer says "No messages recorded" for a lead who
// has in fact been emailed. Pure rules here; the reads are in
// app/lib/outsideEmailsLoad.ts.

export type Tone = "neutral" | "green" | "amber" | "red";

export interface PlanEmailRecord {
  /** "ok", "skipped: <why>" or "failed: <why>". */
  status: string;
  id: string | null;
  at: string;
}

const cut = (s: string) => s.slice(0, 200);

/**
 * The plan email's send result as the leads row records it. Resend's SDK
 * returns { data, error } and does not throw on an API error, so an error
 * there is a failure; so is a result with no id, since nothing then shows the
 * email was accepted.
 */
export function planEmailRecord(
  result: { data?: { id?: string | null } | null; error?: { message?: string | null; name?: string } | null } | null,
  thrown: unknown,
  nowIso: string,
): PlanEmailRecord {
  if (thrown !== undefined) return { status: cut(`failed: ${thrown instanceof Error ? thrown.message : String(thrown)}`), id: null, at: nowIso };
  if (result?.error) return { status: cut(`failed: ${result.error.message ?? "unknown error"}`), id: null, at: nowIso };
  const id = result?.data?.id;
  if (typeof id === "string" && id) return { status: "ok", id, at: nowIso };
  return { status: "failed: no email id returned", id: null, at: nowIso };
}

export interface StatusLabel {
  label: string;
  tone: Tone;
}

const EVENT: Record<string, StatusLabel> = {
  delivered: { label: "Delivered", tone: "green" },
  opened: { label: "Opened", tone: "green" },
  clicked: { label: "Clicked a link", tone: "green" },
  sent: { label: "Sent, not yet delivered", tone: "amber" },
  queued: { label: "Queued", tone: "amber" },
  scheduled: { label: "Scheduled", tone: "amber" },
  delivery_delayed: { label: "Delivery delayed", tone: "amber" },
  bounced: { label: "Bounced", tone: "red" },
  complained: { label: "Marked as spam", tone: "red" },
  // Resend drops mail to a suppressed address and still reports the send accepted.
  suppressed: { label: "Not delivered: address suppressed", tone: "red" },
  failed: { label: "Failed", tone: "red" },
  canceled: { label: "Cancelled", tone: "red" },
};

/** Resend's last_event as a label. null = the delivery read failed or wasn't made. */
export function resendEventLabel(event: string | null): StatusLabel {
  if (!event) return { label: "Accepted, delivery not checked", tone: "neutral" };
  return EVENT[event] ?? { label: event, tone: "neutral" };
}

export interface SiteLeadEmailRow {
  id: string;
  created_at: string;
  intent: string | null;
  plan_email_status: string | null;
  plan_email_id: string | null;
  plan_email_at: string | null;
}

export interface OutsideEmailItem {
  leadId: string;
  what: string;
  at: string;
  status: StatusLabel;
}

/**
 * One item per Career Planner enquiry (each sends a plan email), newest first.
 * events: Resend last_event by email id, for the ids that were read.
 */
export function outsideEmailItems(rows: SiteLeadEmailRow[], events: Map<string, string | null>): OutsideEmailItem[] {
  return rows
    .filter((r) => r.intent === "career_planner")
    .map((r) => {
      const s = r.plan_email_status;
      let status: StatusLabel;
      if (!s) status = { label: "Not recorded", tone: "neutral" };
      else if (s === "ok") status = resendEventLabel(r.plan_email_id ? (events.get(r.plan_email_id) ?? null) : null);
      else if (s.startsWith("skipped")) status = { label: `Not sent${s.slice("skipped".length)}`, tone: "amber" };
      else status = { label: `Send ${s}`, tone: "red" };
      return { leadId: r.id, what: "Career Plan email (from the site)", at: r.plan_email_at ?? r.created_at, status };
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export type MailerLiteState =
  | { kind: "not_configured" }
  | { kind: "no_email" }
  | { kind: "unreadable" }
  | { kind: "absent" }
  | { kind: "found"; status: string; groups: string[]; sent: number; opens: number; clicks: number };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** One line for the MailerLite nurture, or null when MailerLite isn't set up here. */
export function mailerliteLine(m: MailerLiteState): string | null {
  if (m.kind === "not_configured" || m.kind === "no_email") return null;
  if (m.kind === "unreadable") return "MailerLite could not be read just now.";
  if (m.kind === "absent") return "Not in MailerLite.";
  const who = m.status === "active" && m.groups.length ? `Active in ${m.groups.join(", ")}` : m.status.charAt(0).toUpperCase() + m.status.slice(1);
  const counts = m.sent === 0 ? "no emails sent yet" : `${plural(m.sent, "email")} sent, ${m.opens} opened, ${m.clicks} clicked`;
  return `${who} · ${counts}`;
}

/**
 * True when the setter is running this lead but will never write first: it
 * opens on WhatsApp only, so a lead without a WhatsApp yes gets no opener and
 * the setter only answers if they write. Once anything has gone out from us,
 * the note no longer applies.
 */
export function setterWillNotStart(p: {
  kind: string;
  mode: string | null;
  identities: readonly { channel: string; consent_state?: string | null }[];
  outbound: number;
}): boolean {
  if (p.kind !== "person") return false;
  if (p.mode !== "ai" && p.mode !== "reply_only") return false;
  if (p.outbound > 0) return false;
  return !p.identities.some((i) => i.channel === "whatsapp" && i.consent_state === "opted_in");
}
