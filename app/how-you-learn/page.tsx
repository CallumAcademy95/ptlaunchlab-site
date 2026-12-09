import Image from "next/image";
import Nav from "../components/Nav";
import Footer from "../components/Footer";
import Breadcrumbs from "../components/Breadcrumbs";
import TwoWayCTA from "../components/cta/TwoWayCTA";
import BusinessMentor from "../components/BusinessMentor";

export const metadata = {
  title: "How You'll Learn: The Praxel Learning Platform | PT Launch Lab",
  description:
    "What studying your NCFE Level 2 & 3 PT course with PT Launch Lab looks like, on Praxel, the learning platform we built for our learners: workbooks that save as you type, read-aloud and dictation, and tutor feedback in one place.",
  alternates: {
    canonical: "https://ptlaunchlab.co.uk/how-you-learn",
  },
};

const why = [
  {
    title: "Work kept getting lost",
    body: "Long answers typed into forms that timed out. Every answer on Praxel saves as you type, so closing the tab costs you nothing.",
  },
  {
    title: "Most people study on their phone",
    body: "On a lunch break, on the bus, after the kids are in bed. Praxel was designed for a phone screen first, then the laptop.",
  },
  {
    title: "Not everyone learns by reading",
    body: "So you can have any question read aloud, speak your answers instead of typing, make the text bigger or switch on plain English.",
  },
];

const journey = [
  {
    num: "01",
    title: "Your first day",
    body: "You get your login by email, set a password and start with a short induction: how the course works, how you'll be assessed and who your tutor is.",
    image: { src: "/platform/induction.webp", w: 1100, h: 913, alt: "The induction screen on Praxel" },
  },
  {
    num: "02",
    title: "Working through a unit",
    body: "Each unit has slides, and some have a video too. Then you answer the workbook questions in your own words. A progress bar shows how far through you are, and the dashboard takes you back to where you left off.",
    image: { src: "/platform/workbook.webp", w: 1100, h: 653, alt: "A unit workbook on Praxel" },
  },
  {
    num: "03",
    title: "Hands-on tasks",
    body: "Some questions are tasks rather than essays: sort exercises into the right order, label a diagram, or decide what you'd do in a real client scenario.",
    image: { src: "/platform/interactive-task.webp", w: 1100, h: 688, alt: "An interactive labelling task on Praxel" },
  },
];

const after = [
  { title: "Practical assessments", body: "Film your sessions with a friend or family member and upload the video. Progress shows as it uploads, so you know it's arrived." },
  { title: "Tutor feedback", body: "Your tutor marks each unit and leaves feedback on the platform. If something needs another go, you'll see exactly which question." },
  { title: "The business path", body: "Alongside the qualification, a step-by-step path from qualifying to your first paying client, including your sit-down with Josh." },
];

export default function HowYouLearnPage() {
  return (
    <>
      <Breadcrumbs trail={[{ name: "How you'll learn", url: "https://ptlaunchlab.co.uk/how-you-learn" }]} />
      <Nav />
      <main>
        {/* HERO */}
        <section className="bg-base pt-[120px] pb-14 md:pb-20 px-6">
          <div className="max-w-3xl mx-auto text-center">
            <p className="text-gold text-[11px] font-semibold tracking-widest uppercase mb-4">How you&apos;ll learn</p>
            <h1 className="font-display font-extrabold text-4xl md:text-6xl text-white leading-none tracking-tight mb-6">
              We built our own<br /><span className="text-gold">learning platform.</span>
            </h1>
            <p className="text-soft/70 text-lg leading-relaxed">
              Your course runs on Praxel. We built it in 2026 after watching our own learners struggle with the
              platforms we used before. This page shows you what studying with us actually looks like, before you
              sign up.
            </p>
          </div>
        </section>

        {/* WHY WE BUILT IT */}
        <section className="bg-surface py-14 md:py-20 px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="font-display font-extrabold text-3xl md:text-4xl text-white text-center leading-none tracking-tight mb-12">
              Why we built it
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {why.map((w) => (
                <div key={w.title} className="rounded-2xl p-7 border bg-card border-white/[0.07]">
                  <h3 className="text-white font-bold text-lg mb-3">{w.title}</h3>
                  <p className="text-soft/60 text-sm leading-relaxed">{w.body}</p>
                </div>
              ))}
            </div>
            <p className="text-soft/60 text-center text-sm max-w-2xl mx-auto mt-10 leading-relaxed">
              How it was made: we designed it around the NCFE qualification you&apos;re studying, tested it with real
              learners, and kept changing it based on what they told us. Every learner who has enrolled since July
              2026 has studied on it.
            </p>
          </div>
        </section>

        {/* THE JOURNEY */}
        <section className="bg-base py-14 md:py-24 px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="font-display font-extrabold text-3xl md:text-5xl text-white text-center leading-none tracking-tight mb-16">
              What your course looks like
            </h2>
            <div className="space-y-16 md:space-y-24">
              {journey.map((j, i) => (
                <div key={j.num} className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-center">
                  <div className={i % 2 === 1 ? "lg:order-2" : ""}>
                    <p className="font-display font-extrabold text-3xl text-gold mb-4">{j.num}</p>
                    <h3 className="text-white font-bold text-2xl mb-3">{j.title}</h3>
                    <p className="text-soft/70 leading-relaxed">{j.body}</p>
                  </div>
                  <div
                    className="relative rounded-2xl overflow-hidden border border-white/[0.07] shadow-2xl shadow-black/40"
                    style={{ aspectRatio: `${j.image.w} / ${j.image.h}` }}
                  >
                    <Image src={j.image.src} alt={j.image.alt} fill sizes="(min-width: 1024px) 560px, 90vw" className="object-cover object-top" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* AFTER THE WORKBOOK */}
        <section className="bg-surface py-14 md:py-20 px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="font-display font-extrabold text-3xl md:text-4xl text-white text-center leading-none tracking-tight mb-12">
              Assessment, feedback and the business side
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {after.map((a) => (
                <div key={a.title} className="rounded-2xl p-7 border bg-card border-white/[0.07]">
                  <h3 className="text-white font-bold text-lg mb-3">{a.title}</h3>
                  <p className="text-soft/60 text-sm leading-relaxed">{a.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <BusinessMentor />

        {/* CTA */}
        <section className="bg-surface py-14 md:py-20 px-6 text-center">
          <div className="max-w-2xl mx-auto">
            <h2 className="font-display font-extrabold text-3xl md:text-4xl text-white leading-none tracking-tight mb-4">
              Ready to start?
            </h2>
            <p className="text-soft/70 mb-8">
              See the full course and prices, or book a call with any questions.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <TwoWayCTA source="how-you-learn" />
            </div>
            <p className="text-sm text-soft/60 mt-6">
              <a href="/courses" className="text-gold hover:underline font-semibold">See the course →</a>
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
