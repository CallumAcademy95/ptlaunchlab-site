// The week view's "Today's calls" strip (spec 2026-12-29). Pure.
export type TodayRow = { id: string; start_at: string; name: string; consultation_id: string | null; status: string };
export type TodayCall = { id: string; time: string; firstName: string; ringAsk: boolean; consultationId: string | null };

const ukDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(d);
const ukTime = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

export function todaysCalls(rows: TodayRow[], ringAskIds: Set<string>, now: Date): TodayCall[] {
  const today = ukDay(now);
  return rows
    .filter((r) => r.status === "booked" && ukDay(new Date(r.start_at)) === today)
    .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))
    .map((r) => ({
      id: r.id,
      time: ukTime(new Date(r.start_at)),
      firstName: r.name.trim().split(/\s+/)[0] || "Lead",
      ringAsk: !!r.consultation_id && ringAskIds.has(r.consultation_id),
      consultationId: r.consultation_id,
    }));
}
