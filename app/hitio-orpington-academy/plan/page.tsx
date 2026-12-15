import type { Metadata } from "next";
import GymPlanner from "@/app/components/GymPlanner";
import { gymPlannerHeadline, isNewYearSeason } from "@/app/lib/gymPlanner";
import { hitioOrpingtonAcademy as config } from "@/app/lib/gyms/hitio-orpington-academy";

export const metadata: Metadata = {
  title: { absolute: "Free PT Career Plan | HITIO PT Academy Orpington" },
  description: "Answer 5 quick questions and see when you could start, when you could be qualified and what it costs.",
  alternates: { canonical: `https://ptlaunchlab.co.uk${config.canonicalPath}/plan` },
  robots: { index: false, follow: true },
  openGraph: {
    title: "Your free PT career plan | HITIO PT Academy Orpington",
    description: "5 quick questions. See when you could start, when you could be qualified and what it costs.",
    url: `https://ptlaunchlab.co.uk${config.canonicalPath}/plan`,
    images: [config.planner!.heroImage.src],
    type: "website",
  },
};

// The ad's utm_content picks the heading, so the page carries on from the ad.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).utm_content;
  const newYear = isNewYearSeason();
  return <GymPlanner config={config} headline={gymPlannerHeadline(Array.isArray(raw) ? raw[0] : raw, newYear)} newYear={newYear} />;
}
