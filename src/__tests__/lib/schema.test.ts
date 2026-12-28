import { describe, it, expect } from "vitest";
import { serializeJsonLd, prune, type JsonLdNode } from "@/lib/schema/serialize";
import { siteGraph, serviceName, serviceStub, ID } from "@/lib/schema/entities";
import {
  homeGraph,
  aboutGraph,
  contactGraph,
  servicesListingGraph,
  serviceGraph,
  blogListingGraph,
  blogPostGraph,
  galleryGraph,
  faqNode,
  breadcrumbNode,
} from "@/lib/schema/pages";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { GOOGLE_BUSINESS_NAME, SITE_URL } from "@/lib/constants";

const settings = {
  ...DEFAULT_SETTINGS,
  heroImageUrl: "https://x.public.blob.vercel-storage.com/doctor.jpg",
  logoUrl: "https://x.public.blob.vercel-storage.com/logo.png",
  tiktok: "https://www.tiktok.com/@dr.firaszoghieb",
};
const services = [
  { title: "Composite Bonding in Dubai", slug: "composite-bonding-dubai" },
  { title: "Porcelain Veneers", slug: "porcelain-veneers-dubai" },
];
const faqs = [
  { question: " How long does it last?", answer: "Usually several years." },
  { question: "Is it painful?", answer: "Generally not." },
];
const site = siteGraph(settings, services);

const service = {
  ...services[0],
  description: "Composite bonding for chips and gaps.",
  updatedAt: new Date("2026-11-24T11:24:11.318Z"),
};
const post = {
  title: "Do Veneers Look Natural?",
  slug: "do-veneers-look-natural",
  excerpt: "What makes veneers look natural.",
  publishedAt: new Date("2026-05-22T18:04:49.243Z"),
  updatedAt: new Date("2026-12-14T11:59:01.987Z"),
  reviewedAt: new Date("2026-05-22T00:00:00.000Z"),
};

// Every page as it is rendered: the shared site graph plus the page's own nodes.
const pages: Record<string, JsonLdNode[]> = {
  home: homeGraph({ title: "Home", description: "Intro", faqs, hasPhoto: true }),
  about: aboutGraph({ title: "About", description: "Bio", faqs }),
  contact: contactGraph({ title: "Contact", description: "Get in touch", faqs }),
  services: servicesListingGraph({ title: "Services", description: "Treatments", faqs, services }),
  service: serviceGraph({
    service,
    pageTitle: "Composite Bonding Dubai",
    heading: "Composite Bonding in Dubai",
    image: "https://x.public.blob.vercel-storage.com/bonding.jpg",
    price: { label: "From AED 400 per tooth", amount: 400, unit: "per tooth" },
    faqs,
  }),
  blog: blogListingGraph({ title: "Blog", description: "Articles", faqs, posts: [post] }),
  post: blogPostGraph({ post, pageTitle: post.title, image: "/cover.jpg", topic: services[1], faqs }),
  gallery: galleryGraph({
    title: "Gallery",
    description: "Real results",
    items: [
      { title: "Gapped Teeth", image: "https://x.public.blob.vercel-storage.com/gap.jpg", description: null, subcategory: "Gapped Teeth", service: services[0] },
    ],
  }),
};

// Collects the ids a graph defines (nodes with content) and the ids it only points at.
function collectIds(value: unknown, defined: Set<string>, referenced: Set<string>) {
  if (Array.isArray(value)) return value.forEach((v) => collectIds(v, defined, referenced));
  if (!value || typeof value !== "object") return;
  const node = value as Record<string, unknown>;
  if (typeof node["@id"] === "string") {
    (Object.keys(node).length > 1 ? defined : referenced).add(node["@id"]);
  }
  Object.values(node).forEach((v) => collectIds(v, defined, referenced));
}

const find = (graph: JsonLdNode[], type: string) =>
  graph.find((n) => (Array.isArray(n["@type"]) ? n["@type"].includes(type) : n["@type"] === type));

describe("serializeJsonLd", () => {
  it("escapes < so text from the CMS cannot close the script tag", () => {
    const out = serializeJsonLd([{ "@type": "WebPage", name: 'Bad </script><script>alert("x")</script>' }]);
    expect(out).not.toContain("<");
    expect(JSON.parse(out)["@graph"][0].name).toBe('Bad </script><script>alert("x")</script>');
  });

  it("wraps the nodes in one schema.org graph", () => {
    const parsed = JSON.parse(serializeJsonLd([{ "@type": "WebPage" }]));
    expect(parsed["@context"]).toBe("https://schema.org");
    expect(parsed["@graph"]).toHaveLength(1);
  });

  it("drops empty values but keeps 0 and false", () => {
    expect(prune({ a: "", b: null, c: undefined, d: [], e: {}, f: 0, g: false, h: { i: "" }, j: ["", "x"] })).toEqual({
      f: 0,
      g: false,
      j: ["x"],
    });
  });
});

describe("site graph", () => {
  const person = find(site, "Person")!;
  const practice = find(site, "Dentist")!;
  const website = find(site, "WebSite")!;

  it("makes Dr. Firas the person the practice and website point at", () => {
    expect(person["@id"]).toBe(ID.person);
    expect(person.name).toBe("Firas Zoghieb");
    expect(person.honorificPrefix).toBe("Dr.");
    expect(person.alternateName).toContain("Dr. Firas Zoghieb");
    expect(person.worksFor).toEqual({ "@id": ID.practice });
    expect(website.publisher).toEqual({ "@id": ID.person });
  });

  it("names the practice exactly as the Google Business Profile does", () => {
    expect(practice.name).toBe(GOOGLE_BUSINESS_NAME);
  });

  it("cleans the phone and address", () => {
    expect(practice.telephone).toBe("+971508696919");
    expect((practice.address as Record<string, string>).streetAddress).toBe("Happiness St, Al Wasl");
  });

  it("states nothing that has not been confirmed", () => {
    const text = JSON.stringify(prune(site));
    for (const key of ["paymentAccepted", "serviceArea", "priceRange", "knowsLanguage", "aggregateRating", "speakable"]) {
      expect(text).not.toContain(key);
    }
    expect(person.hasCredential).toEqual([]); // no qualifications or licence in settings
  });

  it("adds credentials only from settings", () => {
    const withCreds = siteGraph({ ...settings, doctorQualifications: "BDS, MSc", doctorLicense: "12345" }, services);
    expect(find(withCreds, "Person")!.hasCredential).toHaveLength(2);
  });

  it("offers services, each carrying its own name and url", () => {
    const offers = (practice.hasOfferCatalog as { itemListElement: { itemOffered: JsonLdNode }[] }).itemListElement;
    expect(offers).toHaveLength(2);
    expect(offers[0].itemOffered).toEqual(serviceStub(services[0]));
    expect(offers[0]).not.toHaveProperty("price");
  });
});

describe("every page graph", () => {
  for (const [name, graph] of Object.entries(pages)) {
    it(`${name}: every @id reference resolves on the page`, () => {
      const defined = new Set<string>();
      const referenced = new Set<string>();
      collectIds(prune([...site, ...graph]), defined, referenced);
      expect([...referenced].filter((id) => !defined.has(id))).toEqual([]);
    });

    it(`${name}: prints no empty values, no speakable, and only absolute URLs`, () => {
      const out = serializeJsonLd(graph);
      expect(out).not.toMatch(/undefined|null|:""|:\[\]|:\{\}/);
      expect(out).not.toContain("speakable");
      expect(out).not.toMatch(/"(url|item|contentUrl|image)":"\//);
    });
  }
});

describe("FAQ and breadcrumbs", () => {
  it("emits the visible questions and answers word for word", () => {
    const node = faqNode(`${SITE_URL}/about`, faqs)!;
    const entities = node.mainEntity as { name: string; acceptedAnswer: { text: string } }[];
    expect(entities.map((q) => q.name)).toEqual(faqs.map((f) => f.question.trim()));
    expect(entities.map((q) => q.acceptedAnswer.text)).toEqual(faqs.map((f) => f.answer));
  });

  it("emits nothing when a page has no FAQs", () => {
    expect(faqNode(SITE_URL, [])).toBeNull();
    expect(find(contactGraph({ title: "Contact" }), "FAQPage")).toBeUndefined();
  });

  it("starts at Home and leaves the link off the current page", () => {
    const items = prune(breadcrumbNode(`${SITE_URL}/about`, [{ name: "About", path: "/about" }])).itemListElement as Record<string, unknown>[];
    expect(items[0]).toMatchObject({ position: 1, name: "Home", item: SITE_URL });
    expect(items[1]).toEqual({ "@type": "ListItem", position: 2, name: "About" });
  });
});

describe("service page", () => {
  const svc = find(pages.service, "Service")!;

  it("makes the service the main entity, provided by Dr. Firas", () => {
    expect(find(pages.service, "MedicalWebPage")!.mainEntity).toEqual({ "@id": svc["@id"] });
    expect(svc.name).toBe("Composite Bonding");
    expect(svc.provider).toEqual({ "@id": ID.person });
    expect(find(pages.service, "MedicalProcedure")).toBeUndefined();
  });

  it("states a 'from' price as a minimum, never a fixed price", () => {
    const spec = (svc.offers as { priceSpecification: Record<string, unknown> }).priceSpecification;
    expect(spec).toMatchObject({ minPrice: 400, priceCurrency: "AED", unitText: "per tooth" });
    expect(spec).not.toHaveProperty("price");
  });

  it("recognises 'Starting from' and keeps an exact price exact", () => {
    const spec = (label: string) => {
      const graph = serviceGraph({ service, pageTitle: "x", heading: "x", price: { label, amount: 400, unit: null } });
      return prune((find(graph, "Service")!.offers as { priceSpecification: Record<string, unknown> }).priceSpecification);
    };
    expect(spec("Starting from AED 400 per Tooth")).toMatchObject({ minPrice: 400 });
    expect(spec("AED 400")).toEqual({ "@type": "UnitPriceSpecification", price: 400, priceCurrency: "AED" });
  });

  it("has no offer when the page shows no price", () => {
    const graph = serviceGraph({ service, pageTitle: "x", heading: "x" });
    expect(prune(find(graph, "Service")!)).not.toHaveProperty("offers");
  });

  it("strips the city from service names", () => {
    expect(serviceName("Composite Bonding in Dubai")).toBe("Composite Bonding");
    expect(serviceName("Invisalign Dubai")).toBe("Invisalign");
    expect(serviceName("Porcelain Veneers")).toBe("Porcelain Veneers");
  });
});

describe("blog post", () => {
  const article = find(pages.post, "BlogPosting")!;

  it("is written by Dr. Firas and about the treatment it supports", () => {
    expect(article.author).toEqual({ "@id": ID.person });
    expect(article.about).toEqual(serviceStub(services[1]));
    expect(article.articleSection).toBe("Porcelain Veneers");
    expect(article.image).toBe(`${SITE_URL}/cover.jpg`);
  });

  it("uses ISO 8601 dates", () => {
    expect(article.datePublished).toBe("2026-05-22T18:04:49.243Z");
    expect(article.dateModified).toBe("2026-12-14T11:59:01.987Z");
  });

  it("claims a medical review only for reviewed posts", () => {
    const reviewed = find(pages.post, "MedicalWebPage")!;
    expect(reviewed.reviewedBy).toEqual({ "@id": ID.person });
    expect(reviewed.lastReviewed).toBe("2026-05-22");

    const plain = blogPostGraph({ post: { ...post, reviewedAt: null }, pageTitle: post.title });
    expect(find(plain, "MedicalWebPage")).toBeUndefined();
    expect(JSON.stringify(prune(plain))).not.toMatch(/reviewedBy|lastReviewed/);
  });
});

describe("listings and gallery", () => {
  it("lists every service on the services page", () => {
    const list = find(pages.services, "ItemList")!;
    expect(list.itemListElement).toHaveLength(2);
  });

  it("keeps the blog and its page as separate nodes", () => {
    const blog = find(pages.blog, "Blog")!;
    expect(blog).not.toHaveProperty("breadcrumb");
    expect(find(pages.blog, "CollectionPage")!.mainEntity).toEqual({ "@id": blog["@id"] });
  });

  it("describes each gallery image by its title, group and treatment only", () => {
    const images = find(pages.gallery, "ImageGallery")!.image as Record<string, unknown>[];
    expect(prune(images[0])).toEqual({
      "@type": "ImageObject",
      contentUrl: "https://x.public.blob.vercel-storage.com/gap.jpg",
      name: "Gapped Teeth",
      caption: "Composite Bonding in Dubai: Gapped Teeth",
      about: serviceStub(services[0]),
    });
  });
});
