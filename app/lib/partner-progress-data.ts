// Reads learner progress for one partner from Praxel. Server only.
//
// Off unless PARTNER_PROGRESS_ON=1. PARTNER_PROGRESS_SECRET must match Praxel's.
import { unstable_cache } from "next/cache";
import { getSupabaseAdmin } from "./supabase-admin";
import {
  demoProgress, parseProgressResponse, progressView, sessionsToAsk, signProgressRequest,
  type ProgressResults, type ProgressSale, type ProgressView,
} from "./partnerProgress";

const PRAXEL_ORIGIN = process.env.PRAXEL_ENROL_ORIGIN ?? "https://ptll.praxel.co.uk";
const CHUNK = 50; // Praxel refuses more per request
const TIMEOUT_MS = 3_000;
const DEMO_SLUG = "demo";

// Throws on failure: unstable_cache does not store a throw, so an outage is
// retried on the next page load instead of being remembered for 15 minutes.
const fetchProgress = unstable_cache(
  async (sessions: string[]): Promise<ProgressResults> => {
    const secret = process.env.PARTNER_PROGRESS_SECRET;
    if (!secret) throw new Error("PARTNER_PROGRESS_SECRET not set");
    const chunks: string[][] = [];
    for (let i = 0; i < sessions.length; i += CHUNK) chunks.push(sessions.slice(i, i + CHUNK));
    const signal = AbortSignal.timeout(TIMEOUT_MS); // one limit for the whole read
    const parts = await Promise.all(chunks.map(async (chunk) => {
      const { body, signature } = signProgressRequest(chunk, secret, Date.now());
      const res = await fetch(`${PRAXEL_ORIGIN}/api/partner-progress`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-partner-progress-signature": signature },
        body, signal, cache: "no-store", redirect: "error",
      });
      if (!res.ok) throw new Error(`Praxel answered ${res.status}`);
      return parseProgressResponse(await res.json(), chunk);
    }));
    return Object.assign({}, ...parts);
  },
  ["partner-progress-v1"],
  { revalidate: 900 }
);

/** Keyed by pp_sales.id. Null when the feature is off or the sales cannot be read. */
export async function getPartnerProgress(partner: { id: string; slug: string }): Promise<Map<string, ProgressView> | null> {
  if (process.env.PARTNER_PROGRESS_ON !== "1") return null;

  // Session ids stay in this function. They are not in PARTNER_SALE_COLUMNS.
  const { data, error } = await getSupabaseAdmin()
    .from("pp_sales")
    .select("id, stripe_session_id, status, progress_opt_out, finished_elsewhere")
    .eq("partner_id", partner.id)
    .order("enrolled_at", { ascending: true });
  if (error) {
    console.error("[partner-progress] pp_sales read failed:", error.message);
    return null;
  }
  const sales = (data ?? []) as ProgressSale[];
  if (partner.slug === DEMO_SLUG) return new Map(sales.map((s, i) => [s.id, demoProgress(i)]));

  const sessions = sessionsToAsk(sales);
  let results: ProgressResults | null = {};
  if (sessions.length) {
    try {
      results = await fetchProgress(sessions);
    } catch (err) {
      console.error("[partner-progress] unavailable:", err instanceof Error ? err.message : err);
      results = null;
    }
  }
  return new Map(sales.map((s) => [s.id, progressView(s, results)]));
}
