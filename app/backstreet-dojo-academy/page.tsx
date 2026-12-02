import type { Metadata } from "next";
import GymAcademyPage from "@/app/components/GymAcademyPage";
import { backstreetDojoAcademy } from "@/app/lib/gyms/backstreet-dojo-academy";

const config = backstreetDojoAcademy;

export const metadata: Metadata = {
  title: config.metaTitle,
  description: config.metaDescription,
  alternates: { canonical: `https://ptlaunchlab.co.uk${config.canonicalPath}` },
  robots: { index: false, follow: true },
};

export default function BackstreetDojoAcademyPage() {
  return <GymAcademyPage config={config} />;
}
