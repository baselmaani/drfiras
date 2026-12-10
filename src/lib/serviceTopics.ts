// Maps each treatment page to the blog topics it owns, so service pages can
// list their guides and blog posts can link back to the treatment page.
import { BLOG_REDIRECTS, COSMETIC_PAGE_LIVE } from "@/lib/blogRedirects";

type ServiceTopic = {
  url: string;
  anchor: string;
  keywords: string[];
  // Blog slugs listed first on the treatment page; newer posts fill what's left.
  featured?: string[];
};

type PostRef = { slug: string; title: string };

export const SERVICE_TOPICS: Record<string, ServiceTopic> = {
  "composite-bonding-dubai": {
    url: "/services/composite-bonding-dubai",
    anchor: "Composite bonding in Dubai",
    keywords: ["composite", "dental bonding", "dental-bonding"],
    featured: [
      "composite-bonding-price-in-dubai",
      "composite-bonding-before-and-after-results",
      "how-long-does-composite-bonding-last",
      "composite-bonding-vs-veneers-which-is-better",
      "is-composite-bonding-worth-it-in-dubai",
      "composite-bonding-for-teeth-gaps-in-dubai",
      "composite-bonding-for-chipped-front-teeth-in-dubai",
      "edge-composite-bonding-in-dubai",
    ],
  },
  "porcelain-veneers-dubai": {
    url: "/services/porcelain-veneers-dubai",
    anchor: "Porcelain veneers in Dubai",
    keywords: ["veneer"],
    featured: [
      "porcelain-veneers-cost-in-dubai",
      "porcelain-veneers-process-what-to-expect",
      "how-long-do-porcelain-veneers-last",
      "do-veneers-look-natural",
      "composite-bonding-vs-veneers-which-is-better",
      "no-prep-veneers-dubai",
    ],
  },
  "teeth-whitening-dubai": {
    url: "/services/teeth-whitening-dubai",
    anchor: "Teeth whitening in Dubai",
    keywords: ["whitening"],
    featured: [
      "teeth-whitening-cost-in-dubai",
      "how-long-does-teeth-whitening-last",
      "in-clinic-vs-at-home-teeth-whitening",
      "is-professional-teeth-whitening-safe-in-dubai",
    ],
  },
  "invisalign-dubai": {
    url: "/services/invisalign-dubai",
    anchor: "Invisalign in Dubai",
    keywords: ["invisalign"],
    featured: [
      "invisalign-cost-in-dubai",
      "how-long-does-invisalign-take",
      "invisalign-vs-braces-dubai",
      "invisalign-for-adults-dubai",
    ],
  },
  "abc-smile-makeover-dubai": {
    url: "/services/abc-smile-makeover-dubai",
    anchor: "ABC smile makeover in Dubai",
    keywords: ["smile makeover", "smile-makeover", "abc smile", "abc-smile"],
    featured: [
      "abc-smile-makeover-dubai-guide",
      "abc-smile-makeover-cost-in-dubai",
      "abc-smile-makeover-vs-veneers-dubai",
      "smile-makeover-treatments-in-dubai",
    ],
  },
  ...(COSMETIC_PAGE_LIVE
    ? {
        "cosmetic-dentist-dubai": {
          url: "/services/cosmetic-dentist-dubai",
          anchor: "Cosmetic dentistry in Dubai",
          keywords: ["cosmetic dentist", "cosmetic-dentist", "cosmetic dental", "cosmetic-dental"],
        },
      }
    : {}),
};

// Whether a piece of text is about a treatment.
export function mentionsService(serviceSlug: string, text: string) {
  const lower = text.toLowerCase();
  return SERVICE_TOPICS[serviceSlug]?.keywords.some((k) => lower.includes(k)) ?? false;
}

// The treatment a post is about — the first topic it mentions, so a
// "composite bonding vs veneers" post links to composite bonding.
export function serviceForPost(post: { slug: string; title: string }) {
  const text = `${post.slug} ${post.title}`.toLowerCase();
  let best: { topic: ServiceTopic; at: number } | null = null;
  for (const topic of Object.values(SERVICE_TOPICS)) {
    for (const k of topic.keywords) {
      const at = text.indexOf(k);
      if (at !== -1 && (!best || at < best.at)) best = { topic, at };
    }
  }
  return best ? { url: best.topic.url, anchor: best.topic.anchor } : null;
}

export function postMatchesService(serviceSlug: string, post: { slug: string; title: string }) {
  if (post.slug in BLOG_REDIRECTS) return false;
  return mentionsService(serviceSlug, `${post.slug} ${post.title}`);
}

// Guides for a treatment page: the featured ones first, then the rest in the order given.
export function guidesForService<T extends PostRef>(serviceSlug: string, posts: T[], limit = 8): T[] {
  const featured = SERVICE_TOPICS[serviceSlug]?.featured ?? [];
  const rank = (p: T) => {
    const i = featured.indexOf(p.slug);
    return i === -1 ? featured.length : i;
  };
  return posts
    .filter((p) => postMatchesService(serviceSlug, p))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, limit);
}

// Posts on the same treatment, picked as a ring (each post links to the next few
// in slug order) so every post also receives links and none is left orphaned.
export function relatedPosts<T extends PostRef>(post: PostRef, posts: T[], limit = 4): T[] {
  const topic = serviceForPost(post)?.url;
  const group = posts
    .filter((p) => p.slug !== post.slug && serviceForPost(p)?.url === topic)
    .sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const start = group.findIndex((p) => p.slug > post.slug);
  const ring = start === -1 ? group : [...group.slice(start), ...group.slice(0, start)];
  return ring.slice(0, limit);
}
