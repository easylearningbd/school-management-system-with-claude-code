import Link from "next/link";

// "Are you a teacher? Staff login": muted text followed by a link.
type AuthLinkLineProps = { text: string; href: string; linkText: string };

export function AuthLinkLine({ text, href, linkText }: AuthLinkLineProps) {
  return (
    <p className="text-center text-sm text-muted-foreground">
      {text}{" "}
      <Link
        href={href}
        className="font-medium text-link no-underline hover:text-link-hover"
      >
        {linkText}
      </Link>
    </p>
  );
}
