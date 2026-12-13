import Image from "next/image";
import { cn } from "@/lib/utils";

const SOURCES = {
  default: "/brand/sunrise-school-logo.svg",
  white: "/brand/sunrise-school-logo-white.svg",
} as const;

type LogoProps = {
  /** "white" on the sidebar and other dark surfaces. */
  variant?: keyof typeof SOURCES;
  /** Set the height with a class (e.g. h-8); the width follows. */
  className?: string;
};

export function Logo({ variant = "default", className }: LogoProps) {
  return (
    <Image
      src={SOURCES[variant]}
      alt="Sunrise School"
      width={246}
      height={32}
      loading="eager"
      className={cn("block w-auto", className)}
    />
  );
}
