// Learner progress as a partner sees it: units approved out of units in total,
// and nothing else. Pure, so tests can load it.
//
// CROSS-REPO CONTRACT with albaco-lms app/api/partner-progress/route.ts.
import crypto from "node:crypto";

export interface UnitCount {
  done: number;
  total: number;
}
export type ProgressResults = Record<string, UnitCount>;

export interface ProgressSale {
  id: string;
  stripe_session_id: string;
  status: string;
  progress_opt_out: boolean;
  /** Finished the course before Praxel, so Praxel has no record of them. */
  finished_elsewhere: boolean;
}

export type ProgressView =
  | { kind: "progress"; done: number; total: number; pct: number }
  | { kind: "message"; text: string };

export function signProgressRequest(sessions: string[], secret: string, nowMs: number): { body: string; signature: string } {
  const body = JSON.stringify({ v: 1, ts: nowMs, sessions });
  return { body, signature: crypto.createHmac("sha256", secret).update(body).digest("hex") };
}

/** Learners who opted out, finished elsewhere, or whose sale fell through, are never asked about. */
export function sessionsToAsk(sales: ProgressSale[]): string[] {
  return sales.filter((s) => s.status === "confirmed" && !s.progress_opt_out && !s.finished_elsewhere).map((s) => s.stripe_session_id);
}

/** Throws on anything unexpected: a bad reply must read as an outage, not as zero. */
export function parseProgressResponse(json: unknown, asked: string[]): ProgressResults {
  const body = json as { v?: unknown; results?: Record<string, { done?: unknown; total?: unknown }> } | null;
  if (!body || body.v !== 1 || !body.results || typeof body.results !== "object") throw new Error("unexpected progress reply");
  const out: ProgressResults = {};
  for (const id of asked) {
    const r = body.results[id];
    if (!r) continue;
    const done = r.done as number, total = r.total as number;
    if (!Number.isInteger(done) || !Number.isInteger(total) || done < 0 || total < 1 || done > total) throw new Error("bad unit counts");
    out[id] = { done, total };
  }
  return out;
}

function view({ done, total }: UnitCount): ProgressView {
  return { kind: "progress", done, total, pct: Math.round((done / total) * 100) };
}

/** `results` is null when Praxel could not be read. */
export function progressView(sale: ProgressSale, results: ProgressResults | null): ProgressView {
  if (sale.status !== "confirmed") return { kind: "message", text: "—" };
  if (sale.progress_opt_out) return { kind: "message", text: "Progress not shared" };
  if (sale.finished_elsewhere) return view({ done: 12, total: 12 });
  if (!results) return { kind: "message", text: "Progress unavailable right now" };
  const r = results[sale.stripe_session_id];
  return r ? view(r) : { kind: "message", text: "Progress not available" };
}

/** Demo learners do not exist in Praxel. `index` is oldest sale first. */
const DEMO_DONE = [12, 12, 10, 8, 6, 5, 3, 2, 1, 0];
export function demoProgress(index: number): ProgressView {
  return view({ done: DEMO_DONE[index] ?? 0, total: 12 });
}
