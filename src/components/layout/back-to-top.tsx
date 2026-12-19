"use client";

import { ArrowUp } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icon";

/** Shown once the page has scrolled past about one screen of content. */
const SHOW_AFTER_PX = 480;

function subscribe(onChange: () => void): () => void {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

const scrolledDown = () => window.scrollY > SHOW_AFTER_PX;

/** The footer's round "back to top" button (homepage.png), bottom right. */
export function BackToTop() {
  const visible = useSyncExternalStore(subscribe, scrolledDown, () => false);

  function toTop() {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  return (
    <button
      type="button"
      aria-label="Back to top"
      hidden={!visible}
      onClick={toTop}
      className="fixed right-4 bottom-4 z-30 inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-colors duration-150 ease-out hover:bg-primary-hover motion-reduce:transition-none sm:right-6 sm:bottom-6"
    >
      <Icon icon={ArrowUp} />
    </button>
  );
}
