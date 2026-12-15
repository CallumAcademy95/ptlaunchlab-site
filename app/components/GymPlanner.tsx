"use client";
// A partner gym's own short planner. See app/lib/gymPlanner.ts for why it is
// separate from /career-planner.
import { useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import NapLine from "./NapLine";
import GymCtaLink from "./GymCtaLink";
import GymPartnerPixel from "./GymPartnerPixel";
import type { GymConfig } from "@/app/lib/gymPartnerConfig";
import { QUESTIONS } from "@/app/lib/careerPlannerV2";
import { COURSE_PRICE_LABEL, MONTHLY_PRICE_LABEL, MONTHLY_PAYMENTS } from "@/app/lib/pricing";
import { trackEvent } from "@/app/lib/gtag";
import { submitLead } from "@/app/lib/submitLead";
import { useFormSecurity } from "@/app/lib/security/client";
import {
  GYM_PLANNER_SOURCE, GYM_PLANNER_STEPS, gymPlan, gymPlannerConsent,
  type GymPlan, type GymPlannerAnswers,
} from "@/app/lib/gymPlanner";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const INPUT = `w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3.5 text-white placeholder-white/40 ${FOCUS}`;
const PRIMARY = `flex-1 rounded-full px-8 py-4 text-center text-base font-bold text-white transition-all hover:brightness-110 disabled:opacity-40 ${FOCUS}`;
const SECONDARY = `rounded-full border border-white/25 px-6 py-4 text-center text-sm font-semibold text-white hover:border-white/50 ${FOCUS}`;

export default function GymPlanner({ config: c, headline, newYear }: { config: GymConfig; headline: string; newYear: boolean }) {
  const p = c.planner!;
  const accent = c.primaryColor;
  const onDark = c.darkAccent ?? c.primaryColor;
  const [phase, setPhase] = useState<"intro" | "steps" | "details" | "plan">("intro");
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Partial<GymPlannerAnswers>>({});
  const [lead, setLead] = useState({ name: "", email: "", phone: "", consent: false });
  const [plan, setPlan] = useState<GymPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);
  const sec = useFormSecurity();
  const step = GYM_PLANNER_STEPS[idx];
  const first = lead.name.trim().split(/\s+/)[0] ?? "";

  function begin() {
    if (!started.current) { started.current = true; trackEvent("gym_planner_start", { gym: c.gymSlug }); }
    setPhase("steps");
    window.scrollTo({ top: 0 });
  }
  function next() {
    trackEvent("gym_planner_step", { gym: c.gymSlug, step_index: idx, step_key: step });
    if (idx < GYM_PLANNER_STEPS.length - 1) setIdx(idx + 1); else setPhase("details");
    window.scrollTo({ top: 0 });
  }
  function back() {
    if (phase === "details") setPhase("steps");
    else if (idx > 0) setIdx(idx - 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (!lead.name.trim() || !lead.email.trim() || !lead.phone.trim()) { setError("Please fill in your name, email and mobile."); return; }
    if (!lead.consent) { setError("Please tick the box so the academy team can contact you about your plan."); return; }
    setBusy(true);
    try {
      const r = await submitLead({
        name: lead.name.trim(), email: lead.email.trim(), phone: lead.phone.trim(),
        intent: "gym_callback", source: GYM_PLANNER_SOURCE, gymSlug: c.gymSlug,
        extra: { answers, consentAt: new Date().toISOString() },
        _sec: sec.payload(),
      });
      if (!r.ok) { setError(r.message); return; }
      trackEvent("gym_planner_complete", { gym: c.gymSlug });
      setPlan(gymPlan(answers as GymPlannerAnswers, c.gymName));
      setPhase("plan");
      window.scrollTo({ top: 0 });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen text-white" style={{ backgroundColor: c.heroBg ?? "#000" }}>
      <GymPartnerPixel pixelId={p.metaPixelId} />
      <header className="relative z-10 mx-auto flex max-w-2xl items-center gap-4 px-5 py-5">
        <Image src={p.logo} alt={c.logoAlt ?? c.gymName} width={c.logoWidth ?? 52} height={c.logoHeight ?? 52} priority className="h-9 w-auto" />
        <p className="text-xs font-semibold uppercase tracking-widest text-white/60">PT Academy</p>
      </header>

      <main className="mx-auto max-w-2xl px-5 pb-14">
        <sec.Honeypot />

        {phase === "intro" && (
          <div>
            <div className="relative -mx-5 aspect-[4/3] overflow-hidden sm:mx-0 sm:aspect-[16/9] sm:rounded-2xl">
              <Image src={p.heroImage.src} alt={p.heroImage.alt} fill priority sizes="(min-width: 672px) 632px, 100vw" className="object-cover" />
              <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, transparent 45%, ${c.heroBg ?? "#000"} 100%)` }} />
            </div>
            <div className="relative -mt-10 text-center">
              <p className="mb-3 text-xs font-bold uppercase tracking-widest" style={{ color: onDark }}>{newYear ? "Free 2027 PT career plan" : "Free PT career plan"}</p>
              <h1 className="mb-4 text-balance text-4xl font-black uppercase leading-none md:text-5xl">{headline}</h1>
              <p className="mx-auto mb-6 max-w-xl text-base leading-relaxed text-white/75">
                Answer 5 quick questions and get a plan built around your life: when you could start, when you could be qualified and what it costs. Takes about a minute.
              </p>
              <button id="gp-start" type="button" onClick={begin} className={`w-full sm:w-auto ${PRIMARY}`} style={{ backgroundColor: accent }}>
                {newYear ? "Build my 2027 plan" : "Build my plan"}
              </button>
              <p className="mt-3 text-sm text-white/60">Level 2 and Level 3, Ofqual regulated and CIMSPA recognised</p>
            </div>
            <section className="mt-12">
              <h2 className="mb-4 text-center text-lg font-black uppercase">Inside {c.gymName}</h2>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {p.gallery.map((g) => (
                  <div key={g.src} className="relative aspect-[8/7] overflow-hidden rounded-xl">
                    <Image src={g.src} alt={g.alt} fill sizes="(min-width: 640px) 205px, 48vw" className="object-cover" />
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {phase === "steps" && (
          <div className="pt-4">
            <Progress current={idx + 1} total={GYM_PLANNER_STEPS.length} color={accent} />
            <h2 className="mb-5 text-2xl font-black leading-tight md:text-3xl">{QUESTIONS[step].title}</h2>
            <div className="mb-6 grid gap-2.5">
              {(QUESTIONS[step].options as readonly (readonly [string, string])[]).map(([value, label]) => {
                const on = answers[step] === value;
                return (
                  <button key={value} id={`gp-${step}-${value}`} type="button" aria-pressed={on}
                    onClick={() => setAnswers({ ...answers, [step]: value })}
                    className={`rounded-xl border px-4 py-4 text-left text-base font-semibold ${FOCUS} ${on ? "text-white" : "border-white/15 text-white/80 hover:border-white/40"}`}
                    style={on ? { borderColor: accent, backgroundColor: `${accent}33` } : undefined}>
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-3">
              {idx > 0 && <button type="button" onClick={back} className={SECONDARY}>Back</button>}
              <button id="gp-next" type="button" onClick={next} disabled={!answers[step]} className={PRIMARY} style={{ backgroundColor: accent }}>Continue</button>
            </div>
          </div>
        )}

        {phase === "details" && (
          <form onSubmit={submit} noValidate className="grid gap-3 pt-4">
            <h2 className="text-2xl font-black leading-tight md:text-3xl">Your plan is ready. Who&apos;s it for?</h2>
            <p className="text-white/75">You&apos;ll see it straight away. Then the {c.gymName} academy team will get in touch to talk it through.</p>
            <label htmlFor="gp-name" className="sr-only">Your name</label>
            <input id="gp-name" name="name" autoComplete="name" required maxLength={100} placeholder="Your name" className={INPUT} value={lead.name} onChange={(e) => setLead({ ...lead, name: e.target.value })} />
            <label htmlFor="gp-email" className="sr-only">Email address</label>
            <input id="gp-email" name="email" type="email" autoComplete="email" required placeholder="Email address" className={INPUT} value={lead.email} onChange={(e) => setLead({ ...lead, email: e.target.value })} />
            <label htmlFor="gp-phone" className="sr-only">Mobile</label>
            <input id="gp-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="Mobile (07…)" className={INPUT} value={lead.phone} onChange={(e) => setLead({ ...lead, phone: e.target.value })} />
            <label htmlFor="gp-consent" className="flex items-start gap-3 text-sm leading-relaxed text-white/75">
              <input id="gp-consent" type="checkbox" className={`mt-1 h-5 w-5 shrink-0 ${FOCUS}`} style={{ accentColor: accent }} checked={lead.consent} onChange={(e) => setLead({ ...lead, consent: e.target.checked })} />
              <span>{gymPlannerConsent(c.gymName)} <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline">Privacy policy</a></span>
            </label>
            {error && <p role="alert" className="rounded-lg bg-white px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}
            <div className="mt-2 flex gap-3">
              <button type="button" onClick={back} className={SECONDARY}>Back</button>
              <button id="gp-submit" type="submit" disabled={busy} className={PRIMARY} style={{ backgroundColor: accent }}>{busy ? "Building your plan…" : "Show my plan"}</button>
            </div>
          </form>
        )}

        {phase === "plan" && plan && (
          <div className="grid gap-4 pt-4">
            <h1 className="text-3xl font-black uppercase leading-tight md:text-4xl">Your {newYear ? "2027 " : ""}PT plan{first ? `, ${first}` : ""}</h1>
            <p className="text-xl font-semibold" style={{ color: onDark }}>{plan.headline}</p>
            <Block label="Your goal" color={onDark}>{plan.goal}</Block>
            <Block label="Your timeline" color={onDark}>
              <ul className="grid gap-1">
                <li><b>Start:</b> {plan.timeline.start}</li>
                <li><b>Study:</b> {plan.timeline.qualify}</li>
                {plan.timeline.qualifyBy && <li><b>Could be qualified by:</b> around {plan.timeline.qualifyBy}, if you keep to your study hours</li>}
              </ul>
            </Block>
            <Block label={`Your biggest concern: ${plan.concern.title}`} color={onDark}>{plan.concern.answer}</Block>
            <div className="relative aspect-[16/9] overflow-hidden rounded-xl">
              <Image src={p.planImage.src} alt={p.planImage.alt} fill sizes="(min-width: 672px) 632px, 100vw" className="object-cover" />
            </div>
            <Block label="What you get" color={onDark}>
              Level 2 Gym Instructor and Level 3 Personal Trainer in one course, Ofqual regulated and CIMSPA recognised. A personal tutor and business training are included.
            </Block>
            <section className="rounded-xl border-2 p-6 text-center" style={{ borderColor: accent }}>
              <p className="text-5xl font-black">{COURSE_PRICE_LABEL}</p>
              <p className="mt-1 text-white/75">paid in full, or {MONTHLY_PRICE_LABEL} a month for {MONTHLY_PAYMENTS} months</p>
              <GymCtaLink href={`${c.canonicalPath}/enrol`} source="gym-planner-result" action="enrol" gym={c.gymSlug} className={`mt-5 block ${PRIMARY}`} style={{ backgroundColor: accent }}>Enrol now</GymCtaLink>
              <a href={c.canonicalPath} data-cta="academy" className={`mt-3 block ${SECONDARY}`}>See the {c.gymName} academy</a>
            </section>
            <p className="text-center text-white/75">Not ready yet? You don&apos;t need to do anything. The academy team will be in touch, so ask them whatever you like.</p>
          </div>
        )}
      </main>

      <footer className="border-t border-white/10 px-6 py-6 text-center text-xs text-white/50">
        <NapLine className="mb-2" linkClassName="underline" />
        <p><a href="/terms" className="underline">Terms</a> · <a href="/privacy" className="underline">Privacy</a></p>
      </footer>
    </div>
  );
}

function Progress({ current, total, color }: { current: number; total: number; color: string }) {
  return (
    <div className="mb-7">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/60">Question {current} of {total}</p>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="h-full transition-all duration-300" style={{ width: `${(current / total) * 100}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function Block({ label, color, children }: { label: string; color: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-white/10 bg-black/25 p-5">
      <h2 className="mb-2 text-xs font-bold uppercase tracking-widest" style={{ color }}>{label}</h2>
      <div className="leading-relaxed text-white/85">{children}</div>
    </section>
  );
}
