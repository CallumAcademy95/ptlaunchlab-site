import type { GymConfig } from "@/app/lib/gymPartnerConfig";

// Added 2 Dec 2026, the day Backstreet Dojo Ltd signed agreement v4.2
// (Antony Newman, Director). Built from their public site
// (backstreetdojo.co.uk): the copy uses their own facts and words, and nothing
// here is invented. A family-run martial arts academy in Hanworth, West London,
// not a commercial gym, so the page leans on the coaching culture.
export const backstreetDojoAcademy: GymConfig = {
  gymName: "Backstreet Dojo",
  gymSlug: "backstreet-dojo", // commission join key — must match the enrol page; never change
  memberSavingPence: 0,  // optional gym-funded saving on pay-in-full (0, 2500, 5000, 7500 or 10000)
  // Their round cobra badge ("Respect Mind Body, Est. 1970"): red, black and a
  // white disc on transparent, so it reads on the dark hero as it is. Square.
  logoUrl: "/gym-logos/backstreet-dojo.png",
  logoAlt: "Backstreet Dojo",
  logoWidth: 480,
  logoHeight: 480,

  // Their badge is pure red (#FF0000) and black on a near-black site (#1F1F1F).
  // Pure red only carries white text at 4.0:1, so buttons use a deeper red
  // (5.7:1); the pure red is kept for accents on the dark hero (4.7:1).
  primaryColor: "#D10000",
  darkAccent: "#FF0000",
  heroBg: "#111111",
  sectionBg: "#1F1F1F",

  heroHeadline: [
    "Become a Qualified",
    "Personal Trainer",
    "At Backstreet Dojo",
  ],
  heroSubline: "Train. Qualify. Earn.",
  location: "Hanworth, West London",

  positioningSubline:
    "Built inside Backstreet Dojo, a family-run academy where coaching has been the whole point since 1970.",
  whyThisGymHeading: "Learn Inside Backstreet Dojo",
  gymIntro:
    "You qualify in a building full of coaches: black belts, fighters and experienced PTs, with a strength and conditioning room alongside the mats.",

  stats: [
    { value: "1970",   label: "Family-Run Since" },
    { value: "4",      label: "Training Spaces, Mats to S&C" },
    { value: "50+",    label: "Years Coaching, Head Coach" },
    { value: "All",    label: "Ages and Abilities" },
  ],

  gymHighlights: [
    "A family-run martial arts academy, established in 1970, where coaching is what everyone in the building does",
    "Four training spaces: the main dojo, a BJJ room, a K1 kickboxing area and a strength and conditioning room",
    "Coached by black belts and experienced PTs, including a British No-Gi Open gold medallist",
    "Classes for kids, teens and adults across BJJ, MMA, K1, Muay Thai and TE-AT-SU",
  ],

  metaTitle: "Backstreet Dojo PT Academy Hanworth | Become a Qualified Personal Trainer",
  metaDescription:
    "Train, qualify and earn at Backstreet Dojo in Hanworth. Get your Level 2 & 3 PT qualification here, paid in full or monthly. Mentorship included.",
  canonicalPath: "/backstreet-dojo-academy",
};
