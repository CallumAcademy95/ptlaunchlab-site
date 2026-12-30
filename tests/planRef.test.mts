import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newPlanRef, isPlanRef, extractPlanRef, waSendPlanLink, WA_SEND_PLAN_TEXT, planRefExpiry, PLAN_REF_TTL_MS,
} from "../app/lib/planRef.ts";

test("ref format: PTP- plus 8 symbols from the unambiguous alphabet", () => {
  for (let i = 0; i < 200; i++) assert.match(newPlanRef(), /^PTP-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/);
});

test("1,000 refs from a seeded random have no duplicates", () => {
  let seed = 12345;
  const rand = (n: number) => {
    const a = new Uint8Array(n);
    for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; a[i] = (seed >>> 16) & 0xff; }
    return a;
  };
  const seen = new Set<string>();
  for (let i = 0; i < 1000; i++) seen.add(newPlanRef(rand));
  assert.equal(seen.size, 1000);
});

test("bytes at or above 248 are rejected, so symbols stay uniform", () => {
  let call = 0;
  const rand = (n: number) => { call++; return new Uint8Array(n).fill(call === 1 ? 250 : 0); };
  assert.equal(newPlanRef(rand), "PTP-22222222");
});

test("extractPlanRef finds the ref in the prefilled message", () => {
  assert.equal(extractPlanRef("Hi, I'd like my PT plan please 👋 (PTP-7Q4K8MZD)"), "PTP-7Q4K8MZD");
});

test("extractPlanRef accepts lower case and upper-cases it", () => {
  assert.equal(extractPlanRef("ptp-7q4k8mzd"), "PTP-7Q4K8MZD");
});

test("extractPlanRef ignores ordinary messages and malformed refs", () => {
  assert.equal(extractPlanRef("hello"), null);
  assert.equal(extractPlanRef("PTP-7Q4K"), null);
  assert.equal(extractPlanRef("PTP-0O1IL000"), null);
  assert.equal(extractPlanRef(null), null);
});

test("isPlanRef", () => {
  assert.equal(isPlanRef("PTP-7Q4K8MZD"), true);
  assert.equal(isPlanRef("ptp-7q4k8mzd"), false);
  assert.equal(isPlanRef(42), false);
});

test("the link opens the PTLL number with the request written once", () => {
  const ref = "PTP-7Q4K8MZD";
  const link = waSendPlanLink(ref);
  assert.ok(link.startsWith("https://wa.me/"));
  const text = new URL(link).searchParams.get("text");
  assert.equal(text, WA_SEND_PLAN_TEXT(ref));
  assert.equal(text!.split(ref).length - 1, 1);
});

test("expiry is 14 days on", () => {
  assert.equal(Date.parse(planRefExpiry(0)), PLAN_REF_TTL_MS);
});
