import { SITE_URL } from "@/lib/constants";
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Default: allow everything except private routes
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard/"],
      },
      // Explicitly allow major AI/LLM crawlers (still block dashboard & API)
      { userAgent: "GPTBot",             allow: "/", disallow: ["/dashboard/"] },
      { userAgent: "ChatGPT-User",       allow: "/", disallow: ["/dashboard/"] },
      { userAgent: "OAI-SearchBot",      allow: "/", disallow: ["/dashboard/"] },
      { userAgent: "Google-Extended",    allow: "/", disallow: ["/dashboard/"] },  // Gemini / AI Overviews
      { userAgent: "PerplexityBot",      allow: "/", disallow: ["/dashboard/"] },
      { userAgent: "ClaudeBot",          allow: "/", disallow: ["/dashboard/"] },
      { userAgent: "anthropic-ai",       allow: "/", disallow: ["/dashboard/"] },
      { userAgent: "Applebot",           allow: "/", disallow: ["/dashboard/"] },
      { userAgent: "cohere-ai",          allow: "/", disallow: ["/dashboard/"] },
      { userAgent: "Bytespider",         allow: "/", disallow: ["/dashboard/"] },
      { userAgent: "Meta-ExternalAgent", allow: "/", disallow: ["/dashboard/" ] },
      { userAgent: "FacebookBot",        allow: "/", disallow: ["/dashboard/" ] },
      { userAgent: "Amazonbot",          allow: "/", disallow: ["/dashboard/" ] },
      { userAgent: "AI2Bot",             allow: "/", disallow: ["/dashboard/"] },
    ],
    // sitemap-retired.xml is temporary: remove it with its route around Jan 2027
    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/sitemap-retired.xml`],
    host: SITE_URL,
  };
}
