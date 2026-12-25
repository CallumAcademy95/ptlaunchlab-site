import { NextRequest, NextResponse } from "next/server";
import { createRateLimiter, getIP } from "@/app/lib/rate-limit";
import { validatePodcastSignup } from "@/app/lib/security/validate";
import { logSec } from "@/app/lib/security/log";
import { mlAddSubscriber } from "@/app/lib/mailerlite";

// POST /api/podcast-signup: "Get new episodes by email" on /podcast and the
// episode pages. Adds the person to the "PODCAST MAILING LIST" MailerLite group.
//
// This is a newsletter signup, not a sales lead: it does not write to
// public.leads, alert the team or send a Meta Lead event. Because MailerLite is
// the only place the address is stored, a failure is shown to the visitor so
// they can retry. Never report success we did not get.

const PODCAST_GROUP_ID = process.env.PODCAST_MAILERLITE_GROUP_ID || "191075385718343431";
const ENDPOINT = "/api/podcast-signup";
const rateLimiter = createRateLimiter(5, 60_000); // 5 signups / min / IP

export async function POST(request: NextRequest) {
  const ip = getIP(request);
  if (!rateLimiter(ip)) {
    logSec({ level: "security", endpoint: ENDPOINT, outcome: "blocked-silent", signals: ["rate-limit"], ip });
    return NextResponse.json({ success: false, error: "Too many tries. Please wait a minute and try again." }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid request." }, { status: 400 });
  }

  const result = validatePodcastSignup(raw);
  if (!result.ok) {
    logSec({ level: "security", endpoint: ENDPOINT, outcome: result.silent ? "blocked-silent" : "blocked-user", signals: result.signals, ip });
    // Bots see success; `added: false` stops the browser counting it.
    if (result.silent) return NextResponse.json({ success: true, added: false });
    return NextResponse.json({ success: false, error: result.error }, { status: result.status });
  }

  const { name, email } = result.data;
  const add = () => mlAddSubscriber({ email, name, groupId: PODCAST_GROUP_ID });
  try {
    const status = await add().catch(add); // one retry
    if (status && status !== "active") {
      // Someone who unsubscribed (or bounced) before: MailerLite keeps them off.
      return NextResponse.json(
        { success: false, error: "This email address has unsubscribed from us before. Email info@ptlaunchlab.co.uk and we'll add you back." },
        { status: 409 },
      );
    }
    logSec({ level: "security", endpoint: ENDPOINT, outcome: "accepted", signals: [], ip, email_domain: email.split("@")[1] });
    return NextResponse.json({ success: true, added: true });
  } catch (err) {
    console.error("[podcast-signup] MailerLite add failed after retry:", err);
    return NextResponse.json({ success: false, error: "Sorry, that didn't work. Please try again." }, { status: 502 });
  }
}
