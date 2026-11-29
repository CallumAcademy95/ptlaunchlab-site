// Which Stripe checkout sessions are PTLL course sales, and what shape each sale is.
// Moved out of app/api/stripe-webhook/route.ts (29 Nov 2026) so the CRM Wins sync
// classifies sales exactly as the webhook does. Pure; no imports beyond types.
import type { SaleShape } from "./coursePlan.ts";

/** The fields of a Stripe checkout session these helpers read. */
export type CourseSessionLike = {
  amount_total?: number | null;
  metadata?: Record<string, string> | null;
  mode?: string;
  payment_link?: string | null;
};

// Separate PTLL course sales from anything else on this shared Stripe account
// (e.g. Ultimate Shred gym memberships) so only course sales fire the PTLL
// pixel + GA4 Purchase.
//
// Deposit sales became subscriptions when instalments were automated (£599 now
// + £200/month), so `mode` alone no longer separates a course sale from a gym
// membership. Sessions created by /api/checkout carry source=api-checkout-session
// and are ALWAYS ours — trust that first. Everything else falls back to the old
// mode + £500 floor test, which still covers sales made through raw Payment
// Links (the fallback path) and keeps USA gym subscriptions out.
//
// The £99 September entry price sits UNDER that floor, so a sale that took the
// Payment Link fallback would drop out of GA4 and CAPI entirely — silently, and
// only on the path that runs when something else has already gone wrong. It is
// admitted by its Payment Link id rather than by its amount: a bare "£99 counts"
// rule would also admit any unrelated one-off £99 charge on this shared account.
// (Legacy: the September link is retired, kept so a late sale is still seen.)
const SEPT99_PAYMENT_LINK_ID =
  process.env.STRIPE_SEPT99_PAYMENT_LINK_ID || "plink_1U8Jic99z9lThumnrEWofv3y";

// From October 2026 the monthly plan's first payment is £99.99 on a SUBSCRIPTION
// — under the £500 floor AND in the mode the floor test rejects outright. So the
// two current plans are admitted by metadata, never by amount: API sessions
// carry source=api-checkout-session, and the two raw fallback Payment Links must
// be created with metadata ptll_product=course (Stripe copies a Payment Link's
// metadata onto every session it creates).
export function isCourseSale(session: CourseSessionLike): boolean {
  if (session.metadata?.source === "api-checkout-session") return true;
  if (session.metadata?.ptll_product === "course") return true;
  if (session.mode === "subscription") return false;
  if (session.payment_link === SEPT99_PAYMENT_LINK_ID) return true;
  const amountGbp = (session.amount_total ?? 0) / 100;
  return amountGbp >= 500;
}

// Everything downstream — the alarm, both emails, the Sheet, Meta — classifies
// off this, so they cannot disagree with each other again. See app/lib/coursePlan.
export function saleShape(session: CourseSessionLike): SaleShape {
  // contract_value_pence is exact and stamped from October 2026. Older sessions
  // only carry contract_value in POUNDS; SaleShape works in pence throughout, so
  // convert here (rounded — 999.9 × 100 is not an integer in floating point)
  // rather than letting two units meet anywhere near a balance calculation.
  const stampedPence = Number(session.metadata?.contract_value_pence);
  const contractPounds = Number(session.metadata?.contract_value);
  return {
    mode: session.mode,
    amountTotalPence: session.amount_total ?? 0,
    metadataPlan: session.metadata?.plan,
    contractValuePence:
      Number.isFinite(stampedPence) && stampedPence > 0
        ? Math.round(stampedPence)
        : Number.isFinite(contractPounds) && contractPounds > 0
          ? Math.round(contractPounds * 100)
          : null,
  };
}

