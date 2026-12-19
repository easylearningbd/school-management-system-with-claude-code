"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import { PictureSlot } from "@/components/shared/picture-slot";
import { Button, ButtonLink } from "@/components/ui/button";
import type { Slide } from "@/features/website/content";
import { WEBSITE_PATH } from "@/features/website/entities";
import { indexForKey, wrapIndex } from "@/features/website/rules";
import { cn } from "@/lib/utils";
import { SITE_CONTAINER } from "./section";

/** A slide stays this long before the next one (homepage.png slider). */
const AUTOPLAY_MS = 6000;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const prefersReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;

/**
 * The home page's hero slider: three slides with dot buttons. It moves on by
 * itself every 6 s, except while the pointer is over it or focus is inside
 * it, and never with reduced motion. The arrow keys, Home and End move it.
 */
export function HeroSlider({ slides }: { slides: readonly Slide[] }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  // On the server (and until hydration) nothing plays.
  const reduced = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => true,
  );
  const paused = hovered || focused || reduced;
  const count = slides.length;

  useEffect(() => {
    if (paused || count < 2) return;
    const timer = window.setInterval(
      () => setIndex((current) => wrapIndex(current, 1, count)),
      AUTOPLAY_MS,
    );
    return () => window.clearInterval(timer);
  }, [paused, count]);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    const next = indexForKey(event.key, index, count);
    if (next === null) return;
    event.preventDefault();
    setIndex(next);
  }

  function onBlur(event: FocusEvent<HTMLElement>) {
    // Focus moving between the slider's own controls keeps it paused.
    if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Highlights"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
      className="on-dark relative isolate overflow-hidden bg-sidebar"
    >
      <div
        aria-live={paused ? "polite" : "off"}
        className="relative min-h-120 md:min-h-140"
      >
        {slides.map((slide, slideIndex) => {
          const active = slideIndex === index;
          return (
            <div
              key={slide.heading}
              role="group"
              aria-roledescription="slide"
              aria-label={`${slideIndex + 1} of ${count}`}
              aria-hidden={!active}
              inert={!active}
              className={cn(
                "absolute inset-0 isolate flex items-center transition-opacity duration-700 ease-out motion-reduce:transition-none",
                active ? "opacity-100" : "opacity-0",
              )}
            >
              <PictureSlot
                picture={slide.picture}
                decorative
                className="absolute inset-0 -z-10 h-full rounded-none border-0"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 -z-10 bg-sidebar/80"
              />
              <div
                className={cn(
                  SITE_CONTAINER,
                  "flex flex-col items-center gap-6 pt-16 pb-24 text-center",
                )}
              >
                <h2 className="max-w-4xl text-4xl leading-tight font-extrabold text-white md:text-6xl md:leading-[1.1]">
                  {slide.heading}
                </h2>
                <p className="max-w-2xl text-base text-sidebar-foreground md:text-lg">
                  {slide.text}
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <Button
                    variant="outline"
                    size="lg"
                    unavailable
                    className="border-white/40 bg-transparent text-white"
                  >
                    Contact Us
                  </Button>
                  <ButtonLink href={WEBSITE_PATH.about} size="lg">
                    Read More
                  </ButtonLink>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="absolute inset-x-0 bottom-6 flex justify-center gap-1">
        {slides.map((slide, slideIndex) => {
          const active = slideIndex === index;
          return (
            <button
              key={slide.heading}
              type="button"
              aria-label={`Show slide ${slideIndex + 1}`}
              aria-current={active ? "true" : undefined}
              onClick={() => setIndex(slideIndex)}
              className="group inline-flex size-8 cursor-pointer items-center justify-center rounded-full"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "block size-3 rounded-full border-2 border-white transition-colors duration-150 ease-out motion-reduce:transition-none",
                  active
                    ? "bg-brand"
                    : "bg-transparent group-hover:bg-white/40",
                )}
              />
            </button>
          );
        })}
      </div>
    </section>
  );
}
