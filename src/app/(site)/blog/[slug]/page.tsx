export const revalidate = 60;

import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SITE_NAME, SITE_URL, withBrand } from "@/lib/constants";
import { JsonLd } from "@/components/JsonLd";
import { blogPostGraph } from "@/lib/schema/pages";
import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import ContactSection from "@/components/ContactSection";
import FAQ from "@/components/FAQ";
import RelatedLinks from "@/components/RelatedLinks";
import AuthorBox from "@/components/AuthorBox";
import { parseInternalLinks } from "@/lib/internalLinks";
import { relatedPosts, serviceForPost } from "@/lib/serviceTopics";
import { getSettings, DEFAULT_SETTINGS } from "@/lib/settings";
import { LIVE_POSTS } from "@/lib/posts";
import { stripEmptyHeadings, usableImage } from "@/lib/html";

// Share/schema image: the post's own OG image, then its cover, then the site hero photo.
async function postImage(post: { ogImage: string | null; coverImage: string | null }) {
  const own = usableImage(post.ogImage) ?? usableImage(post.coverImage);
  if (own) return own;
  const s = { ...DEFAULT_SETTINGS, ...(await getSettings()) };
  return s.heroImageUrl || undefined;
}

export async function generateStaticParams() {
  const posts = await db.post.findMany({
    where: LIVE_POSTS,
    select: { slug: true },
  });
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await db.post.findUnique({ where: { slug } });
  if (!post) return {};

  const title = post.metaTitle ?? post.title;
  const description = post.metaDesc ?? post.excerpt ?? "";
  const url = `${SITE_URL}/blog/${post.slug}`;
  const shareImage = await postImage(post);

  return {
    title: { absolute: withBrand(title) },
    description,
    ...(post.metaKeywords && { keywords: post.metaKeywords }),
    authors: [{ name: SITE_NAME, url: SITE_URL }],
    alternates: { canonical: url },
    openGraph: {
      title: withBrand(title),
      description,
      url,
      type: "article",
      ...(shareImage && { images: [{ url: shareImage }] }),
      ...(post.publishedAt && { publishedTime: post.publishedAt.toISOString() }),
      modifiedTime: post.updatedAt.toISOString(),
    },
    twitter: {
      card: "summary_large_image",
      title: withBrand(title),
      description,
      ...(shareImage && { images: [shareImage] }),
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await db.post.findUnique({ where: { slug, published: true } });
  if (!post) notFound();

  let faqItems: { question: string; answer: string }[] = [];
  if (post.faqItems) {
    try { faqItems = JSON.parse(post.faqItems); } catch { /* keep empty */ }
  }
  // Every post links back to the treatment page it supports (hub → spoke).
  const service = serviceForPost(post);
  const internalLinks = parseInternalLinks(post.internalLinks);
  const shareImage = await postImage(post);
  const coverImage = usableImage(post.coverImage);
  if (service && !internalLinks.some((l) => l.url === service.url)) {
    internalLinks.unshift({ anchor: service.anchor, url: service.url });
  }
  const livePosts = await db.post.findMany({ where: LIVE_POSTS, select: { slug: true, title: true } });
  for (const p of relatedPosts(post, livePosts)) {
    const url = `/blog/${p.slug}`;
    if (!internalLinks.some((l) => l.url === url)) internalLinks.push({ anchor: p.title, url });
  }
  // The treatment page this post supports, named as that page names itself,
  // so the post's schema is "about" the same service node.
  const topicSlug = service?.url.replace("/services/", "");
  const topic = topicSlug
    ? await db.service.findFirst({ where: { slug: topicSlug, published: true }, select: { title: true, slug: true } })
    : null;
  const formatDate = (d: Date) =>
    new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="bg-[#0d0d0d] min-h-screen">
      <Navbar />
      <JsonLd
        graph={blogPostGraph({
          post,
          pageTitle: withBrand(post.metaTitle ?? post.title),
          image: shareImage,
          topic,
          faqs: faqItems,
        })}
      />

      {/* Hero — two-column: image | title */}
      <section className="pt-28 pb-12 border-b border-white/[0.06]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className={`flex flex-col ${coverImage ? "lg:flex-row" : ""} items-center gap-10 lg:gap-16`}>

            {/* Title column — first in DOM so it renders above image on mobile */}
            <div className={`w-full ${coverImage ? "lg:w-1/2 lg:order-2" : "max-w-3xl mx-auto text-center"} flex flex-col justify-center`}>
              {post.publishedAt && (
                <time className="text-xs text-white/60 uppercase tracking-widest mb-4 block">
                  {formatDate(post.publishedAt)}
                </time>
              )}
              <h1
                className="text-4xl md:text-5xl font-bold text-white leading-tight mb-5"
                style={{ fontFamily: "var(--font-playfair)" }}
              >
                {post.title}
              </h1>
              {post.excerpt && (
                <p className="text-lg text-white/55 leading-relaxed">{post.excerpt}</p>
              )}
              <p className="mt-6 text-sm text-white/60">
                Written by{" "}
                <Link href="/about" className="text-white/75 hover:text-[#c9a84c] font-medium transition-colors">
                  {SITE_NAME}
                </Link>
                , Cosmetic Dentist in Dubai ·{" "}
                {post.reviewedAt ? (
                  <>Medically reviewed <time dateTime={post.reviewedAt.toISOString()}>{formatDate(post.reviewedAt)}</time></>
                ) : (
                  <>Updated <time dateTime={post.updatedAt.toISOString()}>{formatDate(post.updatedAt)}</time></>
                )}
              </p>
            </div>

            {/* Image column — order-1 on desktop so it sits on the left */}
            {coverImage && (
              <div className="w-full lg:w-1/2 lg:order-1 flex-shrink-0 relative aspect-[4/3]">
                <Image
                  src={coverImage}
                  alt={post.title}
                  fill
                  className="rounded-2xl object-contain"
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                />
              </div>
            )}

          </div>
        </div>
      </section>

      {/* Article Content */}
      <article className="py-12 pb-24 border-t border-white/[0.06]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          {service && (
            <Link
              href={service.url}
              className="group mb-10 flex items-center justify-between gap-4 rounded-2xl border border-[#c9a84c]/25 bg-[#c9a84c]/[0.05] px-5 py-4 hover:border-[#c9a84c]/50 transition-colors"
            >
              <span className="text-white/70 text-[15px] leading-snug">
                Considering <strong className="text-white font-semibold">{service.anchor.toLowerCase()}</strong>? See the
                treatment, price and results.
              </span>
              <span className="flex-shrink-0 text-[#c9a84c] group-hover:translate-x-0.5 transition-transform">→</span>
            </Link>
          )}
          <div
            className="[&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-white [&_h2]:mt-8 [&_h2]:mb-3 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-white/90 [&_h3]:mt-6 [&_h3]:mb-2 [&_p]:text-white/55 [&_p]:text-[16px] [&_p]:leading-relaxed [&_p]:mb-4 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-4 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-4 [&_li]:text-white/55 [&_li]:mb-1 [&_strong]:text-white/80 [&_strong]:font-semibold [&_a]:text-[#c9a84c] [&_a]:font-medium [&_a]:underline [&_a]:decoration-[#c9a84c]/40 [&_a]:underline-offset-4 [&_a]:transition-colors [&_a:hover]:text-[#e2c264] [&_a:hover]:decoration-[#e2c264] [&_blockquote]:border-l-4 [&_blockquote]:border-[#c9a84c] [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-white/60 [&_hr]:border-white/10 [&_hr]:my-8 overflow-x-auto [&_table]:w-full [&_table]:border-collapse [&_table]:my-6 [&_table]:text-[15px] [&_th]:border [&_th]:border-white/10 [&_th]:bg-white/[0.03] [&_th]:px-4 [&_th]:py-3 [&_th]:text-left [&_th]:align-top [&_th]:font-semibold [&_th]:text-white/85 [&_td]:border [&_td]:border-white/10 [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_td]:text-white/55 [&_th_p]:mb-0 [&_td_p]:mb-0"
            dangerouslySetInnerHTML={{ __html: stripEmptyHeadings(post.content) }}
          />

          <AuthorBox reviewedAt={post.reviewedAt} />
          <p className="mt-6 text-xs text-white/60 leading-relaxed">
            This article is for general information and is not a substitute for a personal dental consultation.
          </p>

          {/* Back link */}
          <div className="mt-12 pt-8 border-t border-white/[0.06]">
            <Link
              href="/blog"
              className="text-white/50 hover:text-[#c9a84c] font-medium transition-colors"
            >
              ← Back to all posts
            </Link>
          </div>
        </div>
      </article>

      {/* Related internal links */}
      <RelatedLinks links={internalLinks} />

      {/* FAQ */}
      {faqItems.length > 0 && <FAQ items={faqItems} />}
      <ContactSection />
    </div>
  );
}
