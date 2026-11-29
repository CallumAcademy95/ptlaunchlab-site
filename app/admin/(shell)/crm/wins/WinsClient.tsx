"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SOURCES, BARRIERS, METHODS } from "@/app/lib/wins/core";
import { refreshWins, saveWinAction } from "./actions";

export function RefreshWinsButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg(null);
            const r = await refreshWins();
            setMsg(r.ok ? `${r.sales} sales checked · ${r.added} new` : `Couldn't refresh: ${r.error}`);
            router.refresh();
          })
        }
        className="min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-60"
      >
        {pending ? "Refreshing…" : "Refresh buyers"}
      </button>
      {msg && <span className="text-sm text-slate-600">{msg}</span>}
    </div>
  );
}

export interface EditableWin {
  id: string;
  source: string | null;
  barriers: string[];
  methods: string[];
  turning_point: string | null;
  notes: string | null;
  confirmed_at: string | null;
  suggested: { source: string | null; methods: string[] };
}

function Chip({ on, suggested, label, onClick }: { on: boolean; suggested: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`min-h-9 rounded-full border px-3 text-xs font-medium transition ${
        on ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-400"
      } ${suggested && on ? "ring-2 ring-amber-300" : ""}`}
      title={suggested ? "Suggested from the data: confirm or untick" : undefined}
    >
      {label}
      {suggested && on ? " ·  suggested" : ""}
    </button>
  );
}

/** The "How they bought" editor. Unconfirmed rows start with the suggestions ticked. */
export function WinEditor({ win }: { win: EditableWin }) {
  const fresh = !win.confirmed_at && !win.source && win.methods.length === 0 && win.barriers.length === 0;
  const [source, setSource] = useState<string | null>(win.source ?? (fresh ? win.suggested.source : null));
  const [barriers, setBarriers] = useState<string[]>(win.barriers);
  const [methods, setMethods] = useState<string[]>(fresh ? win.suggested.methods : win.methods);
  const [turning, setTurning] = useState(win.turning_point ?? "");
  const [notes, setNotes] = useState(win.notes ?? "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const router = useRouter();
  const toggle = (list: string[], set: (x: string[]) => void, k: string) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const isSuggested = (k: string) => !win.confirmed_at && win.suggested.methods.includes(k);

  const save = (confirm: boolean) =>
    start(async () => {
      setMsg(null);
      const r = await saveWinAction(win.id, { source, barriers, methods, turningPoint: turning, notes, confirm });
      setMsg(r.ok ? (confirm ? "Saved and confirmed" : "Saved") : r.error);
      if (r.ok) router.refresh();
    });

  return (
    <div className="space-y-3 text-sm">
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Where they came from</p>
        <div className="flex flex-wrap gap-1.5">
          {SOURCES.map((s) => (
            <Chip key={s.key} on={source === s.key} suggested={!win.confirmed_at && win.suggested.source === s.key} label={s.label} onClick={() => setSource(source === s.key ? null : s.key)} />
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Barriers addressed</p>
        <div className="flex flex-wrap gap-1.5">
          {BARRIERS.map((b) => (
            <Chip key={b.key} on={barriers.includes(b.key)} suggested={false} label={b.label} onClick={() => toggle(barriers, setBarriers, b.key)} />
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Methods used</p>
        <div className="flex flex-wrap gap-1.5">
          {METHODS.map((m) => (
            <Chip key={m.key} on={methods.includes(m.key)} suggested={isSuggested(m.key)} label={m.label} onClick={() => toggle(methods, setMethods, m.key)} />
          ))}
        </div>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Turning point (your words)</span>
        <input value={turning} onChange={(e) => setTurning(e.target.value)} maxLength={300} placeholder="e.g. the call about fitting it round shifts" className="min-h-10 w-full rounded-lg border border-slate-200 px-3" />
      </label>
      <label className="block">
        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} className="w-full rounded-lg border border-slate-200 px-3 py-2" />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={pending} onClick={() => save(true)} className="min-h-10 rounded-lg bg-blue-600 px-4 font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
          {win.confirmed_at ? "Save" : "Save and confirm"}
        </button>
        {!win.confirmed_at && (
          <button type="button" disabled={pending} onClick={() => save(false)} className="min-h-10 rounded-lg border border-slate-200 px-4 font-medium text-slate-700 hover:border-slate-400 disabled:opacity-60">
            Save draft
          </button>
        )}
        {msg && <span className="text-slate-600">{msg}</span>}
      </div>
    </div>
  );
}
