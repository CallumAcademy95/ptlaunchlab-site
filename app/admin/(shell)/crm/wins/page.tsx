import type { Metadata } from "next";
import { AdminPage, PageHeader, Card, SectionTitle, Badge, Notice, EmptyState, TableWrap, THEAD, TBODY, TR, TD, TH } from "../../ui/praxel";
import { loadWins } from "@/app/lib/wins/data";
import { tally, labelOf, SOURCES, METHODS, BARRIERS } from "@/app/lib/wins/core";
import { campaignStats, type AdStats } from "@/app/lib/wins/meta";
import { formatGbp } from "@/app/lib/coursePlan";
import { RefreshWinsButton, WinEditor } from "./WinsClient";

// CRM Wins: what worked for each course buyer, the totals, and the Meta numbers beside them.
// Spec: docs/superpowers/specs/2026-11-29-crm-wins-design.md (home repo).

export const metadata: Metadata = { title: "Wins — PT Launch Lab admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
const gbp = (n: number) => `£${n.toFixed(2)}`;
const per = (spend: number, n: number) => (n > 0 ? gbp(spend / n) : "—");

function Bars({ title, rows, total }: { title: string; rows: { key: string; label: string; count: number }[]; total: number }) {
  return (
    <Card className="p-4">
      <SectionTitle>{title}</SectionTitle>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">Nothing confirmed yet.</p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm">
          {rows.map((r) => (
            <li key={r.key}>
              <div className="flex justify-between">
                <span>{r.label}</span>
                <span className="font-semibold tabular-nums">{r.count}</span>
              </div>
              <div className="mt-1 h-1.5 rounded bg-slate-100">
                <div className="h-1.5 rounded bg-blue-600" style={{ width: `${total ? Math.round((100 * r.count) / total) : 0}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AdTable({ ads, total }: { ads: AdStats[]; total: AdStats }) {
  const row = (a: AdStats, strong = false) => (
    <tr key={a.adName} className={strong ? "bg-slate-50 font-semibold" : TR}>
      <td className={TD}>{a.adName}</td>
      <td className={`${TD} tabular-nums`}>{gbp(a.spend)}</td>
      <td className={`${TD} tabular-nums`}>{a.linkClicks}</td>
      <td className={`${TD} tabular-nums`}>{a.landingPageViews}</td>
      <td className={`${TD} tabular-nums`}>{per(a.spend, a.landingPageViews)}</td>
      <td className={`${TD} tabular-nums`}>{a.listenClicks}</td>
      <td className={`${TD} tabular-nums`}>{a.plays}</td>
      <td className={`${TD} tabular-nums`}>{a.leads}</td>
    </tr>
  );
  return (
    <TableWrap>
      <table className="w-full text-left text-sm">
        <thead className={THEAD}>
          <tr>
            <th className={TH}>Ad</th><th className={TH}>Spend</th><th className={TH}>Link clicks</th><th className={TH}>Page views</th>
            <th className={TH}>Cost / page view</th><th className={TH}>Listen clicks</th><th className={TH}>Plays</th><th className={TH}>Leads</th>
          </tr>
        </thead>
        <tbody className={TBODY}>
          {ads.map((a) => row(a))}
          {ads.length > 1 && row(total, true)}
        </tbody>
      </table>
    </TableWrap>
  );
}

export default async function WinsPage({ searchParams }: { searchParams: Promise<{ range?: string; open?: string }> }) {
  const { range, open } = await searchParams;
  const preset = range === "7" ? "last_7d" : "last_30d";
  const [{ wins, problem }, meta] = await Promise.all([loadWins(), campaignStats(preset)]);
  const t = tally(wins);
  const toReview = wins.filter((w) => !w.confirmed_at).length;

  return (
    <AdminPage>
      <PageHeader
        title="Wins"
        subtitle="Every course buyer: where they came from, what nearly stopped them, and what moved them. Totals count confirmed buyers only."
        action={<RefreshWinsButton />}
      />
      {problem && (
        <Notice tone="rose" title="Couldn't read the wins table">
          {problem}
        </Notice>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Confirmed buyers</p><p className="mt-1 text-2xl font-bold">{t.confirmed}</p></Card>
        <Card className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500">To review</p><p className="mt-1 text-2xl font-bold">{toReview}</p></Card>
        <Card className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Confirmed revenue</p><p className="mt-1 text-2xl font-bold">{formatGbp(t.revenuePence)}</p></Card>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Bars title="Where buyers came from" rows={t.sources} total={t.confirmed} />
        <Bars title="Barriers addressed" rows={t.barriers} total={t.confirmed} />
        <Bars title="Methods that moved them" rows={t.methods} total={t.confirmed} />
      </div>

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle hint="Read from Meta. Listen clicks and plays are the podcast custom conversions; page views are landing page views.">Meta ads</SectionTitle>
          <div className="flex gap-2 text-sm">
            <a href="?range=7" className={`rounded-lg px-3 py-1.5 ${preset === "last_7d" ? "bg-slate-900 text-white" : "border border-slate-200"}`}>Last 7 days</a>
            <a href="?range=30" className={`rounded-lg px-3 py-1.5 ${preset === "last_30d" ? "bg-slate-900 text-white" : "border border-slate-200"}`}>Last 30 days</a>
          </div>
        </div>
        {meta.problem && <Notice tone="amber" title="Meta numbers unavailable">{meta.problem}</Notice>}
        {meta.campaigns.map((c) => (
          <div key={c.id} className="space-y-2">
            <p className="text-sm font-semibold text-slate-800">{c.label}</p>
            {c.ads.length === 0 ? <p className="text-sm text-slate-500">No delivery in this period.</p> : <AdTable ads={c.ads} total={c.total} />}
          </div>
        ))}
      </Card>

      <Card className="p-4">
        <SectionTitle hint="Newest first. Click a buyer to fill in how they bought.">Buyers</SectionTitle>
        {wins.length === 0 ? (
          <EmptyState title="No buyers yet" hint="Press Refresh buyers to pull paid course sales from Stripe." />
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {wins.map((w) => (
              <li key={w.id} className="py-3">
                <details open={open === w.id}>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-slate-900">{w.name || w.email}</span>
                    <span className="text-slate-500">{day(w.paid_at)} · {formatGbp(w.amount_pence)} · {w.plan}</span>
                    {w.confirmed_at ? <Badge tone="green">Confirmed</Badge> : <Badge tone="amber">To review</Badge>}
                    {w.source && <Badge tone="blue">{labelOf(SOURCES, w.source)}</Badge>}
                    {w.auto?.daysLeadToPaid != null && <span className="text-xs text-slate-500">{w.auto.daysLeadToPaid} days from first enquiry</span>}
                  </summary>
                  <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-3">
                    <p className="text-xs text-slate-600">
                      {w.auto?.firstTouch
                        ? `First touch: ${[w.auto.firstTouch.source, w.auto.firstTouch.medium, w.auto.firstTouch.campaign, w.auto.firstTouch.content].filter(Boolean).join(" / ")}`
                        : "No tracking tags on record for this buyer."}
                      {w.auto?.lastTouch ? ` · Last touch: ${[w.auto.lastTouch.source, w.auto.lastTouch.medium, w.auto.lastTouch.campaign, w.auto.lastTouch.content].filter(Boolean).join(" / ")}` : ""}
                      {w.auto?.setterMessages ? ` · ${w.auto.setterMessages} setter messages` : ""}
                      {w.auto?.hasBooking ? " · booked a call" : ""}
                    </p>
                    {w.confirmed_at && (w.barriers.length > 0 || w.methods.length > 0) && (
                      <p className="text-xs text-slate-600">
                        {w.barriers.map((b) => labelOf(BARRIERS, b)).join(", ")}
                        {w.barriers.length && w.methods.length ? " → " : ""}
                        {w.methods.map((m) => labelOf(METHODS, m)).join(", ")}
                      </p>
                    )}
                    <WinEditor win={{ id: w.id, source: w.source, barriers: w.barriers ?? [], methods: w.methods ?? [], turning_point: w.turning_point, notes: w.notes, confirmed_at: w.confirmed_at, suggested: w.suggested ?? { source: null, methods: [] } }} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AdminPage>
  );
}
