import type { Metadata } from "next";
import EnrolmentFlow from "@/app/enrol/EnrolmentFlow";
import { memberSavingForGym } from "@/app/lib/gyms";

export const metadata: Metadata = {
  title: "Enrol | Backstreet Dojo PT Academy Hanworth",
  description:
    "Start your Level 2 & 3 PT qualification today — pay in full or monthly.",
  robots: { index: false },
};

// ─── Backstreet Dojo partner config ──────────────────────────────────────────
// gymSlug is the stable join key and must NEVER change: every sale ever
// attributed to this partner is keyed on it. gymReferral is display only.
const BACKSTREET_DOJO_PARTNER = {
  gymSlug: "backstreet-dojo",
  gymReferral: "Backstreet Dojo",
};

export default function BackstreetDojoEnrolPage() {
  return (
    <div className="min-h-screen bg-[#061F36]">
      {/* Branded top bar — replaces Nav. Black, to match their site; the
          round badge carries its own white disc. */}
      <div className="bg-black border-b border-white/10 px-6 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/gym-logos/backstreet-dojo.png"
              alt="Backstreet Dojo"
              width={40}
              height={40}
            />
            <div>
              <p className="text-white font-black text-sm uppercase leading-none">Backstreet Dojo PT Academy</p>
              <p className="text-white/40 text-[10px] mt-0.5">Hanworth</p>
            </div>
          </div>
        </div>
      </div>

      {/* Enrolment flow — referral pre-set */}
      <EnrolmentFlow
        partner={BACKSTREET_DOJO_PARTNER}
        standalone
        memberSavingPence={memberSavingForGym(BACKSTREET_DOJO_PARTNER.gymSlug).savingPence}
      />

      {/* Minimal footer */}
      <div className="bg-[#061F36] border-t border-[#1A3A5C] py-6 px-6 text-center">
        <p className="text-[#4A6280] text-xs">
          PT Launch Lab · NCFE Accredited Centre No. 9002788 ·{" "}
          <a href="/terms" className="hover:text-[#8CA3BF] transition-colors">Terms</a>
          {" "}·{" "}
          <a href="/privacy" className="hover:text-[#8CA3BF] transition-colors">Privacy</a>
        </p>
      </div>
    </div>
  );
}
