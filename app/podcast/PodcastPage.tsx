"use client";

import Image from "next/image";
import Nav from "../components/Nav";
import Footer from "../components/Footer";
import PodcastListenLink from "../components/PodcastListenLink";
import PodcastEpisodeLink from "../components/PodcastEpisodeLink";
import PodcastEmbed from "../components/PodcastEmbed";
import { FEATURED_SLUGS, START_HERE_SLUG, spotifyUrlFor } from "../lib/podcastTracking";
import { useState } from "react";

export type Episode = {
  id: string;
  slug: string;
  ep: number | null;
  title: string;
  desc: string;
  date: string;
  category: "transformation" | "business" | "industry";
};

const CATEGORIES = [
  { key: "all", label: "All Episodes" },
  { key: "transformation", label: "Transformation Stories" },
  { key: "business", label: "PT Business" },
  { key: "industry", label: "Industry Interviews" },
];

type Props = {
  episodes: Episode[];
  spotifyUrl: string;
  appleUrl: string;
  amazonUrl: string;
  youtubeUrl: string;
  rssUrl: string;
};

export default function PodcastPage({ episodes, spotifyUrl, appleUrl, amazonUrl, youtubeUrl, rssUrl }: Props) {
  const [active, setActive] = useState("all");
  const startHere = episodes.find((e) => e.slug === START_HERE_SLUG);
  const featured = FEATURED_SLUGS.map((slug) => episodes.find((e) => e.slug === slug)).filter((e): e is Episode => !!e);

  const filtered =
    active === "all" ? episodes : episodes.filter((e) => e.category === active);

  return (
    <>
      <Nav />
      <main className="pt-[72px]">

        {/* HERO: one question, one episode to play. Built for someone arriving
            from a podcast ad on a phone: the player sits in the first screen. */}
        <section className="bg-base pt-7 pb-10 md:py-16 px-5 md:px-6 relative overflow-hidden">
          <div className="absolute -left-48 top-0 w-[500px] h-[500px] rounded-full bg-gold opacity-[0.04] blur-3xl pointer-events-none" />
          <div className="relative max-w-3xl mx-auto text-center">
            <p className="text-gold text-xs font-semibold tracking-widest uppercase mb-3">
              The PT Launch Lab Podcast
            </p>
            <h1 className="font-display font-extrabold text-[2rem] leading-[1.05] md:text-5xl text-white tracking-tight text-balance mb-3">
              Thinking about becoming a PT?
            </h1>
            <p className="text-base md:text-xl text-soft/70 leading-snug max-w-xl mx-auto mb-5">
              Hear what it&apos;s really like from people who&apos;ve done it.
            </p>

            {startHere && (
              <div className="text-left">
                <p className="text-gold text-xs font-semibold tracking-widest uppercase mb-2">
                  Start here: Gemma&apos;s story
                </p>
                <div className="aspect-video rounded-2xl overflow-hidden border border-gold/30 bg-card">
                  <PodcastEmbed videoId={startHere.id} episode={startHere.slug} title={startHere.title} placement="podcast_hero" eager />
                </div>
                <p className="mt-3 text-white font-semibold text-sm md:text-base leading-snug">
                  {startHere.title}
                </p>
                <p className="mt-2 text-sm text-soft/60">
                  Or listen on{" "}
                  <PodcastListenLink href={spotifyUrlFor(startHere.slug, spotifyUrl)} platform="spotify" episode={startHere.slug} placement="podcast_hero" className="text-white underline underline-offset-2 hover:text-gold">Spotify</PodcastListenLink>
                  {" · "}
                  <PodcastListenLink href={`https://www.youtube.com/watch?v=${startHere.id}`} platform="youtube" episode={startHere.slug} placement="podcast_hero" className="text-white underline underline-offset-2 hover:text-gold">YouTube</PodcastListenLink>
                  {" · "}
                  <PodcastListenLink href={appleUrl} platform="apple" episode="show" placement="podcast_hero" className="text-white underline underline-offset-2 hover:text-gold">Apple Podcasts</PodcastListenLink>
                </p>
              </div>
            )}
          </div>
        </section>

        {/* SIX TO START WITH */}
        <section className="bg-surface border-y border-blue/15 py-12 md:py-16 px-5 md:px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="font-display font-extrabold text-2xl md:text-4xl text-white leading-none tracking-tight mb-2">
              More episodes to start with
            </h2>
            <p className="text-soft/60 text-sm md:text-base mb-8">
              Picked for anyone weighing up a career as a personal trainer.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {featured.map((ep) => (
                <EpisodeCard key={ep.id} ep={ep} placement="podcast_featured" />
              ))}
            </div>
          </div>
        </section>

        {/* ALL WAYS TO LISTEN */}
        <section className="bg-base py-10 px-6">
          <div className="max-w-4xl mx-auto text-center">
            <p className="text-soft/60 text-xs font-semibold tracking-widest uppercase mb-4">
              Follow the show
            </p>
            <div className="flex flex-wrap gap-3 justify-center mb-6">
              <PodcastListenLink
                href={spotifyUrl}
                platform="spotify"
                episode="show"
                placement="podcast_follow"
                ariaLabel="Listen on Spotify"
                className="inline-flex items-center hover:brightness-110 transition-all"
              >
                {/* Official Spotify "Listen on" badge — must not be modified per Spotify brand guidelines */}
                <Image
                  src="/spotify-badges/listen-wht-grn.svg"
                  alt="Listen on Spotify"
                  width={165}
                  height={40}
                  unoptimized
                />
              </PodcastListenLink>
              <PodcastListenLink
                href={youtubeUrl}
                platform="youtube"
                episode="show"
                placement="podcast_follow"
                ariaLabel="Watch on YouTube"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#FF0000] text-white font-bold text-sm hover:brightness-110 transition-all"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                </svg>
                YouTube
              </PodcastListenLink>
              <PodcastListenLink
                href={appleUrl}
                platform="apple"
                episode="show"
                placement="podcast_follow"
                ariaLabel="Listen on Apple Podcasts"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-gradient-to-r from-[#822CEC] to-[#D444F1] text-white font-bold text-sm hover:brightness-110 transition-all"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm0 4.5a3 3 0 110 6 3 3 0 010-6zM6.7 17.4c0-3.5 5.3-3.5 5.3-3.5s5.3 0 5.3 3.5c0 1-1 1.6-2.5 1.6-1 0-1.7-.5-2.8-.5s-1.8.5-2.8.5c-1.5 0-2.5-.6-2.5-1.6z" />
                </svg>
                Apple Podcasts
              </PodcastListenLink>
              <PodcastListenLink
                href={amazonUrl}
                platform="amazon"
                episode="show"
                placement="podcast_follow"
                ariaLabel="Listen on Amazon Music"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#25D1DA] text-deep font-bold text-sm hover:brightness-110 transition-all"
              >
                Amazon Music
              </PodcastListenLink>
              <PodcastListenLink
                href={rssUrl}
                platform="rss"
                episode="show"
                placement="podcast_follow"
                ariaLabel="RSS feed"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-gold/40 text-gold font-semibold text-sm hover:bg-gold hover:text-deep transition-all"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M6.18 15.64a2.18 2.18 0 0 1 2.18 2.18C8.36 19 7.38 20 6.18 20A2.18 2.18 0 0 1 4 17.82a2.18 2.18 0 0 1 2.18-2.18M4 4.44A15.56 15.56 0 0 1 19.56 20h-2.83A12.73 12.73 0 0 0 4 7.27V4.44m0 5.66a9.9 9.9 0 0 1 9.9 9.9h-2.83A7.07 7.07 0 0 0 4 12.93V10.1Z" />
                </svg>
                RSS
              </PodcastListenLink>
            </div>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <a
                href="/quiz"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-gold text-deep font-bold text-sm hover:brightness-110 transition-all"
              >
                Take the 60-Second Quiz →
              </a>
              <a
                href="https://www.instagram.com/ptlaunchlab"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full border border-gold text-gold font-semibold text-sm hover:bg-gold hover:text-deep transition-all"
              >
                Follow on Instagram
              </a>
            </div>
          </div>
        </section>

        {/* FULL ARCHIVE: folded, but in the HTML so every episode stays linked for search */}
        <section className="bg-base pb-16 px-5 md:px-6">
          <details className="max-w-6xl mx-auto group/all">
            <summary className="list-none cursor-pointer mx-auto w-fit flex items-center gap-2 px-7 py-3.5 rounded-full border border-blue/40 text-white font-semibold text-sm hover:border-gold/60 transition-all [&::-webkit-details-marker]:hidden">
              <span className="group-open/all:hidden">View all {episodes.length} episodes</span>
              <span className="hidden group-open/all:inline">Hide the full list</span>
            </summary>
            <div className="mt-10">
              <div className="flex flex-wrap gap-2 mb-10">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.key}
                    onClick={() => setActive(cat.key)}
                    className={`px-5 py-2 rounded-full text-sm font-semibold transition-all ${
                      active === cat.key
                        ? "bg-gold text-deep"
                        : "border border-blue/30 text-soft/60 hover:border-gold/40 hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filtered.map((ep) => (
                  <EpisodeCard key={ep.id} ep={ep} placement="podcast_archive" />
                ))}
              </div>
            </div>
          </details>
        </section>

        {/* CTA */}
        <section className="bg-surface py-20 px-6 text-center border-t border-blue/15">
          <div className="max-w-3xl mx-auto">
            <h2 className="font-display font-extrabold text-3xl md:text-4xl text-white leading-none tracking-tight mb-4">
              Ready to write your own story?
            </h2>
            <p className="text-soft/60 text-lg mb-8">
              Every person on this podcast started where you are now. Book a call and find out if PT Launch Lab is the right next step for you.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <a
                href="/book-call"
                className="px-8 py-4 rounded-full bg-gold text-deep font-bold hover:brightness-110 transition-all shadow-lg shadow-gold/20"
              >
                Discover Your Pathway →
              </a>
              <a
                href="/courses"
                className="px-8 py-4 rounded-full border border-gold text-gold font-semibold hover:bg-gold hover:text-deep transition-all"
              >
                View the Course
              </a>
            </div>
          </div>
        </section>

      </main>
      <Footer />
    </>
  );
}

function EpisodeCard({ ep, placement }: { ep: Episode; placement: string }) {
  return (
    <PodcastEpisodeLink
      slug={ep.slug}
      placement={placement}
      className="group bg-card border border-white/[0.07] rounded-2xl overflow-hidden hover:border-gold/40 transition-all hover:-translate-y-0.5"
    >
      <div className="relative w-full aspect-video bg-base">
        <Image src={`https://i.ytimg.com/vi/${ep.id}/hqdefault.jpg`} alt={ep.title} fill className="object-cover" />
        <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
          <div className="w-14 h-14 rounded-full bg-gold flex items-center justify-center">
            <svg className="w-6 h-6 text-deep ml-1" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
        {ep.ep && (
          <span className="absolute top-3 left-3 bg-gold text-deep text-xs font-bold px-2.5 py-1 rounded-full">EP.{ep.ep}</span>
        )}
        <span className="absolute top-3 right-3 bg-deep/80 text-soft/60 text-xs px-2.5 py-1 rounded-full capitalize">
          {ep.category === "transformation" ? "Story" : ep.category === "business" ? "Business" : "Interview"}
        </span>
      </div>
      <div className="p-5">
        <h3 className="text-white font-bold text-sm leading-snug mb-2 group-hover:text-gold transition-colors line-clamp-2">{ep.title}</h3>
        <p className="text-soft/60 text-xs leading-relaxed line-clamp-2 mb-4">{ep.desc}</p>
        <span className="inline-flex items-center gap-1.5 text-gold text-xs font-semibold">Watch the episode →</span>
      </div>
    </PodcastEpisodeLink>
  );
}
