import { ArrowRight } from "lucide-react";
import { PictureSlot } from "@/components/shared/picture-slot";
import { UnavailableLink } from "@/components/shared/unavailable";
import { Icon } from "@/components/ui/icon";
import { BLOG } from "@/features/website/content";
import { formatDate, fromIsoDate } from "@/lib/format";
import { SectionHeading, SiteSection } from "./section";

/**
 * "Latest From Our Blog": four posts, 2×2 on desktop (homepage.png). There
 * is no post page yet, so "Read More" is unavailable (OQ-30).
 */
export function BlogSection() {
  return (
    <SiteSection labelledBy="blog-title" tone="muted">
      <SectionHeading id="blog-title" title={BLOG.title} intro={BLOG.intro} />
      <ul className="mt-10 grid gap-6 md:grid-cols-2">
        {BLOG.posts.map((post) => (
          <li key={post.title}>
            <article className="grid h-full overflow-hidden rounded-xl border border-border shadow-card lg:grid-cols-2">
              <PictureSlot
                picture={post.picture}
                className="aspect-4/3 h-full rounded-none border-0 lg:aspect-auto"
              />
              <div className="on-dark flex flex-col gap-3 bg-sidebar p-5">
                <h3 className="line-clamp-2 text-lg leading-6 font-semibold text-white">
                  {post.title}
                </h3>
                <p className="line-clamp-3 text-sm text-sidebar-foreground">
                  {post.excerpt}
                </p>
                <div className="mt-auto flex items-center justify-between gap-3 pt-2 text-sm">
                  <UnavailableLink className="inline-flex items-center gap-1 font-medium text-white">
                    Read More
                    <Icon icon={ArrowRight} size={16} />
                  </UnavailableLink>
                  <time dateTime={post.date} className="text-sidebar-icon">
                    {formatDate(fromIsoDate(post.date))}
                  </time>
                </div>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </SiteSection>
  );
}
