"use client";
// WhatsApp delivery route A (spec 2026-12-30-planner-whatsapp-delivery-design.md §1):
// a click-to-chat button with the lead's ref already written. They press Send, so
// THEY start the chat, and the setter app replies with their plan summary.
// Tapping only opens WhatsApp: nothing is recorded as delivered until their message
// actually arrives (the setter app matches the ref).
import { trackEvent } from "@/app/lib/gtag";
import { waSendPlanLink } from "@/app/lib/planRef";
import { waSendPlanView, type PlanDelivery } from "@/app/lib/planReview";

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-deep";

export default function WaSendPlan({ planRef, band, enabled, templateReady, delivery }: {
  planRef: string | null; band: string; enabled: boolean; templateReady: boolean; delivery: PlanDelivery | null;
}) {
  const view = waSendPlanView({ enabled, templateReady, ref: planRef, delivery });
  if (!view.show || !planRef) return null;
  const href = waSendPlanLink(planRef);
  return (
    <div id="cp-wa-send" className="rounded-2xl border border-[#25D366]/40 bg-[#25D366]/10 p-4 md:p-5 grid gap-2">
      {view.onItsWay && <p id="cp-wa-on-its-way" className="text-white font-semibold">{view.help}</p>}
      <a
        id="cp-wa-send-btn"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-cta="wa_send_plan"
        onClick={() => trackEvent("wa_send_plan_click", { band, v: 2, on_its_way: view.onItsWay ? 1 : 0 })}
        className={view.onItsWay
          ? `justify-self-start text-sm underline text-[#25D366] ${FOCUS}`
          : `inline-flex items-center justify-center gap-2 w-full py-3.5 rounded-full bg-[#25D366] text-deep font-bold text-base hover:brightness-110 transition-all ${FOCUS}`}
      >
        {view.onItsWay ? view.label : <><span aria-hidden="true">💬</span> {view.label}</>}
      </a>
      {!view.onItsWay && <p id="cp-wa-send-help" className="text-soft text-sm text-center">{view.help}</p>}
    </div>
  );
}
