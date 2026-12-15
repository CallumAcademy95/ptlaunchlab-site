import type { ProgressView } from "@/app/lib/partnerProgress";

/** One section per unit, filled as units are approved, with the percentage. */
export default function CourseProgress({ view }: { view: ProgressView | undefined }) {
  if (!view) return <span className="text-soft text-xs">Progress not available</span>;
  if (view.kind === "message") return <span className="text-soft text-xs">{view.text}</span>;
  return (
    <div className="min-w-[160px]">
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <span className="text-white text-xs font-semibold">{view.pct}%</span>
        <span className="text-soft text-[10px] whitespace-nowrap">
          {view.done} of {view.total} units
        </span>
      </div>
      <div
        className="flex gap-0.5"
        role="progressbar"
        aria-label="Course progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={view.pct}
      >
        {Array.from({ length: view.total }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-sm ${i < view.done ? "bg-gold" : "bg-white/10"}`} />
        ))}
      </div>
    </div>
  );
}
