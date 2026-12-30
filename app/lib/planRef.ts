// app/lib/planRef.ts
// Career Planner WhatsApp delivery (spec 2026-12-30-planner-whatsapp-delivery-design.md).
// The short code a lead sends us on WhatsApp ("Hi, I'd like my PT plan please (PTP-XXXXXXXX)")
// so the setter app can find their submission. It is a pointer, not a password: the
// setter app only discloses the plan to a verified owner (matching number or email).
//
// Pure and client-safe: no "@/" imports, no node:crypto (globalThis.crypto works in
// Node 19+ and every browser), so node --test and the result page can both load it.
import { WHATSAPP_LINK } from "./contactDetails.ts";

/** No 0/O, 1/I/L: easy to read back, hard to mistype. 31 symbols. */
export const PLAN_REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const PLAN_REF_LEN = 8;
export const PLAN_REF_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const REF_RE = new RegExp(`^PTP-[${PLAN_REF_ALPHABET}]{${PLAN_REF_LEN}}$`);
const FIND_RE = new RegExp(`\\bPTP-([${PLAN_REF_ALPHABET}]{${PLAN_REF_LEN}})\\b`, "i");

type Rand = (n: number) => Uint8Array;
const cryptoRand: Rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

/** A fresh ref. Rejection sampling keeps every symbol equally likely (256 % 31 != 0). */
export function newPlanRef(rand: Rand = cryptoRand): string {
  const limit = 256 - (256 % PLAN_REF_ALPHABET.length); // 248
  let out = "";
  while (out.length < PLAN_REF_LEN) {
    for (const b of rand(PLAN_REF_LEN * 2)) {
      if (b >= limit) continue;
      out += PLAN_REF_ALPHABET[b % PLAN_REF_ALPHABET.length];
      if (out.length === PLAN_REF_LEN) break;
    }
  }
  return `PTP-${out}`;
}

export function isPlanRef(s: unknown): s is string {
  return typeof s === "string" && REF_RE.test(s);
}

/** The ref inside a WhatsApp message, upper-cased, or null. */
export function extractPlanRef(text: string | null | undefined): string | null {
  const m = String(text ?? "").match(FIND_RE);
  if (!m) return null;
  const ref = `PTP-${m[1].toUpperCase()}`;
  return isPlanRef(ref) ? ref : null;
}

export const WA_SEND_PLAN_TEXT = (ref: string) => `Hi, I'd like my PT plan please 👋 (${ref})`;

/** wa.me click-to-chat link to the PTLL number with the request already written. */
export function waSendPlanLink(ref: string): string {
  return `${WHATSAPP_LINK}?text=${encodeURIComponent(WA_SEND_PLAN_TEXT(ref))}`;
}

export function planRefExpiry(nowMs: number): string {
  return new Date(nowMs + PLAN_REF_TTL_MS).toISOString();
}
