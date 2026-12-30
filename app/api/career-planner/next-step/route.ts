import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse, after } from "next/server";
import { createRateLimiter, getIP } from "@/app/lib/rate-limit";
import { getSupabaseAdmin } from "@/app/lib/supabase-admin";
import { sendCapiEvent, extractRequestUserData } from "@/app/lib/metaCapi";
import { validateNextStepBody, capiEventFor, contactAlreadySent } from "@/app/lib/plannerNextStep";
import { writeNextStep, type NextStepDb } from "@/app/lib/plannerNextStepWrite";
import { verifyNextToken, nextTokenSecret } from "@/app/lib/plannerNextToken";

// POST /api/career-planner/next-step
// Records the commitment answers and the chosen next step (book / whatsapp / start)
// on the lead's own `leads` row, under extra.nextStep. Leads Central reads it from
// there (spec Part 2). Booked → Meta Schedule; WhatsApp → Meta Contact.

const rateLimiter = createRateLimiter(20, 60_000);

export async function POST(request: NextRequest) {
  if (!rateLimiter(getIP(request))) return NextResponse.json({ ok: false, error: "Too many requests." }, { status: 429 });

  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ ok: false, error: "bad json" }, { status: 400 }); }

  const now = new Date();
  const v = validateNextStepBody(raw, now);
  if (!v.ok) return NextResponse.json({ ok: false, error: v.error }, { status: 400 });

  const leadId = verifyNextToken(v.value.token, nextTokenSecret(), now.getTime());
  if (!leadId) return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });

  try {
    const db = getSupabaseAdmin();
    // Compare-and-swap on extra.nextStep.rev (a fresh UUID per write), so overlapping requests (Start
    // goes out straight away, outside the client queue) never lose each other.
    const store: NextStepDb = {
      async read() {
        const { data, error } = await db.from("leads").select("id, email, phone, extra").eq("id", leadId).maybeSingle();
        if (error) throw error;
        return data;
      },
      async writeIf(extra, prevRev) {
        const q = db.from("leads").update({ extra }).eq("id", leadId);
        const { data, error } = await (prevRev === null
          ? q.is("extra->nextStep->>rev", null)
          : q.eq("extra->nextStep->>rev", prevRev)).select("id");
        if (error) throw error;
        return (data?.length ?? 0) > 0;
      },
    };
    const w = await writeNextStep(store, v.value, () => new Date().toISOString(), () => randomUUID());
    if (!w.ok) {
      if ("busy" in w) return NextResponse.json({ ok: false, error: "busy, try again" }, { status: 503 });
      return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
    }
    const row = w.row as { id: string; email: string | null; phone: string | null; extra: unknown };

    const prevBooked = w.prev?.booked === true;
    const base = v.value.booked && prevBooked ? null : capiEventFor(v.value); // a repeat booked must not fire Schedule again
    const eventName = base === "Contact" && contactAlreadySent(w.prev) ? null : base; // nor a repeat WhatsApp tap Contact
    if (eventName) {
      after(async () => {
        try {
          await sendCapiEvent({
            eventName,
            eventId: v.value.eventId,
            eventSourceUrl: request.headers.get("referer") || "https://ptlaunchlab.co.uk/career-planner",
            userData: { email: row.email as string, phone: (row.phone as string | null) ?? undefined, country: "gb", ...extractRequestUserData(request) },
            customData: { currency: "GBP", value: 0, contentName: "career_planner", contentCategory: String((row.extra as { band?: string } | null)?.band ?? "") },
          });
        } catch (err) {
          console.error(`[career-planner/next-step] CAPI ${eventName} failed:`, err);
        }
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[career-planner/next-step]", err);
    return NextResponse.json({ ok: false, error: "Server error." }, { status: 500 });
  }
}
