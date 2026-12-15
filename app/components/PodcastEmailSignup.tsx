"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { trackEvent } from "@/app/lib/gtag";
import { useFormSecurity } from "@/app/lib/security/client";
import { EMAIL_SIGNUP_EVENT, EMAIL_SIGNUP_META_EVENT } from "@/app/lib/podcastTracking";

const FIELD =
  "w-full min-h-[48px] rounded-xl border border-white/10 bg-deep px-4 py-3 text-base text-white placeholder-soft/50 focus:outline-none focus:border-gold/60 transition-colors";

/** "Get new episodes by email": first name + email into the MailerLite podcast
 * group. Counted as podcast_email_signup, never as a Lead. */
export default function PodcastEmailSignup({ episode, placement }: { episode: string; placement: string }) {
  const uid = useId();
  const sec = useFormSecurity();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state !== "idle") return;
    const form = new FormData(e.currentTarget);
    const payload = { name: form.get("name"), email: form.get("email"), [sec.SEC_KEY]: sec.payload() };
    setError("");
    setState("busy");
    try {
      const res = await fetch("/api/podcast-signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setError(data?.error || "Sorry, that didn't work. Please try again.");
        setState("idle");
        return;
      }
      setState("done");
      if (data.added) {
        const params = { episode, placement };
        trackEvent(EMAIL_SIGNUP_EVENT, params);
        try {
          if (typeof window.fbq === "function") window.fbq("trackCustom", EMAIL_SIGNUP_META_EVENT, params);
        } catch {}
      }
    } catch {
      setError("Sorry, that didn't work. Please check your connection and try again.");
      setState("idle");
    }
  }

  return (
    <section className="bg-base py-10 md:py-14 px-5 md:px-6" aria-labelledby={`${uid}-heading`}>
      <div className="max-w-3xl mx-auto rounded-2xl border border-gold/30 bg-card p-6 md:p-8">
        <h2 id={`${uid}-heading`} className="font-display font-extrabold text-2xl md:text-3xl text-white leading-tight tracking-tight mb-2">
          Get new episodes by email
        </h2>
        {state === "done" ? (
          <p role="status" className="text-soft/80 text-base leading-relaxed">
            Thanks, you&apos;re on the list. We&apos;ll email you when there&apos;s a new episode.
          </p>
        ) : (
          <>
            <p className="text-soft/70 text-base leading-relaxed mb-5">
              We&apos;ll send you each new episode, plus a few of our favourites you may have missed.
            </p>
            <form onSubmit={onSubmit} className="relative">
              <sec.Honeypot />
              <div className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto] md:items-end">
                <div>
                  <label htmlFor={`${uid}-name`} className="block text-soft/70 text-sm font-semibold mb-1.5">First name</label>
                  <input id={`${uid}-name`} name="name" autoComplete="given-name" required maxLength={60} className={FIELD} />
                </div>
                <div>
                  <label htmlFor={`${uid}-email`} className="block text-soft/70 text-sm font-semibold mb-1.5">Email</label>
                  <input id={`${uid}-email`} name="email" type="email" autoComplete="email" required maxLength={254} className={FIELD} />
                </div>
                <button
                  type="submit"
                  disabled={state === "busy"}
                  aria-busy={state === "busy"}
                  className="min-h-[48px] px-7 rounded-full bg-gold text-deep font-bold text-base hover:brightness-110 transition-all disabled:opacity-60"
                >
                  {state === "busy" ? "Signing up…" : "Sign me up"}
                </button>
              </div>
              {error && <p role="alert" className="mt-3 text-sm font-semibold text-red-300">{error}</p>}
              <p className="mt-4 text-soft/60 text-sm leading-relaxed">
                We may also send the odd PT Launch Lab update. Unsubscribe any time. See our{" "}
                <Link href="/privacy" className="underline hover:text-gold">privacy policy</Link>.
              </p>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
