"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { ads } from "./ads";

const DELAY = 7000;

export function AdCarousel() {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [held, hold] = useState(false);

  function show(next: number) {
    const el = track.current;
    if (!el) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({
      left: ((next + ads.length) % ads.length) * el.clientWidth,
      behavior: reduced ? "instant" : "smooth",
    });
  }

  useEffect(() => {
    if (!playing || held) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => {
      if (!document.hidden) show(index + 1);
    }, DELAY);
    return () => clearTimeout(timer);
  }, [index, playing, held]);

  return (
    <section
      aria-roledescription="carrousel"
      aria-label="À la une"
      className="site-container py-16 lg:py-24"
      onMouseEnter={() => hold(true)}
      onMouseLeave={() => hold(false)}
      onFocus={() => hold(true)}
      onBlur={() => hold(false)}
    >
      <div
        ref={track}
        className="ad-track"
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {ads.map((ad, i) => (
          <article
            key={ad.id}
            aria-roledescription="annonce"
            aria-label={`${i + 1} sur ${ads.length}`}
            inert={i !== index}
            className={`ad-slide ad-${ad.tone}`}
          >
            <div className="ad-copy">
              <p className="text-sm font-semibold">
                {ad.sponsor ? `Publicité · ${ad.sponsor}` : "Annonce Atoutprix"}
              </p>
              <h2 className="home-heading mt-4">{ad.title}</h2>
              <p className="mt-4 max-w-md text-lg leading-7">{ad.text}</p>
              <Link
                href={ad.href}
                rel={ad.sponsor ? "sponsored noopener" : undefined}
                className="ad-link"
              >
                {ad.action} <ArrowRight size={18} aria-hidden />
              </Link>
            </div>
            {ad.image ? (
              <Image
                src={ad.image}
                alt=""
                width={1536}
                height={1024}
                sizes="(max-width: 767px) 90vw, 600px"
                className="ad-art object-cover"
              />
            ) : (
              <div
                aria-hidden
                className={`ad-art weave ${ad.tone === "bright" ? "weave-cross" : "weave-diamond"}`}
              />
            )}
          </article>
        ))}
      </div>
      <div className="mt-5 flex items-center gap-2">
        <button
          type="button"
          className="ad-control"
          aria-label="Annonce précédente"
          onClick={() => show(index - 1)}
        >
          <ArrowLeft size={18} aria-hidden />
        </button>
        <button
          type="button"
          className="ad-control"
          aria-label="Annonce suivante"
          onClick={() => show(index + 1)}
        >
          <ArrowRight size={18} aria-hidden />
        </button>
        <button
          type="button"
          className="ad-control"
          aria-label={
            playing ? "Arrêter le défilement" : "Relancer le défilement"
          }
          onClick={() => setPlaying(!playing)}
        >
          {playing ? (
            <Pause size={16} aria-hidden />
          ) : (
            <Play size={16} aria-hidden />
          )}
        </button>
        <span className="ml-3 text-sm text-muted-foreground tabular-nums">
          {index + 1} / {ads.length}
        </span>
      </div>
    </section>
  );
}
