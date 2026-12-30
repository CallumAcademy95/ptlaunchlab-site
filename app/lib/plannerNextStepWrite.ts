// Compare-and-swap write of the Career Planner next step onto leads.extra.
// Pure (no "@/" imports, no Supabase) so node --test can load it; the route
// supplies a NextStepDb backed by Supabase.
//
// The route used to read, merge and write unconditionally, so two requests in
// flight together (Start goes out immediately, outside the client queue) could
// lose one of them. Every successful write stamps a fresh nextStep.rev, and a
// write only lands if rev is still what we read (null = a row from before rev
// existed); otherwise it re-reads and re-merges. After MAX_TRIES it gives up
// with `busy` (the route answers 503) rather than writing blind.
import { mergeNextStep, type NextStepBody } from "./plannerNextStep.ts";

export interface NextStepRow { id: string; extra: unknown }
export interface NextStepDb {
  read(): Promise<NextStepRow | null>;
  /** Write only if extra.nextStep.rev is still prevRev (null = no rev yet). True if it landed. */
  writeIf(extra: Record<string, unknown>, prevRev: string | null): Promise<boolean>;
}

export const MAX_TRIES = 5;

type Prev = Record<string, unknown> | null;
export type WriteResult = { ok: true; row: NextStepRow; prev: Prev } | { ok: false; notFound: true } | { ok: false; busy: true };

function nextStepOf(extra: unknown): Prev {
  const n = extra && typeof extra === "object" ? (extra as Record<string, unknown>).nextStep : null;
  return n && typeof n === "object" ? (n as Record<string, unknown>) : null;
}

export async function writeNextStep(db: NextStepDb, body: NextStepBody, nowIso: () => string, newRev: () => string): Promise<WriteResult> {
  for (let i = 0; i < MAX_TRIES; i++) {
    const row = await db.read();
    if (!row) return { ok: false, notFound: true };
    const prev = nextStepOf(row.extra);
    const extra = mergeNextStep(row.extra, body, nowIso());
    (extra.nextStep as Record<string, unknown>).rev = newRev();
    const prevRev = typeof prev?.rev === "string" ? prev.rev : null;
    if (await db.writeIf(extra, prevRev)) return { ok: true, row, prev };
  }
  return { ok: false, busy: true };
}
