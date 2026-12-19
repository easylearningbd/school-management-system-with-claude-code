"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { PictureSlot, type Picture } from "@/components/shared/picture-slot";
import type { ExploreTab } from "@/features/website/content";
import { indexForKey } from "@/features/website/rules";
import { cn } from "@/lib/utils";
import { SiteSection } from "./section";

type ExploreSectionProps = {
  title: string;
  quote: string;
  picture: Picture;
  tabs: readonly ExploreTab[];
};

/**
 * "Explore <school>": a photo, a quote and tabs that switch the text. The
 * tabs follow the ARIA pattern: one tab stop, the arrows, Home and End move
 * between tabs and select them.
 */
export function ExploreSection({
  title,
  quote,
  picture,
  tabs,
}: ExploreSectionProps) {
  const [selected, setSelected] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const id = useId();
  const tabId = (index: number) => `${id}-tab-${index}`;
  const panelId = `${id}-panel`;
  const current = tabs[selected];

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const next = indexForKey(event.key, selected, tabs.length);
    if (next === null) return;
    event.preventDefault();
    setSelected(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <SiteSection labelledBy="explore-title">
      <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <PictureSlot
          picture={picture}
          className="aspect-4/3 md:aspect-video lg:aspect-4/3"
        />
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h2
              id="explore-title"
              className="text-2xl leading-8 font-bold md:text-3xl md:leading-9"
            >
              {title}
            </h2>
            <p className="text-muted-foreground">{quote}</p>
          </div>
          <div
            role="tablist"
            aria-label={title}
            className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 sm:flex sm:self-start"
          >
            {tabs.map((tab, index) => {
              const active = index === selected;
              return (
                <button
                  key={tab.label}
                  ref={(element) => {
                    tabRefs.current[index] = element;
                  }}
                  type="button"
                  role="tab"
                  id={tabId(index)}
                  aria-selected={active}
                  aria-controls={panelId}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setSelected(index)}
                  onKeyDown={onKeyDown}
                  className={cn(
                    "h-9 cursor-pointer rounded-md px-3 text-sm font-medium transition-colors duration-150 ease-out motion-reduce:transition-none",
                    active
                      ? "bg-card text-heading shadow-card"
                      : "text-muted-foreground hover:text-heading",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          {current ? (
            <div
              role="tabpanel"
              id={panelId}
              aria-labelledby={tabId(selected)}
              tabIndex={0}
              className="flex flex-col gap-2 rounded-lg"
            >
              <h3 className="text-lg font-semibold">{current.label}</h3>
              <p className="text-foreground">{current.text}</p>
            </div>
          ) : null}
        </div>
      </div>
    </SiteSection>
  );
}
