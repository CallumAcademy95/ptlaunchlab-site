// What the booking form is pre-filled with, from a verified link token's lead ref.
// Pure (the reader is passed in), with no "@/" imports, so node --test can load it.
import { parseLinkLead } from "./tokens.ts";
import { bookingPrefill } from "../plannerNextStep.ts";
import type { Why, Blocker } from "../careerPlannerV2.ts";

export interface Prefill { name: string | null; email: string | null; phone: string | null; answers: Record<string, string> }

export interface PrefillReader {
  /** A Career Planner lead by id. Must return only rows with source "career-planner". */
  plannerLead(id: string): Promise<{ name: unknown; email: unknown; phone: unknown; extra: unknown } | null>;
  /** A PT app consultation by id (setter links). */
  consultation(id: string): Promise<{ name: unknown; email: unknown; phone: unknown; booking_prefill: unknown } | null>;
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

export async function loadPrefillFrom(reader: PrefillReader, linkLead: string): Promise<Prefill> {
  const empty: Prefill = { name: null, email: null, phone: null, answers: {} };
  const ref = parseLinkLead(linkLead);
  if (!ref) return empty;
  if (ref.kind === "planner") {
    // The plan email's link: prefill from the Career Planner lead itself; never a consultation lookup.
    const lead = await reader.plannerLead(ref.id);
    if (!lead) return empty;
    const answers = ((lead.extra ?? {}) as { answers?: { why?: Why | null; blocker?: Blocker | null } }).answers ?? {};
    return bookingPrefill({
      name: str(lead.name) ?? "", email: str(lead.email) ?? "", phone: str(lead.phone) ?? "",
      why: answers.why ?? null, blocker: answers.blocker ?? null,
    });
  }
  const data = await reader.consultation(ref.id);
  if (!data) return empty;
  const pre = (data.booking_prefill ?? {}) as Record<string, unknown>;
  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(pre)) if (typeof v === "string" && k !== "phone") answers[k] = v;
  return { name: str(data.name), email: str(data.email), phone: str(data.phone) ?? str(pre.phone), answers };
}
