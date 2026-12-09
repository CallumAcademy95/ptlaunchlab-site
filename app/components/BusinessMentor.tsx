import Image from "next/image";

// Josh Clarke, PT Launch Lab's business mentor. Presented as part of the PTLL
// team (no external link). Wording must say "included in your course fee",
// never "free": the mentorship is part of a paid bundle (CAP Code).
const steps = [
  {
    title: "Your Dream Client worksheet",
    body: "Before you meet, you work out who you actually want to coach: their age, their job, what they've tried, what they'd pay for.",
  },
  {
    title: "A 1:1 sit-down with Josh",
    body: "Once you reach the business stage of the course, you sit down with Josh one to one and shape your business idea: who it's for, what you offer and how you'll find them.",
  },
  {
    title: "Your coaching sheets",
    body: "Branded sheets you can use with real clients from day one: a check-in tracker, a phase planner, a training logbook and a meal planner.",
  },
  {
    title: "Group Q&As",
    body: "Live group Q&As with Josh where you can bring what's stuck. Short recorded lessons from him are being added to the platform too.",
  },
];

export default function BusinessMentor({ className = "bg-base" }: { className?: string }) {
  return (
    <section className={`${className} py-14 md:py-24 px-6`} id="business-mentor">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-10 lg:gap-16 items-center">
        <div className="relative max-w-sm mx-auto lg:max-w-none w-full">
          <div className="relative aspect-[660/757] rounded-2xl overflow-hidden border border-white/[0.07]">
            <Image
              src="/team/josh-clarke.webp"
              alt="Josh Clarke, PT Launch Lab's business mentor"
              fill
              sizes="(min-width: 1024px) 420px, 90vw"
              className="object-cover"
            />
          </div>
          <div className="absolute -bottom-4 left-4 right-4 rounded-xl bg-card border border-gold/30 px-4 py-3">
            <p className="text-white font-bold text-sm">Josh Clarke</p>
            <p className="text-soft/60 text-xs">Business mentor, PT Launch Lab</p>
          </div>
        </div>

        <div>
          <p className="text-gold text-[11px] font-semibold tracking-widest uppercase mb-4">The business side</p>
          <h2 className="font-display font-extrabold text-3xl md:text-5xl text-white leading-none tracking-tight mb-5">
            Meet your<br />business mentor.
          </h2>
          <p className="text-soft/70 text-lg leading-relaxed mb-8">
            The qualification teaches you to coach. Josh helps you turn that into a business. He works with personal
            trainers on who they coach, what they sell and where their clients come from, and he does the same with
            you during your course. It&apos;s included in your course fee.
          </p>
          <ol className="space-y-5">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span className="font-display font-extrabold text-2xl text-gold leading-none w-8 shrink-0">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="text-white font-bold mb-1">{s.title}</h3>
                  <p className="text-soft/60 text-sm leading-relaxed">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
