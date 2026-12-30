"use client";
// Career Planner booking v2 (spec 2026-12-30-planner-booking-v2-design.md). Shown
// instead of NextStep when PLANNER_BOOKING_V2 is on. The call is a "PT Plan Review
// with Callum": prime/strong see real free times straight away (no click), with
// WhatsApp and enrol as small links; nurture leads with WhatsApp. The commitment
// questions are gone. Recording matches NextStep: "book" is saved on the first time
// TAP (the setter holds its opener for a lead whose step is "book", so a view must
// not set it), "booked" + Meta Schedule on a booking, Meta Contact on WhatsApp.
import { useEffect, useRef, useState, type ReactNode } from "react";
import BookingFlow from "@/app/book/BookingFlow";
import ClickToPlay from "@/app/components/ClickToPlay";
import { CALL_TYPES } from "@/app/lib/booking/callTypes";
import { WHATSAPP_LINK } from "@/app/lib/contactDetails";
import { trackEvent } from "@/app/lib/gtag";
import type { CareerPlanV2, PlannerAnswers } from "@/app/lib/careerPlannerV2";
import { whatsappMessage, whatsappHref, bookingPrefill, nextSeq, type NextStepChoice } from "@/app/lib/plannerNextStep";
import { planReviewCopy, waStartLabel } from "@/app/lib/planReview";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold";

type Body = { nextStep?: NextStepChoice; booked?: true; eventId?: string; seq?: number };

function newEventId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function PlanReview({ plan, answers, lead, nextToken, afterBooked }: {
  plan: CareerPlanV2;
  answers: PlannerAnswers;
  lead: { name: string; email: string; phone: string };
  nextToken: string | null;
  /** Shown inside the booking confirmation (the podcast pick), or nothing. */
  afterBooked?: ReactNode;
}) {
  const copy = planReviewCopy(answers, plan.band);
  const bookFirst = copy.primary === "book";
  const [booking, setBooking] = useState(bookFirst);
  const [video, setVideo] = useState(false);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const sent = useRef<{ pick?: boolean; contact?: boolean; schedule?: boolean; start?: boolean; seen?: boolean; slots?: boolean }>({});
  const box = useRef<HTMLElement>(null);
  const contactEventId = useRef<string | null>(null);

  function send(body: Body) {
    return fetch("/api/career-planner/next-step", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ token: nextToken, ...body }),
    });
  }
  // Same order guarantee as NextStep: the endpoint reads, merges, then writes.
  // seq is stamped at the tap, so the server can drop an older step that arrives late
  // (Start goes straight out, outside the queue).
  function record(body: Body) {
    if (!nextToken) return;
    const stamped = { ...body, seq: nextSeq() };
    queue.current = queue.current.then(() => send(stamped)).catch(() => {});
  }
  function recordNow(body: Body) {
    if (!nextToken) return;
    send({ ...body, seq: nextSeq() }).catch(() => {});
  }
  function track(step: string, extra: Record<string, string | number> = {}) {
    trackEvent("career_planner_next_step", { step, band: plan.band, v: 2, ...extra });
  }

  // "Saw it": once, when at least half the block is on screen. Tracking only, never a lead write.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !sent.current.seen) {
        sent.current.seen = true;
        trackEvent("career_planner_next_step", { step: "review_seen", band: plan.band, v: 2 });
        io.disconnect();
      }
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [plan.band]);

  const waHref = whatsappHref(WHATSAPP_LINK, whatsappMessage({ startMonthLabel: waStartLabel(plan), blocker: answers.blocker ?? null }));

  function onWhatsApp() {
    // Every tap is recorded, so WhatsApp -> time -> WhatsApp ends on "whatsapp". Meta
    // Contact fires once: the pixel here, and the server checks contactAt for CAPI.
    const first = !sent.current.contact;
    sent.current.contact = true;
    // One event id for every tap: if the first POST is lost, a later tap's CAPI
    // Contact still deduplicates against the pixel event fired on the first tap.
    if (!contactEventId.current) contactEventId.current = newEventId("contact");
    const eventId = contactEventId.current;
    // Through the queue: the endpoint reads, merges, then writes, so a WhatsApp tap
    // right after a time tap must land after the "book" write, or a stale "book" could
    // hold back the setter's opener. The link opens a new tab, so this page stays alive.
    record({ nextStep: "whatsapp", eventId });
    if (first) {
      try { if (typeof window.fbq === "function") window.fbq("track", "Contact", { content_name: "career_planner", content_category: plan.band }, { eventID: eventId }); } catch {}
      track("whatsapp");
    }
  }
  function onStart() {
    if (!sent.current.start) { sent.current.start = true; recordNow({ nextStep: "start" }); }
    track("start");
  }
  function openBooking() {
    setBooking(true);
    track("book_open");
  }

  const link = `text-gold underline underline-offset-2 ${FOCUS}`;
  const smallLinks = copy.links.map((l, i) => {
    const sep = i > 0 ? <span aria-hidden="true" className="text-faint"> · </span> : null;
    if (l.kind === "whatsapp") return <span key={l.kind}>{sep}<a id="pr-whatsapp" href={waHref} target="_blank" rel="noopener noreferrer" onClick={onWhatsApp} className={link}>{l.text}</a></span>;
    if (l.kind === "start") return <span key={l.kind}>{sep}<a id="pr-start" href="/enrol?source=career_planner" onClick={onStart} className={link}>{l.text}</a></span>;
    return <span key={l.kind}>{sep}<button id="pr-book" type="button" onClick={openBooking} aria-expanded={booking} aria-controls="pr-booking" className={link}>{l.text}</button></span>;
  });

  return (
    <section ref={box} id="plan-review" className="rounded-xl bg-base border border-gold/40 p-5 mt-2" aria-labelledby="pr-heading">
      <h2 id="pr-heading" className="font-display font-extrabold text-2xl text-white leading-tight mb-2">{copy.heading}</h2>
      <p className="text-soft mb-4">{copy.intro}</p>
      {copy.items.length > 0 && (
        <>
          <p className="text-white font-semibold text-sm mb-2">On the call:</p>
          <ul className="grid gap-1.5 mb-5">
            {copy.items.map((it) => (
              <li key={it} className="flex gap-2 text-soft"><span aria-hidden="true" className="text-gold">✓</span><span>{it}</span></li>
            ))}
          </ul>
        </>
      )}

      {!bookFirst && (
        <a id="pr-whatsapp-primary" href={waHref} target="_blank" rel="noopener noreferrer" onClick={onWhatsApp}
          className={`block text-center w-full py-3.5 rounded-full bg-gold text-deep font-bold text-base hover:brightness-110 mb-4 ${FOCUS}`}>
          {copy.primaryLabel}
        </a>
      )}

      {booking && (
        <div id="pr-booking" className="scroll-mt-24">
          {bookFirst && <p className="text-white font-semibold mb-3">{copy.primaryLabel}</p>}
          <BookingFlow
            callType="consultation"
            questions={CALL_TYPES.consultation.questions}
            prefill={bookingPrefill({ name: lead.name, email: lead.email, phone: lead.phone, why: answers.why ?? null, blocker: answers.blocker ?? null })} token={null}
            quick={3}
            onSlots={(n) => {
              if (sent.current.slots) return;
              sent.current.slots = true;
              track(n > 0 ? "slots_shown" : "slots_none", { slots: n });
            }}
            onPick={() => {
              if (sent.current.pick) return;
              sent.current.pick = true;
              record({ nextStep: "book" });
              track("time_pick");
            }}
            onBooked={() => {
              if (sent.current.schedule) return;
              sent.current.schedule = true;
              const eventId = newEventId("schedule");
              record({ nextStep: "book", booked: true, eventId });
              try { if (typeof window.fbq === "function") window.fbq("track", "Schedule", { content_name: "career_planner", content_category: plan.band }, { eventID: eventId }); } catch {}
              track("booked");
            }}
            afterBooked={afterBooked}
          />
          <p className="text-soft text-sm mt-3">Callum rings you · {CALL_TYPES.consultation.minutes} minutes · UK time</p>
          <button type="button" id="pr-video" onClick={() => setVideo((v) => !v)} aria-expanded={video} className={`mt-2 text-sm ${link}`}>
            Meet Callum first (75 sec)
          </button>
          {video && (
            <div className="mt-3">
              <ClickToPlay
                source={{ kind: "file", src: "/video/book-call-vsl-1080.mp4", srcSmall: "/video/book-call-vsl-720.mp4" }}
                poster="/video/book-call-vsl-poster.jpg"
                title="How a call with PT Launch Lab works"
                label="75 sec · sound on"
                trackAs="planner_book_call_vsl"
                metaEvent="VSLPlay"
              />
            </div>
          )}
        </div>
      )}

      <p className="text-soft text-sm mt-4">{smallLinks}</p>
      <p className="text-sm mt-2"><a id="pr-fees" href="#cp-fees" className={link}>See the fees and payment options</a></p>
    </section>
  );
}
