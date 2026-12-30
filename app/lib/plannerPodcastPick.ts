// app/lib/plannerPodcastPick.ts
// One podcast episode per Career Planner lead, from a fixed table (no AI): worry
// first, then job, then goal (spec 2026-12-30-planner-booking-v2-design.md §5).
// Pure and client-safe. Episode 7 is left out on purpose (income talk and an old
// course-spaces plug), as are before/after, addiction, money and pricing episodes.
// Links are plain YouTube watch URLs: no timestamp until one is checked against
// the upload. Guests must agree to being recommended before PLANNER_PODCAST_PICK is on.
import type { PlannerAnswers } from "./careerPlannerV2.ts";

export type PickEpisode = { id: string; slug: string; ep: number; title: string };

export const PICK_EPISODES = {
  josh: { id: "rvJz8mCylFQ", slug: "from-architect-to-online-personal-trainer-quitting-a-career-to-coach", ep: 42, title: "From Architect to Online Personal Trainer: Quitting a Career to Coach" },
  luke: { id: "yEA0H--cfUU", slug: "what-new-personal-trainers-should-do-in-their-first-3-months", ep: 43, title: "What New Personal Trainers Should Do in Their First 3 Months" },
  gemma: { id: "pAm1jvDKRM0", slug: "how-gemma-left-her-corporate-job-to-become-a-personal-trainer", ep: 12, title: "How Gemma Left Her Corporate Job to Become a Personal Trainer" },
  maria: { id: "Z6eogOvRtw0", slug: "from-icu-nurse-to-fitness-business-marias-career-change", ep: 28, title: "From ICU Nurse to Fitness Business: Maria's Career Change" },
  marines: { id: "l5SsHmySSEs", slug: "royal-marines-and-afghanistan-to-personal-trainer-the-truth-about-this-industry", ep: 31, title: "Royal Marines & Afghanistan to Personal Trainer — The Truth About This Industry" },
  puregym: { id: "t8yzdFTxZss", slug: "what-puregym-looks-for-when-hiring-personal-trainers-mac-livock", ep: 8, title: "What PureGym Looks for When Hiring Personal Trainers — Mac Livock" },
} as const satisfies Record<string, PickEpisode>;

type Key = keyof typeof PICK_EPISODES;
export type PickRule = "worry" | "job" | "goal";
export type PodcastPick = { episode: PickEpisode; rule: PickRule; reason: string; url: string };

const BY_WORRY: Partial<Record<PlannerAnswers["blocker"], [Key, string]>> = {
  time: ["josh", "You said finding the time is your biggest worry. Josh built his coaching business alongside his architecture job."],
  confidence: ["josh", "You said you're not sure you'd be good enough. Josh talks about going from an unconfident teenager to a coach people trust."],
  clients: ["luke", "You asked about finding clients. Luke Whiston, founder of PT Mentor Hub, covers how new PTs get clients when the gym isn't feeding them leads."],
  where_to_start: ["gemma", "Not sure where to start? Gemma talks through how she left her corporate job to become a PT."],
};
const BY_JOB: Partial<Record<PlannerAnswers["job"], [Key, string]>> = {
  desk: ["gemma", "You're in an office job now. Gemma left her corporate job to become a PT."],
  health: ["maria", "You work in health or care. Maria went from ICU nurse to running a fitness business."],
  forces: ["marines", "You're from the forces. This episode is one Royal Marine's route into personal training."],
};
const ALONGSIDE: [Key, string] = ["luke", "You want PT alongside other work. Luke covers what to do in your first three months as a new PT."];
const BY_GOAL: Record<PlannerAnswers["goal"], [Key, string]> = {
  full_time: ["puregym", "You want PT to be a full-time career. Here's what PureGym looks for when it hires PTs."],
  part_time: ALONGSIDE,
  side_income: ALONGSIDE,
  alongside: ALONGSIDE,
  not_sure: ["gemma", "Not sure yet? Gemma talks through how she decided to leave her corporate job for PT."],
};

export function podcastPick(a: Pick<PlannerAnswers, "blocker" | "job" | "goal">): PodcastPick {
  const hit: [[Key, string] | undefined, PickRule][] = [[BY_WORRY[a.blocker], "worry"], [BY_JOB[a.job], "job"], [BY_GOAL[a.goal] ?? BY_GOAL.not_sure, "goal"]];
  const [[key, reason], rule] = hit.find(([h]) => h) as [[Key, string], PickRule];
  const episode = PICK_EPISODES[key];
  return { episode, rule, reason, url: `https://www.youtube.com/watch?v=${episode.id}` };
}
