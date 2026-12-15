import type { GymConfig } from "@/app/lib/gymPartnerConfig";

export const hitioOrpingtonAcademy: GymConfig = {
  gymName: "HITIO Gym Orpington",
  gymSlug: "hitio-orpington",       // commission join key — must match the enrol page; never change
  memberSavingPence: 0,  // optional gym-funded saving on pay-in-full (0, 2500, 5000, 7500 or 10000)
  logoUrl: "https://www.hitiogym.com/wp-content/uploads/2019/01/hitio_gym_logo1.png",
  logoAlt: "HITIO Gym Orpington",
  // Both dimensions are REQUIRED. The wordmark is 168×46; with either missing,
  // GymConfig falls back to the 52×52 square tile and crushes it.
  logoWidth: 168,
  logoHeight: 46,

  // Their own palette, read off the live site's theme config rather than eyeballed.
  primaryColor: "#e70034",  // their button colour — carries white text legibly
  darkAccent: "#ed4b51",    // lifts the hero accent line off the near-black hero
  heroBg: "#1a1a23",        // their own background, not a generic black

  heroHeadline: [
    "Become a Qualified",
    "Personal Trainer",
    "At HITIO Gym Orpington",
  ],
  heroSubline: "Train. Qualify. Earn.",
  location: "Orpington, South East London",

  // Positioning leans on what is actually distinctive here — a family-run
  // martial arts and fitness gym with a real coaching culture already in the
  // building. Equipment lists are what every other gym page says.
  positioningSubline:
    "Built inside HITIO Gym Orpington, a family-run gym where coaching is already what the place does.",
  whyThisGymHeading: "Learn Inside HITIO Gym Orpington",
  gymIntro:
    "You qualify on a floor that already runs coached sessions every day, from fitness boxing and kickboxing to strength and conditioning.",

  stats: [
    { value: "5am",     label: "Open From, Seven Days" },
    { value: "Classes", label: "Fitness Boxing & Kickboxing" },
    { value: "Studio",  label: "Dedicated Group Training Space" },
    { value: "3hrs",    label: "Free Parking On Site" },
  ],

  gymHighlights: [
    "A family-run gym that coaches every day: fitness boxing, kickboxing, and strength and conditioning",
    "Full free-weight, cardio and functional training zones, plus a dedicated group training studio",
    "Open from 5am seven days a week, so client sessions fit around whatever else you do",
    "Three hours' free parking with EV charging, and strong bus links into Orpington",
  ],

  // Photos are HITIO's own: three from Manisha, the rest from hitiogym.com/gym/orpington.
  planner: {
    logo: "/gym-logos/hitio-orpington.png",
    heroImage: { src: "/gym-photos/hitio-orpington/floor.webp", alt: "The functional training floor at HITIO Gym Orpington" },
    planImage: { src: "/gym-photos/hitio-orpington/studio.webp", alt: "The group training studio at HITIO Gym Orpington" },
    gallery: [
      { src: "/gym-photos/hitio-orpington/track.webp", alt: "Sprint track and squat racks" },
      { src: "/gym-photos/hitio-orpington/dumbbells.webp", alt: "Dumbbell racks" },
      { src: "/gym-photos/hitio-orpington/studio.webp", alt: "Group training studio with a punch bag" },
      { src: "/gym-photos/hitio-orpington/racks.webp", alt: "Functional training area" },
      { src: "/gym-photos/hitio-orpington/machines.webp", alt: "Resistance machines" },
      { src: "/gym-photos/hitio-orpington/treadmills.webp", alt: "Treadmills" },
    ],
    // metaPixelId: add HITIO's own ID here when they send it.
  },

  metaTitle: "HITIO PT Academy Orpington | Become a Qualified Personal Trainer",
  metaDescription:
    "Train, qualify and earn at HITIO Gym Orpington. Get your Level 2 & 3 PT qualification here, paid in full or monthly. Mentorship included.",
  canonicalPath: "/hitio-orpington-academy",
};
