import type { Metadata } from "next";
import Link from "next/link";
import { Phone, MessageCircle, Mail, Users, CalendarCheck, Clock } from "lucide-react";
import { loadRingList } from "@/app/lib/ringList/data";
import { RING_LIST_DAYS, waMeNumber, type Lane, type RingListEntry } from "@/app/lib/ringList/core";
import { AdminPage, PageHeader, Card, SectionTitle, StatTile, Badge, Notice, EmptyState } from "../../ui/praxel";

export const metadata: Metadata = {
  title: "Ring list — PT Launch Lab admin",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

// Recent Prime leads with no call booked, sorted by what Callum may do.
// Rules: app/lib/ringList/core.ts and docs/ring-list-spec.md.

const LANES: { lane: Lane; title: string; hint: string }[] = [
  { lane: "ring_now", title: "Ring now", hint: "They asked for a call, accepted an invite or said yes to the ring ask. Soonest first." },
  { lane: "message", title: "Message yourself", hint: "OK'd WhatsApp, nobody has messaged them from the CRM yet. Oldest first." },
  { lane: "email", title: "Email only", hint: "OK'd email but not WhatsApp. Don't ring or WhatsApp them." },
  { lane: "done", title: "You've messaged", hint: "You've sent them a message from the CRM. Most recent first." },
  { lane: "no_permission", title: "No contact permission recorded", hint: "They can still book from their plan. Don't contact them." },
  { lane: "unchecked", title: "Couldn't check", hint: "A read failed, so no contact actions are shown." },
];

const ago = (h: number) => (h < 1 ? "under an hour ago" : h < 48 ? `${h}h ago` : `${Math.floor(h / 24)} days ago`);
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null;
const TRIGGER: Record<string, string> = { asked: "asked for a call", accepted_invite: "accepted an invite", ring_ask: "said yes to the ring ask" };

function Row({ e }: { e: RingListEntry }) {
  // CRM people are messaged from the CRM, so the message is tracked; wa.me only for website-only enquiries.
  const wa = e.lane === "message" && e.kind === "site_only" ? waMeNumber(e.phone) : null;
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <Link href={e.href} className="font-medium text-slate-900 hover:underline [overflow-wrap:anywhere]">
          {e.name ?? "No name"}
        </Link>
        <p className="mt-0.5 text-xs text-slate-500">
          Plan {ago(e.ageHours)}
          {e.kind === "site_only" ? " · website enquiry" : ""}
          {e.handover ? ` · ${TRIGGER[e.handover.trigger] ?? e.handover.trigger}` : ""}
          {e.handover?.dueAt ? ` · due ${when(e.handover.dueAt)}` : ""}
          {e.lane === "done" && e.ownerLastAt ? ` · you messaged ${when(e.ownerLastAt)}` : ""}
          {e.lastInboundAt ? ` · last reply ${when(e.lastInboundAt)}` : ""}
        </p>
        {e.handover?.leadWords && <p className="mt-1 text-sm text-slate-700">&ldquo;{e.handover.leadWords}&rdquo;</p>}
        {e.note && e.lane !== "unchecked" && <p className="mt-1 text-xs text-amber-700">{e.note}</p>}
        <div className="mt-1 flex flex-wrap gap-1.5">
          {e.ringAskSent && <Badge tone="violet">Ring ask sent</Badge>}
          {e.cancelledBooking && <Badge tone="amber">Cancelled a call</Badge>}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {e.lane === "ring_now" && e.phone && (
          <a href={`tel:${e.phone.replace(/\s+/g, "")}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-700">
            <Phone className="h-4 w-4" /> {e.phone}
          </a>
        )}
        {wa && (
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-800 hover:bg-slate-50">
            <MessageCircle className="h-4 w-4" /> WhatsApp {e.phone}
          </a>
        )}
        {e.lane === "email" && e.email && (
          <a href={`mailto:${e.email}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-800 hover:bg-slate-50">
            <Mail className="h-4 w-4" /> {e.email}
          </a>
        )}
        {(e.lane === "message" || e.lane === "done" || e.lane === "ring_now") && e.kind === "person" && (
          <Link href={e.href} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-800 hover:bg-slate-50">
            {e.lane === "message" ? "Message in CRM" : "Open in CRM"}
          </Link>
        )}
      </div>
    </li>
  );
}

export default async function RingListPage() {
  const list = await loadRingList();
  const { totals, byLane } = list;
  return (
    <AdminPage>
      <PageHeader
        title="Ring list"
        subtitle={`Prime leads from the last ${RING_LIST_DAYS} days with no call booked, and what you may do about each.`}
      />
      {list.problem && <Notice tone="rose" title="Couldn't read the CRM">{list.problem}</Notice>}
      {!list.problem && list.failedReads.length > 0 && (
        <Notice tone="rose" title="Couldn't check everything">
          Couldn&apos;t read: {list.failedReads.join(", ")}. Contact actions are hidden until it reads, so nobody is contacted on a channel they didn&apos;t OK.
        </Notice>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile icon={<Users className="h-4 w-4" />} value={totals.inWindow} label="Prime leads" sublabel={`last ${RING_LIST_DAYS} days`} />
        <StatTile icon={<CalendarCheck className="h-4 w-4" />} value={totals.withBooking} label="Call booked" sublabel="booked or done" tone="green" />
        <StatTile icon={<Phone className="h-4 w-4" />} value={byLane.ring_now.length} label="Ring now" tone="sky" />
        <StatTile
          icon={<Clock className="h-4 w-4" />}
          value={byLane.message.length}
          label="Message yourself"
          sublabel={totals.oldestMessageHours === null ? "none waiting" : `oldest waiting ${totals.oldestMessageHours}h`}
          tone="amber"
        />
      </div>
      <p className="text-xs text-slate-500">
        You&apos;ve messaged {totals.ownerMessaged} of them from the CRM · email only {byLane.email.length} · no permission {byLane.no_permission.length}
      </p>
      {LANES.filter((l) => l.lane !== "unchecked" || byLane.unchecked.length > 0).map((l) => (
        <Card key={l.lane}>
          <SectionTitle hint={l.hint}>
            {l.title} ({byLane[l.lane].length})
          </SectionTitle>
          {byLane[l.lane].length === 0 ? (
            <div className="mt-3">
              <EmptyState title="Nobody here" />
            </div>
          ) : l.lane === "no_permission" ? (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-slate-600">Show {byLane[l.lane].length}</summary>
              <ul className="mt-2 divide-y divide-slate-100">
                {byLane[l.lane].map((e) => (
                  <Row key={e.id} e={e} />
                ))}
              </ul>
            </details>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100">
              {byLane[l.lane].map((e) => (
                <Row key={e.id} e={e} />
              ))}
            </ul>
          )}
        </Card>
      ))}
    </AdminPage>
  );
}
