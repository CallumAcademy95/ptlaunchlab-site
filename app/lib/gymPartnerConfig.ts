// ─── Gym Partner Config ───────────────────────────────────────────────────────
// One config object per gym partner. Pass to GymAcademyPage + GymAcademyEnrol.
// ─────────────────────────────────────────────────────────────────────────────

export interface GymConfig {
  // ── Identity
  gymName: string;           // e.g. "6fit Gyms"
  // Stable partner join key (pp_partners.slug) — the SAME value the gym's
  // /enrol page sends as gymSlug. Not the route slug: route "ebor-fitness" is
  // gymSlug "ebor". Used by the "ring me" form and the member saving lookup.
  gymSlug: string;
  logoUrl: string;           // External logo URL or /public path
  logoAlt?: string;          // Alt text (defaults to gymName)
  // Set BOTH for a wide wordmark logo — it then renders at a fixed height with
  // width auto, instead of being forced into the default 52×52 square. Square
  // marks should omit these and keep the original rounded-tile treatment.
  logoWidth?: number;        // intrinsic px width of the asset
  logoHeight?: number;       // intrinsic px height of the asset

  // ── Branding
  primaryColor: string;      // Accent for light backgrounds (buttons, check marks on white sections)
  darkAccent?: string;       // Accent for dark backgrounds (hero text, dark-section checks). Defaults to primaryColor
  sectionBg?: string;        // Full-bleed section backgrounds (defaults to primaryColor)
  heroBg?: string;           // Hero background color (defaults to "#000000")

  // ── Hero copy
  heroHeadline: string[];    // Each string = one line of the h1 (last line gets primaryColor)
  heroSubline?: string;      // e.g. "Train. Qualify. Earn."
  location?: string;         // e.g. "Bradford's best gym"

  // ── Pricing
  // Every gym sells the same two plans at the same prices (app/lib/pricing.ts):
  // £999.99 in full or 10 × £99.99 a month. No promo code, "was" price or
  // per-gym Stripe link — partner attribution is gym_slug in checkout metadata
  // from the gym's own enrol page.
  //
  // The ONE exception is an optional member saving the gym funds out of its own
  // commission (v4.1 ladder): pay-in-full only, £25 steps up to £100, applied
  // automatically on that gym's own pages — no code box. It only shows if the
  // Stripe coupon for that exact amount is configured
  // (STRIPE_MEMBER_SAVING_COUPON_<pence>); otherwise no saving is shown or
  // given. See app/lib/partnerCommission.ts.
  memberSavingPence?: number;

  // ── Positioning section — required, gym-specific copy
  positioningSubline: string;   // under "This Is The X PT Academy" heading
  whyThisGymHeading: string;    // h2 above the stats strip
  gymIntro?: string;            // optional line under "Not a classroom. Not just videos."

  // ── Why this gym (stats strip)
  stats: { value: string; label: string }[];

  // ── Why this gym (bullet list)
  gymHighlights: string[];

  // ── Optional affiliation badge, shown under the highlights (e.g. an
  //    association the gym hosts). Never in the hero: that is the gym's own logo.
  affiliation?: {
    logoUrl: string;   // square, transparent outside the badge
    alt: string;
    caption: string;   // one line, e.g. "Home of the 3DBA"
    detail?: string;   // optional second line
  };

  // ── Optional sales-page block (spec 2026-10-28). When set, the hero becomes
  //    a photo with this copy and the generic HOOK/POSITIONING sections are
  //    replaced by the gym's own coaching story, member quotes and path.
  //    Gyms without it render exactly as before.
  salesPage?: GymSalesPage;

  // ── Optional short planner at <canonicalPath>/plan, the page the gym's own
  //    Meta ads point at (app/components/GymPlanner.tsx).
  planner?: {
    logo: string;                              // /public path, for the dark header
    heroImage: { src: string; alt: string };
    planImage: { src: string; alt: string };
    gallery: { src: string; alt: string }[];
    metaPixelId?: string;                      // the GYM's pixel, loaded on /plan only
  };

  // ── SEO
  metaTitle: string;
  metaDescription: string;
  canonicalPath: string;     // e.g. "/6fit-academy"
}

export interface GymSalesPage {
  heroImage: string;            // /public path, landscape
  heroImageAlt: string;
  heroHeadline: string[];       // h1 lines; the last line takes darkAccent
  heroSubline: string;          // sentence case, replaces heroSubline in the hero
  coaching: {
    heading: string;
    intro: string;
    cards: { image: string; imageAlt: string; title: string; body: string }[]; // exactly 3
    closingLine: string;
  };
  quotesHeading: string;
  quotes: { text: string; attribution: string }[];   // verbatim from the gym's reviews, 1–3
  quotesSource: string;         // URL the quotes are copied from
  path: { heading: string; steps: string[] };       // 3–5 steps
  community: { image: string; imageAlt: string; line: string };
}
