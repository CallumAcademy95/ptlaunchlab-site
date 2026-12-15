// The short career planner a partner gym advertises as its own: five questions,
// details, then a plan that leads to that gym's academy and enrol pages.
//
// It is NOT /career-planner with a logo swap. That page's leads get PT Launch Lab
// emails and a WhatsApp opener with our own enrol link, which would lose the gym
// its commission. These leads go through /api/lead as gym_callback (source
// "gym_planner") with the gym's slug, so they reach our team and nothing else.
// Pure: no `@/` imports, so node --test can load it.
import {
  BLOCKER_VALUES, HOURS_VALUES, JOB_FROM, JOB_VALUES, QUESTIONS, TIMEFRAME_VALUES, WHY_VALUES,
  computeCareerPlanV2, isNewYearSeason,
  type Blocker, type Hours, type Job, type Timeframe, type Why,
} from "./careerPlannerV2.ts";

export const GYM_PLANNER_SOURCE = "gym_planner";
export const GYM_PLANNER_STEPS = ["why", "job", "timeframe", "blocker", "hours"] as const;
export type GymPlannerStep = (typeof GYM_PLANNER_STEPS)[number];
export interface GymPlannerAnswers { why: Why; job: Job; timeframe: Timeframe; blocker: Blocker; hours: Hours }

const VALUES: Record<GymPlannerStep, readonly string[]> = {
  why: WHY_VALUES, job: JOB_VALUES, timeframe: TIMEFRAME_VALUES, blocker: BLOCKER_VALUES, hours: HOURS_VALUES,
};

/**
 * Shown by the tick box and recorded with the lead. It names PT Launch Lab because
 * people must know who will be contacting them. Everywhere else it is the gym's academy.
 */
export function gymPlannerConsent(gymName: string): string {
  return `OK for the ${gymName} academy team to call, text, WhatsApp or email me about my plan and the course. PT Launch Lab provides the course and runs the academy team. I can opt out at any time.`;
}

// The ad's own question becomes the page heading. Only these fixed strings are ever shown.
const HEADLINES: [RegExp, string][] = [
  [/^after30(_|$)/, "Is becoming a PT worth it after 30?"],
  [/^fulltime(_|$)/, "Is becoming a PT worth it if you work full time?"],
  [/^worthit(_|$)/, "Is becoming a PT actually worth it?"],
];
export function gymPlannerHeadline(utmContent: unknown, newYear: boolean): string {
  const v = typeof utmContent === "string" ? utmContent.trim().toLowerCase() : "";
  return HEADLINES.find(([re]) => re.test(v))?.[1]
    ?? (newYear ? "Is 2027 the year you become a PT?" : "Could personal training be your next career?");
}

export interface GymPlan {
  headline: string;
  goal: string;
  timeline: { start: string; qualify: string; qualifyBy: string | null };
  concern: { title: string; answer: string };
}

export function gymPlan(a: GymPlannerAnswers, gymName: string, now: Date = new Date()): GymPlan {
  // Same dates as the main planner. Goal, training, region and payment are not asked
  // here and nothing shown below depends on them.
  const base = computeCareerPlanV2({
    ...a, blockerNote: null, goal: "part_time", training: "regular", region: "", town: "", payment: "unsure",
  }, now);
  const answer: Record<Blocker, string> = {
    cost: "You can pay in full or spread it over 10 monthly payments, the first taken when you enrol. Both are below.",
    time: base.concern.answer,
    confidence: base.concern.answer,
    clients: "The course includes business training: working out who you want to coach, how you'll reach them and what to offer.",
    where_to_start: `This plan is the start. The ${gymName} academy team will ring you to talk through what comes next.`,
    other: "Tell the academy team when they ring you. If it's not right for you, they'll say so.",
  };
  return {
    headline: base.headline,
    goal: `Go from ${JOB_FROM[a.job]} to a qualified Personal Trainer, studying online around your week.`,
    timeline: { start: base.timeline.start, qualify: base.timeline.qualify, qualifyBy: base.timeline.qualifyBy },
    concern: { title: base.concern.title, answer: answer[a.blocker] },
  };
}

/** The answers as plain text for our team. Only known values are used, so nothing typed by a visitor gets through. */
export function gymPlannerSummary(answers: unknown): string {
  const a = (answers && typeof answers === "object" ? answers : {}) as Record<string, unknown>;
  return GYM_PLANNER_STEPS.flatMap((step) => {
    const v = a[step];
    if (typeof v !== "string" || !VALUES[step].includes(v)) return [];
    const label = (QUESTIONS[step].options as readonly (readonly [string, string])[]).find(([k]) => k === v)?.[1];
    return label ? [`${SHORT[step]}: ${label}`] : [];
  }).join(" | ");
}
const SHORT: Record<GymPlannerStep, string> = { why: "Why", job: "Work now", timeframe: "Start", blocker: "Worry", hours: "Study hours" };

export { isNewYearSeason };
