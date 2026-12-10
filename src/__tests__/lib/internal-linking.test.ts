import { describe, expect, it } from "vitest";
import { guidesForService, mentionsService, relatedPosts, SERVICE_TOPICS } from "@/lib/serviceTopics";
import { withServiceDefaults } from "@/lib/serviceDefaults";
import { iconUrl } from "@/lib/html";

const post = (slug: string) => ({ slug, title: slug.replace(/-/g, " ") });

describe("guidesForService", () => {
  it("lists featured guides before newer posts", () => {
    const posts = ["composite-edge-bonding-removal-dubai", "composite-bonding-price-in-dubai", "do-veneers-look-natural"].map(post);
    expect(guidesForService("composite-bonding-dubai", posts).map((p) => p.slug)).toEqual([
      "composite-bonding-price-in-dubai",
      "composite-edge-bonding-removal-dubai",
    ]);
  });

  it("only features posts that belong to the treatment", () => {
    for (const [slug, topic] of Object.entries(SERVICE_TOPICS)) {
      for (const f of topic.featured ?? []) expect(mentionsService(slug, f), `${slug}: ${f}`).toBe(true);
    }
  });
});

describe("relatedPosts", () => {
  const posts = ["a", "b", "c", "d", "e", "f"].map((x) => post(`composite-${x}`));

  it("gives every post in a topic the same number of links in and out", () => {
    const inbound = new Map<string, number>();
    for (const p of posts) {
      const related = relatedPosts(p, posts);
      expect(related).toHaveLength(4);
      expect(related.map((r) => r.slug)).not.toContain(p.slug);
      for (const r of related) inbound.set(r.slug, (inbound.get(r.slug) ?? 0) + 1);
    }
    expect([...inbound.values()]).toEqual([4, 4, 4, 4, 4, 4]);
  });

  it("stays on the same treatment", () => {
    expect(relatedPosts(post("do-veneers-look-natural"), [...posts, post("no-prep-veneers")]).map((p) => p.slug)).toEqual([
      "no-prep-veneers",
    ]);
  });
});

describe("withServiceDefaults", () => {
  const empty = { slug: "invisalign-dubai", content: null, faqItems: null, metaTitle: null, metaDesc: null };

  it("fills in empty fields, including an empty editor paragraph", () => {
    const s = withServiceDefaults({ ...empty, content: "<p>&nbsp;</p>", faqItems: "[]" } as never) as { content: string; faqItems: string; metaTitle: string };
    expect(s.content).toContain("What is Invisalign?");
    expect(JSON.parse(s.faqItems)).toHaveLength(10);
    expect(s.metaTitle).toBe("Invisalign Dubai");
  });

  it("keeps what the dashboard has, and leaves other treatments alone", () => {
    const edited = { ...empty, content: "<p>New</p>", metaTitle: "Mine" };
    expect(withServiceDefaults(edited as never)).toMatchObject({ content: "<p>New</p>", metaTitle: "Mine" });
    const other = { slug: "porcelain-veneers-dubai", content: null };
    expect(withServiceDefaults(other)).toBe(other);
  });
});

describe("iconUrl", () => {
  it("resizes uploads and leaves .ico, .svg and other hosts alone", () => {
    const blob = "https://x.public.blob.vercel-storage.com/uploads/a.png";
    expect(iconUrl(blob, 96)).toBe(`/_next/image?url=${encodeURIComponent(blob)}&w=96&q=75`);
    for (const u of ["/favicon.ico", blob.replace("png", "svg"), "https://example.com/a.png"]) expect(iconUrl(u, 96)).toBe(u);
  });
});
