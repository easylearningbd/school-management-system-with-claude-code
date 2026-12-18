import { Inbox } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { EMPTY_MESSAGE, EMPTY_TITLE } from "@/components/shared/empty-state";
import { Icon } from "@/components/ui/icon";
import { SCHOOL_INFO } from "@/lib/school";

// The header and footer of the printable sheets (PRD §8.3: S-03 Class
// Routine, the exam routine's PDF): the school's logo, name and address from
// SCHOOL_INFO until OQ-33, the sheet's title and its meta line. The sheets
// are always paper-white, also in the dark theme, so the colours are fixed.

type SheetHeaderProps = {
  /** "CLASS ROUTINE", "EXAM ROUTINE". */
  title: string;
  /** The line under the title: the class, the print time… */
  children: ReactNode;
};

export function SheetHeader({ title, children }: SheetHeaderProps) {
  return (
    <header className="flex flex-col items-center gap-1 text-center">
      <Image
        src={SCHOOL_INFO.logo}
        alt=""
        width={246}
        height={32}
        unoptimized
        className="h-9 w-auto"
      />
      <p className="mt-1 text-xl font-bold">{SCHOOL_INFO.name}</p>
      {SCHOOL_INFO.address ? (
        <p className="text-sm text-slate-600">{SCHOOL_INFO.address}</p>
      ) : null}
      <h2 className="mt-2 text-lg font-bold tracking-wider text-sunrise-700">
        {title}
      </h2>
      <p className="flex flex-wrap justify-center gap-x-6 text-sm">
        {children}
      </p>
    </header>
  );
}

/** "© 2026 Sunrise School. All rights reserved." under a thin rule. */
export function SheetFooter({ year }: { year: number }) {
  return (
    <footer className="mt-6 border-t border-slate-300 pt-3 text-center text-xs text-slate-600">
      © {year} {SCHOOL_INFO.name}. All rights reserved.
    </footer>
  );
}

/**
 * EmptyState on a sheet ("No Data Available"), in the sheet's fixed
 * colours. An empty message leaves the second line out.
 */
export function SheetEmpty({
  title = EMPTY_TITLE,
  message = EMPTY_MESSAGE,
}: {
  title?: string;
  message?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 pt-12 pb-14 text-center">
      <span
        aria-hidden="true"
        className="inline-flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-500"
      >
        <Icon icon={Inbox} />
      </span>
      <p className="text-lg font-semibold text-slate-900">{title}</p>
      {message ? (
        <p className="max-w-[420px] text-sm text-slate-600">{message}</p>
      ) : null}
    </div>
  );
}
