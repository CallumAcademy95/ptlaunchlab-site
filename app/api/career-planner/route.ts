import { NextRequest, NextResponse, after } from "next/server";
import { createRateLimiter, getIP } from "@/app/lib/rate-limit";
import { validateCareerPlannerV2 } from "@/app/lib/security/validate";
import { logSec } from "@/app/lib/security/log";
import { sendCapiEvent, extractRequestUserData, deterministicEventId } from "@/app/lib/metaCapi";
import { buildCareerPlanEmail } from "@/app/lib/careerPlannerEmail";
import { planEmailRecord, type PlanEmailRecord } from "@/app/lib/outsideEmails";
import { computeCareerPlanV2, BAND_SCORE, CONSENT_TEXT } from "@/app/lib/careerPlannerV2";
import { notifyPlannerIntake } from "@/app/lib/setter-intake";
import { mlAddSubscriber } from "@/app/lib/mailerlite";
import { Resend } from "resend";
import { getSupabaseAdmin } from "@/app/lib/supabase-admin";
import { sendOwnerPush, type OwnerPushDb } from "@/app/lib/owner-push";
import { newLeadPush, pushStatus, type LeadRow } from "@/app/lib/leads";
import { insertDirect, plannerLead, plannerPushNeeded } from "@/app/lib/directLeads";
import { signNextToken, nextTokenSecret, NEXT_TOKEN_TTL_MS } from "@/app/lib/plannerNextToken";
import {
  podcastPickEnabled, bookingV2Enabled, singleConsentEnabled, intakeConsent, mailerliteAllowed, consentRecord,
  waDeliveryEnabled, waTemplateReady, waDeliveryIntakeConsent, deliveryRecord, planSummary,
} from "@/app/lib/planReview";
import { newPlanRef, planRefExpiry } from "@/app/lib/planRef";
import { podcastPick } from "@/app/lib/plannerPodcastPick";

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/career-planner (v2)
// Validate → compute the plan server-side → respond immediately with the plan →
// background (each step independent and non-fatal): plan email, MailerLite,
// Zapier backup, Leads Central intake, Meta CAPI (Lead + QualifiedPlannerLead).
// ─────────────────────────────────────────────────────────────────────────────

const rateLimiter = createRateLimiter(5, 60_000);
const ENDPOINT = "/api/career-planner";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const ip = getIP(request);
  if (!rateLimiter(ip)) {
    logSec({ level: "security", endpoint: ENDPOINT, outcome: "blocked-silent", signals: ["rate-limit"], ip });
    return NextResponse.json({ success: false, error: "Too many requests." }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
  }

  // Booking v2: the plan needs no tick; contact consent is optional and per channel.
  const v2 = bookingV2Enabled();
  // WhatsApp delivery: route A (the result-page button) needs only waOn; route B
  // (the gate's delivery choice) also needs the approved utility template.
  const waOn = waDeliveryEnabled();
  const waB = waTemplateReady();
  const v = validateCareerPlannerV2(raw, { v2, deliveryChoice: waB, single: singleConsentEnabled() });
  if (!v.ok) {
    if (v.silent) {
      logSec({ level: "security", endpoint: ENDPOINT, outcome: "blocked-silent", signals: v.signals, ip, ua: request.headers.get("user-agent") });
      // Look successful but signal lead:false so the browser doesn't fire Lead for junk.
      return NextResponse.json({ success: true, lead: false });
    }
    logSec({ level: "security", endpoint: ENDPOINT, outcome: "blocked-user", signals: v.signals, ip });
    return NextResponse.json({ success: false, error: v.error }, { status: v.status });
  }

  try {
    const d = v.data;
    const plan = computeCareerPlanV2(d.answers);
    // Booking v2 podcast pick: needs both flags (rolling back v2 also stops it). Rides on
    // the plan, so the result page and the plan email show the same episode.
    if (podcastPickEnabled()) plan.pick = podcastPick(d.answers);
    const a = d.answers;

    const eventId = d.eventId || deterministicEventId("career_planner_lead", d.email);
    // Saved on the lead BEFORE the page can show the button, so a fast "send" always
    // has a row to match (the setter app also retries an unknown ref for 10 minutes).
    const nowIso = new Date().toISOString();
    const planRef = waOn ? { code: newPlanRef(), expiresAt: planRefExpiry(Date.now()) } : null;

    // 1. Save the lead to `leads` (same row shape as /api/lead). A failure pushes
    //    "NOT SAVED" and carries on: the after() chain below is the backstop.
    const lead = plannerLead({
      name: d.name, email: d.email, phone: d.phone, band: plan.band, consentAt: d.consentAt,
      answers: a, utm: d.utm, referrer: request.headers.get("referer"),
      ...(d.contact ? { contactConsent: consentRecord(d.contact) } : {}),
      planRef,
      planDelivery: deliveryRecord(d.delivery, nowIso),
    });
    let db: ReturnType<typeof getSupabaseAdmin> | null = null;
    try { db = getSupabaseAdmin(); } catch (err) { console.error("[career-planner] supabase not configured:", err); }
    const push = (p: Parameters<typeof sendOwnerPush>[1]) =>
      db ? sendOwnerPush(db as unknown as OwnerPushDb, p) : Promise.resolve({ sent: 0, removed: 0, failed: 0, error: "no database" });
    const saved = await insertDirect(lead, eventId, {
      insert: async (row: LeadRow) => {
        if (!db) return { error: "supabase not configured" };
        const { data, error } = await db.from("leads").insert(row).select("id").single();
        return error || !data ? { error: error?.message ?? "no row" } : { id: data.id as string };
      },
      push,
    }, 5_000);
    const leadId = "id" in saved ? saved.id : null;

    // 2. Respond. Everything else is background and non-fatal.
    // nextToken lets the result page record its next step against THIS row only.
    // No row (save failed) or no secret: null, and the page still works, it just doesn't record.
    const secret = nextTokenSecret();
    const nextToken = leadId && secret ? signNextToken(leadId, Date.now() + NEXT_TOKEN_TTL_MS, secret) : null;
    const response = NextResponse.json({ success: true, lead: true, plan, nextToken, ...(planRef ? { planRef: planRef.code } : {}) });
    logSec({ level: "security", endpoint: ENDPOINT, outcome: "accepted", signals: [], ip, email_domain: d.email.split("@")[1] });

    const userData = {
      email: d.email,
      phone: d.phone,
      firstName: d.firstName,
      lastName: d.surname || undefined,
      city: d.answers.town || undefined,
      country: "gb",
      ...extractRequestUserData(request),
    };
    const sourceUrl = request.headers.get("referer") || "https://ptlaunchlab.co.uk/career-planner";

    after(async () => {
      // Leads Central first: it is the only route to the WhatsApp first touch (never throws).
      // Booking v2: the setter opens on WhatsApp, so a lead who didn't tick the
      // WhatsApp box is never handed to it (the owner push below still fires).
      let intakeOk = false;
      // WhatsApp delivery: every lead is handed over (their ref must be matchable),
      // and channels.whatsapp stays the marketing yes (planReview.waDeliveryIntakeConsent).
      const v2Consent = d.contact ? (waOn ? waDeliveryIntakeConsent(d.contact, nowIso) : intakeConsent(d.contact)) : null;
      const handToSetter = !d.contact || v2Consent !== null;
      if (!handToSetter) console.log("[career-planner] no WhatsApp consent: not handed to Leads Central");
      if (handToSetter) try {
        intakeOk = await notifyPlannerIntake({
          name: d.name,
          firstName: d.firstName,
          email: d.email,
          phone: d.phone,
          source: "career-planner",
          planVersion: 2,
          band: plan.band,
          score: BAND_SCORE[plan.band],
          answers: a,
          consent: v2Consent ?? { text: CONSENT_TEXT, at: d.consentAt },
          utm: d.utm,
          ...(planRef ? {
            planRef: planRef.code,
            planRefExpiresAt: planRef.expiresAt,
            planSummary: planSummary(plan, a.hours),
            delivery: d.delivery,
          } : {}),
        });
      } catch (err) {
        console.error("[career-planner] Leads Central intake failed:", d.email, err);
      }

      // Owner "New lead" push for the saved row. Prime leads are already pushed
      // by the PT app's planner intake, so only when that intake failed.
      if (leadId && db) {
        let status = "skipped";
        if (plannerPushNeeded(lead, plan.band, intakeOk)) {
          try { status = pushStatus(await push(newLeadPush(lead, leadId))); } catch (err) { status = `failed: ${String(err)}`.slice(0, 300); }
        }
        try { await db.from("leads").update({ push_status: status }).eq("id", leadId); } catch (err) { console.error("[career-planner] push_status write failed", err); }
      }

      // Everything else is independent; each step logs its own failure.
      await Promise.allSettled([
        (async () => {
          // The result is recorded on the leads row so the CRM can show this email
          // (it never reaches lead_messages). Resend returns { data, error } rather
          // than throwing, so an API error used to pass silently.
          let rec: PlanEmailRecord;
          if (!process.env.RESEND_API_KEY) {
            rec = { status: "skipped: no RESEND_API_KEY", id: null, at: new Date().toISOString() };
          } else {
            try {
              const mail = buildCareerPlanEmail(d.firstName, plan);
              const resend = new Resend(process.env.RESEND_API_KEY);
              const result = await resend.emails.send({
                from: "Callum @ PT Launch Lab <callum@ptlaunchlab.co.uk>",
                replyTo: "callum@ptlaunchlab.co.uk",
                to: d.email,
                subject: mail.subject,
                html: mail.html,
                text: mail.text,
              });
              rec = planEmailRecord(result, undefined, new Date().toISOString());
            } catch (err) {
              rec = planEmailRecord(null, err, new Date().toISOString());
            }
            if (rec.status !== "ok") console.error("[career-planner] level:lead-lost — plan email failed:", d.email, rec.status);
          }
          if (leadId && db) {
            try {
              const { error } = await db.from("leads")
                .update({ plan_email_status: rec.status, plan_email_id: rec.id, plan_email_at: rec.at })
                .eq("id", leadId);
              if (error) console.error("[career-planner] plan_email_status write failed", error.message);
            } catch (err) {
              console.error("[career-planner] plan_email_status write failed", err);
            }
          }
        })(),
        (async () => {
          // MailerLite runs the email nurture: booking v2 only adds an email yes.
          if (d.contact && !mailerliteAllowed(d.contact)) return;
          try {
            await mlAddSubscriber({
              email: d.email,
              name: d.firstName,
              phone: d.phone,
              groupId: "193045414277022964", // PTLL Career Planner
              fields: {
                plan_version: "2",
                plan_band: plan.band,
                plan_timeframe: a.timeframe,
                plan_goal: a.goal,
                plan_blocker: a.blocker,
                plan_blocker_note: a.blockerNote,
                plan_payment: a.payment,
                plan_hours: a.hours,
                plan_training: a.training,
                plan_why: a.why,
                plan_town: a.town,
                plan_region: a.region,
                plan_current_job: a.job,
                // The opener sweep (lib/planner-opener.ts) rebuilds a WhatsApp hand-off
                // from this field, so under v2 it carries the WhatsApp yes only.
                plan_consent_at: d.contact ? (d.contact.whatsappAt ?? "") : d.consentAt,
              },
            });
          } catch (err) {
            console.error("[career-planner] level:lead-lost — MailerLite add failed:", d.email, err);
          }
        })(),
        (async () => {
          const hook = process.env.CAREER_PLANNER_ZAPIER_WEBHOOK_URL || process.env.PROSPECTUS_ZAPIER_WEBHOOK_URL;
          if (!hook) return;
          try {
            await fetch(hook, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: d.name,
                email: d.email,
                phone: d.phone,
                source: "career-planner",
                plan_version: 2,
                band: plan.band,
                ...a,
                consent_at: d.consentAt,
                ...(d.contact ? { whatsapp_consent_at: d.contact.whatsappAt, email_consent_at: d.contact.emailAt } : {}),
                ...(d.delivery ? { plan_delivery: d.delivery } : {}),
                submitted_at: new Date().toISOString(),
              }),
            });
          } catch (err) {
            console.error("[career-planner] Zapier backup failed:", d.email, err);
          }
        })(),
        // Meta: Lead for everyone (keeps the existing conversion working) ...
        (async () => {
          try {
            await sendCapiEvent({
              eventName: "Lead",
              eventId,
              eventSourceUrl: sourceUrl,
              userData,
              customData: { currency: "GBP", value: 0, contentName: "career_planner", contentCategory: plan.band },
            });
          } catch (err) {
            console.error("[career-planner] CAPI Lead failed:", err);
          }
        })(),
        // ... and QualifiedPlannerLead for Prime/Strong only (pixel conditioning).
        (async () => {
          if (plan.band === "nurture") return;
          try {
            await sendCapiEvent({
              eventName: "QualifiedPlannerLead",
              eventId: `q-${eventId}`,
              eventSourceUrl: sourceUrl,
              userData,
              customData: { currency: "GBP", value: 0, contentName: "career_planner", contentCategory: plan.band },
            });
          } catch (err) {
            console.error("[career-planner] CAPI QualifiedPlannerLead failed:", err);
          }
        })(),
      ]);
    });

    return response;
  } catch (err) {
    console.error("[career-planner]", err);
    return NextResponse.json({ success: false, error: "Server error." }, { status: 500 });
  }
}
