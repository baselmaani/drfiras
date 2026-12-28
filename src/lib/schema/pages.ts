// One builder per page type. Each returns the nodes that describe that page;
// the shared person / practice / website nodes come from siteGraph().
import { SITE_URL } from "@/lib/constants";
import type { ServicePriceInfo } from "@/lib/prices";
import type { JsonLdNode } from "./serialize";
import { ID, LANG, DUBAI, ref, absUrl, serviceName, serviceStub, serviceUrl } from "./entities";

type Faq = { question: string; answer: string };
type Crumb = { name: string; path: string };

const pageId = (url: string) => `${url}#webpage`;
const crumbId = (url: string) => `${url}#breadcrumb`;

// Trail from the homepage to this page. The last crumb is the page itself and
// carries no link: Google then uses the URL of the page it is on.
export function breadcrumbNode(url: string, trail: Crumb[]): JsonLdNode {
  const crumbs = [{ name: "Home", path: "" }, ...trail];
  return {
    "@type": "BreadcrumbList",
    "@id": crumbId(url),
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: i < crumbs.length - 1 ? `${SITE_URL}${c.path}` : undefined,
    })),
  };
}

// The FAQs a page shows, word for word. Pass exactly the list the visible FAQ
// component receives; returns null when there is nothing to show.
export function faqNode(url: string, items: Faq[] | undefined): JsonLdNode | null {
  const faqs = (items ?? []).filter((f) => f?.question?.trim() && f?.answer?.trim());
  if (faqs.length === 0) return null;
  return {
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question.trim(),
      acceptedAnswer: { "@type": "Answer", text: f.answer.trim() },
    })),
  };
}

function withFaq(nodes: JsonLdNode[], url: string, faqs: Faq[] | undefined): JsonLdNode[] {
  const faq = faqNode(url, faqs);
  return faq ? [...nodes, faq] : nodes;
}

type PageInput = { title: string; description?: string; faqs?: Faq[] };

export function homeGraph({ title, description, faqs, hasPhoto }: PageInput & { hasPhoto: boolean }): JsonLdNode[] {
  const url = SITE_URL;
  return withFaq(
    [
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/#webpage`,
        url,
        name: title,
        description,
        isPartOf: ref(ID.website),
        about: ref(ID.person),
        primaryImageOfPage: hasPhoto ? ref(ID.personImage) : undefined,
        inLanguage: LANG,
      },
    ],
    `${SITE_URL}/`,
    faqs,
  );
}

export function aboutGraph({ title, description, faqs }: PageInput): JsonLdNode[] {
  const url = `${SITE_URL}/about`;
  return withFaq(
    [
      {
        "@type": ["ProfilePage", "AboutPage"],
        "@id": pageId(url),
        url,
        name: title,
        description,
        isPartOf: ref(ID.website),
        mainEntity: ref(ID.person),
        breadcrumb: ref(crumbId(url)),
        inLanguage: LANG,
      },
      breadcrumbNode(url, [{ name: "About", path: "/about" }]),
    ],
    url,
    faqs,
  );
}

export function contactGraph({ title, description, faqs }: PageInput): JsonLdNode[] {
  const url = `${SITE_URL}/contact`;
  return withFaq(
    [
      {
        "@type": "ContactPage",
        "@id": pageId(url),
        url,
        name: title,
        description,
        isPartOf: ref(ID.website),
        mainEntity: ref(ID.practice),
        breadcrumb: ref(crumbId(url)),
        inLanguage: LANG,
      },
      breadcrumbNode(url, [{ name: "Contact", path: "/contact" }]),
    ],
    url,
    faqs,
  );
}

export function servicesListingGraph({
  title,
  description,
  faqs,
  services,
}: PageInput & { services: { title: string; slug: string }[] }): JsonLdNode[] {
  const url = `${SITE_URL}/services`;
  const listId = `${url}#services`;
  return withFaq(
    [
      {
        "@type": "CollectionPage",
        "@id": pageId(url),
        url,
        name: title,
        description,
        isPartOf: ref(ID.website),
        mainEntity: services.length > 0 ? ref(listId) : undefined,
        breadcrumb: ref(crumbId(url)),
        inLanguage: LANG,
      },
      ...(services.length > 0
        ? [
            {
              "@type": "ItemList",
              "@id": listId,
              itemListElement: services.map((svc, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: serviceName(svc.title),
                url: serviceUrl(svc.slug),
              })),
            },
          ]
        : []),
      breadcrumbNode(url, [{ name: "Services", path: "/services" }]),
    ],
    url,
    faqs,
  );
}

// The price a service page shows. "From 400" and "Starting from 400" are
// starting prices, so they are stated as a minimum, never as a fixed price.
function offerFor(price: ServicePriceInfo | undefined) {
  if (!price || price.amount == null) return undefined;
  const startingPrice = /\b(from|starting|starts)\b/i.test(price.label);
  return {
    "@type": "Offer",
    priceCurrency: "AED",
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      [startingPrice ? "minPrice" : "price"]: price.amount,
      priceCurrency: "AED",
      unitText: price.unit ?? undefined,
    },
  };
}

export function serviceGraph({
  service,
  pageTitle,
  heading,
  image,
  price,
  faqs,
}: {
  service: { title: string; slug: string; description: string; updatedAt?: Date };
  pageTitle: string;
  heading: string; // the page's <h1>
  image?: string | null;
  price?: ServicePriceInfo; // only when the page displays it
  faqs?: Faq[];
}): JsonLdNode[] {
  const url = serviceUrl(service.slug);
  const img = image ? absUrl(image) : undefined;
  return withFaq(
    [
      {
        "@type": "MedicalWebPage",
        "@id": pageId(url),
        url,
        name: pageTitle,
        description: service.description,
        isPartOf: ref(ID.website),
        mainEntity: ref(`${url}#service`),
        breadcrumb: ref(crumbId(url)),
        primaryImageOfPage: img ? { "@type": "ImageObject", contentUrl: img, caption: heading } : undefined,
        // An edit is not a medical review, so no reviewedBy / lastReviewed here.
        dateModified: service.updatedAt?.toISOString(),
        inLanguage: LANG,
      },
      {
        ...serviceStub(service),
        serviceType: serviceName(service.title),
        description: service.description,
        image: img,
        provider: ref(ID.person),
        areaServed: DUBAI,
        offers: offerFor(price),
      },
      breadcrumbNode(url, [
        { name: "Services", path: "/services" },
        { name: heading, path: `/services/${service.slug}` },
      ]),
    ],
    url,
    faqs,
  );
}

export function blogListingGraph({
  title,
  description,
  faqs,
  posts,
}: PageInput & { posts: { title: string; slug: string; publishedAt: Date | null }[] }): JsonLdNode[] {
  const url = `${SITE_URL}/blog`;
  const blogId = `${url}#blog`;
  return withFaq(
    [
      {
        "@type": "CollectionPage",
        "@id": pageId(url),
        url,
        name: title,
        description,
        isPartOf: ref(ID.website),
        mainEntity: ref(blogId),
        breadcrumb: ref(crumbId(url)),
        inLanguage: LANG,
      },
      {
        "@type": "Blog",
        "@id": blogId,
        url,
        name: title,
        description,
        inLanguage: LANG,
        author: ref(ID.person),
        publisher: ref(ID.person),
        blogPost: posts.map((p) => ({
          "@type": "BlogPosting",
          "@id": `${url}/${p.slug}#article`,
          headline: p.title,
          url: `${url}/${p.slug}`,
          datePublished: p.publishedAt?.toISOString(),
        })),
      },
      breadcrumbNode(url, [{ name: "Blog", path: "/blog" }]),
    ],
    url,
    faqs,
  );
}

export function blogPostGraph({
  post,
  pageTitle,
  image,
  topic,
  faqs,
}: {
  post: {
    title: string;
    slug: string;
    excerpt: string | null;
    publishedAt: Date | null;
    updatedAt: Date;
    reviewedAt: Date | null;
  };
  pageTitle: string;
  image?: string | null;
  topic?: { title: string; slug: string } | null; // the treatment page this post supports
  faqs?: Faq[];
}): JsonLdNode[] {
  const url = `${SITE_URL}/blog/${post.slug}`;
  return withFaq(
    [
      {
        // A reviewed post is a medical page checked by the doctor, and says so
        // on the page. Unreviewed posts make no such claim.
        "@type": post.reviewedAt ? "MedicalWebPage" : "WebPage",
        "@id": pageId(url),
        url,
        name: pageTitle,
        isPartOf: ref(ID.website),
        breadcrumb: ref(crumbId(url)),
        reviewedBy: post.reviewedAt ? ref(ID.person) : undefined,
        lastReviewed: post.reviewedAt?.toISOString().slice(0, 10),
        inLanguage: LANG,
      },
      {
        "@type": "BlogPosting",
        "@id": `${url}#article`,
        headline: post.title,
        description: post.excerpt,
        image: image ? absUrl(image) : undefined,
        datePublished: post.publishedAt?.toISOString(),
        dateModified: post.updatedAt.toISOString(),
        author: ref(ID.person),
        publisher: ref(ID.person),
        mainEntityOfPage: ref(pageId(url)),
        about: topic ? serviceStub(topic) : undefined,
        articleSection: topic ? serviceName(topic.title) : undefined,
        inLanguage: LANG,
      },
      breadcrumbNode(url, [
        { name: "Blog", path: "/blog" },
        { name: post.title, path: `/blog/${post.slug}` },
      ]),
    ],
    url,
    faqs,
  );
}

// Case photos. Each image carries only what the page shows next to it: its
// title, its group and the treatment. No patient details are stored or emitted.
export function galleryGraph({
  title,
  description,
  items,
}: PageInput & {
  items: {
    title: string;
    image: string;
    description: string | null;
    subcategory: string | null;
    service: { title: string; slug: string };
  }[];
}): JsonLdNode[] {
  const url = `${SITE_URL}/gallery`;
  return [
    {
      "@type": "ImageGallery",
      "@id": pageId(url),
      url,
      name: title,
      description,
      isPartOf: ref(ID.website),
      about: ref(ID.person),
      breadcrumb: ref(crumbId(url)),
      inLanguage: LANG,
      image: items.map((item) => {
        const group = item.subcategory?.trim();
        return {
          "@type": "ImageObject",
          contentUrl: absUrl(item.image),
          name: item.title,
          caption: group ? `${item.service.title}: ${group}` : item.service.title,
          description: item.description,
          about: serviceStub(item.service),
        };
      }),
    },
    breadcrumbNode(url, [{ name: "Gallery", path: "/gallery" }]),
  ];
}
