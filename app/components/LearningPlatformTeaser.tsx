import Image from "next/image";

// Short "how you'll learn" panel for the courses page. Links to /how-you-learn.
const points = [
  "Your workbook saves as you type, on your phone or laptop",
  "Have questions read aloud, or speak your answers",
  "Slides for every unit, plus videos and hands-on tasks",
  "Your tutor marks your work and replies on the platform",
];

export default function LearningPlatformTeaser() {
  return (
    <section className="bg-surface py-14 md:py-24 px-6">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16 items-center">
        <div>
          <p className="text-gold text-[11px] font-semibold tracking-widest uppercase mb-4">How you&apos;ll learn</p>
          <h2 className="font-display font-extrabold text-3xl md:text-5xl text-white leading-none tracking-tight mb-5">
            Built by us,<br />for <span className="text-gold">our learners.</span>
          </h2>
          <p className="text-soft/70 text-lg leading-relaxed mb-6">
            You study on Praxel, the learning platform we built for this course. We built it because our learners kept
            telling us what got in the way: losing work, long forms on a phone, not knowing what to do next.
          </p>
          <ul className="space-y-3 mb-8">
            {points.map((p) => (
              <li key={p} className="flex items-start gap-3 text-soft/80 text-sm leading-relaxed">
                <svg viewBox="0 0 14 14" fill="none" className="w-3.5 h-3.5 text-gold shrink-0 mt-1" aria-hidden="true">
                  <path d="M2 7l3.5 3.5L12 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {p}
              </li>
            ))}
          </ul>
          <a href="/how-you-learn" className="text-gold font-semibold hover:underline">
            See what studying with us looks like →
          </a>
        </div>
        <div className="relative aspect-[1100/653] rounded-2xl overflow-hidden border border-white/[0.07] shadow-2xl shadow-black/40">
          <Image
            src="/platform/workbook.webp"
            alt="A unit workbook on Praxel, the PT Launch Lab learning platform"
            fill
            sizes="(min-width: 1024px) 560px, 90vw"
            className="object-cover object-top"
          />
        </div>
      </div>
    </section>
  );
}
