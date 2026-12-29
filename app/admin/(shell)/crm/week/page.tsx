import type { Metadata } from "next";
import Link from "next/link";
import { AdminPage, PageHeader, Notice } from "../../ui/praxel";
import { loadWeek, mondayOf, busyClashMoves } from "@/app/lib/diary/week-data";
import { createGoogleDiaryDeps } from "@/app/lib/diary/diary-google";
import { londonDate } from "@/app/lib/booking/london";
import { getSupabaseAdmin } from "@/app/lib/supabase-admin";
import { todaysCalls, type TodayCall, type TodayRow } from "@/app/lib/diary/todays-calls";
import WeekClient from "./WeekClient";

export const metadata: Metadata = { title: "Week — PT Launch Lab admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
// Google + Supabase + Claude round trips can exceed the default; server actions on this page inherit it.
export const maxDuration = 60;
const todayLondon = () => londonDate(Date.now());

// Today's booked calls, whichever week is on screen. A failed ring-ask read only drops the badge.
async function loadTodaysCalls(): Promise<TodayCall[]> {
  const db = getSupabaseAdmin();
  const from = new Date(Date.now() - 36 * 3600_000).toISOString();
  const to = new Date(Date.now() + 36 * 3600_000).toISOString();
  const { data, error } = await db.from("crm_bookings").select("id, start_at, name, consultation_id, status")
    .eq("is_test", false).eq("status", "booked").gte("start_at", from).lte("start_at", to);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as TodayRow[];
  const cids = [...new Set(rows.map((r) => r.consultation_id).filter((c): c is string => !!c))];
  let ringAsks: { consultation_id: string }[] = [];
  if (cids.length) {
    const res = await db.from("call_handovers").select("consultation_id").eq("trigger", "ring_ask").in("consultation_id", cids);
    if (res.error) console.error("[week] ring-ask hand-over read failed", res.error.code, res.error.message);
    ringAsks = res.data ?? [];
  }
  return todaysCalls(rows, new Set(ringAsks.map((r) => r.consultation_id)), new Date());
}

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const { w } = await searchParams;
  const base = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : todayLondon();
  const deps = createGoogleDiaryDeps(); // one OAuth token fetch for the whole render
  const data = await loadWeek(mondayOf(base), deps);
  const clashMoves = await busyClashMoves(deps).catch((e) => { data.errors.push(`Clash check: ${e instanceof Error ? e.message : e}`); return []; });
  const calls = await loadTodaysCalls().catch((e) => { data.errors.push(`Today's calls: ${e instanceof Error ? e.message : e}`); return []; });
  return (
    <AdminPage>
      <PageHeader title="Week" subtitle="Your diary: today, this week, and what to fit in." />
      {data.errors.length > 0 && <Notice tone="rose" title="Some of the week couldn't load">{data.errors.join(" · ")}</Notice>}
      {calls.length > 0 && (
        <Notice tone="blue" title={`Today's calls: ${calls.length}`}>
          {calls.map((c) => (
            <span key={c.id} className="mr-4 inline-block">
              {c.time} · {c.consultationId ? <Link className="underline" href={`/admin/crm/${c.consultationId}`}>{c.firstName}</Link> : c.firstName}
              {c.ringAsk ? " · ring ask" : ""}
            </span>
          ))}
        </Notice>
      )}
      <WeekClient data={data} clashMoves={clashMoves} />
    </AdminPage>
  );
}
