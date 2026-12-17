"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui/icon";

// "Enter Keyword" in a list card's header (Guardian List.png). The keyword
// lives in the URL (?q=), so the server filters the rows and a refresh or a
// shared link keeps it. Typing waits for a pause; a new keyword starts again
// at page 1, and the pagination links keep it.

const DEBOUNCE_MS = 300;
export const SEARCH_PARAM = "q";

type SearchBoxProps = {
  /** What is searched, read out: e.g. "Search guardians". */
  label: string;
  placeholder?: string;
  maxLength?: number;
};

export function SearchBox({
  label,
  placeholder = "Enter Keyword",
  maxLength = 100,
}: SearchBoxProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The URL as last rendered. A keystroke's timer reads it when it fires,
  // so a filter changed meanwhile (another select in the card) stays.
  const latestParams = useRef(searchParams);
  useEffect(() => {
    latestParams.current = searchParams;
  }, [searchParams]);

  function cancelPending(): void {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }

  // Leaving the page drops a keyword still waiting for its pause.
  useEffect(() => cancelPending, []);

  function search(value: string): void {
    cancelPending();
    const query = new URLSearchParams(latestParams.current);
    const keyword = value.trim();
    if ((query.get(SEARCH_PARAM) ?? "") === keyword) return;
    if (keyword) query.set(SEARCH_PARAM, keyword);
    else query.delete(SEARCH_PARAM);
    query.delete("page");
    const queryString = query.toString();
    // replace, not push: Back leaves the list instead of undoing keystrokes.
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, {
      scroll: false,
    });
  }

  return (
    <form
      role="search"
      className="w-full sm:w-64"
      onSubmit={(event) => {
        event.preventDefault();
        const input = event.currentTarget.elements.namedItem(SEARCH_PARAM);
        if (input instanceof HTMLInputElement) search(input.value);
      }}
    >
      <label className="flex h-10 items-center gap-2 rounded-lg border border-input bg-card px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
        <Icon
          icon={Search}
          size={16}
          className="flex-none text-muted-foreground"
        />
        <input
          type="search"
          name={SEARCH_PARAM}
          aria-label={label}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete="off"
          defaultValue={searchParams.get(SEARCH_PARAM) ?? ""}
          onChange={(event) => {
            const { value } = event.target;
            cancelPending();
            timer.current = setTimeout(() => search(value), DEBOUNCE_MS);
          }}
          className="h-9 min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:outline-none"
        />
      </label>
    </form>
  );
}
