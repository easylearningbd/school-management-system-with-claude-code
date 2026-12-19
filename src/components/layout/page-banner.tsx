import Link from "next/link";
import { PictureSlot, type Picture } from "@/components/shared/picture-slot";
import { WEBSITE_PATH } from "@/features/website/entities";

type PageBannerProps = {
  title: string;
  /** The photo behind the title; a placeholder until content.ts has one. */
  picture?: Picture;
};

/**
 * An inner public page's banner (aboutus page.png): the title and the
 * breadcrumb "Home / <title>" over a dark overlay on a photo.
 */
export function PageBanner({
  title,
  picture = { caption: "School photo" },
}: PageBannerProps) {
  return (
    <section
      aria-labelledby="page-title"
      className="on-dark relative isolate overflow-hidden bg-sidebar"
    >
      <PictureSlot
        picture={picture}
        decorative
        className="absolute inset-0 -z-10 h-full rounded-none border-0"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-sidebar/85"
      />
      <div className="mx-auto flex max-w-312 flex-col items-center gap-3 px-4 py-16 text-center sm:px-6 md:py-24">
        <h1
          id="page-title"
          className="text-4xl leading-tight font-extrabold text-white md:text-5xl"
        >
          {title}
        </h1>
        <nav aria-label="Breadcrumb">
          <ol className="flex items-center gap-2 text-base text-sidebar-foreground">
            <li>
              <Link
                href={WEBSITE_PATH.home}
                className="text-sidebar-foreground transition-colors duration-150 ease-out hover:text-white motion-reduce:transition-none"
              >
                Home
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-medium text-white">
              {title}
            </li>
          </ol>
        </nav>
      </div>
    </section>
  );
}
