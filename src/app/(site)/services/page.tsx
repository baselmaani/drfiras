export const revalidate = 60;

import type { Metadata } from "next";
import { SITE_URL, withBrand } from "@/lib/constants";
import { getSettings, DEFAULT_SETTINGS } from "@/lib/settings";
import Navbar from "@/components/Navbar";
import ContactSection from "@/components/ContactSection";
import ServicesGrid from "@/components/ServicesGrid";
import BeforeAfter from "@/components/BeforeAfter";
import FAQ from "@/components/FAQ";
import { JsonLd } from "@/components/JsonLd";
import { servicesListingGraph } from "@/lib/schema/pages";
import { db } from "@/lib/db";

export async function generateMetadata(): Promise<Metadata> {
  const raw = await getSettings();
  const s = { ...DEFAULT_SETTINGS, ...raw };
  const title = s.seoServicesTitle || `Cosmetic Dentistry Services Dubai`;
  const description = s.seoServicesDesc || `Explore composite bonding, Invisalign, veneers, and smile makeovers by ${s.doctorName} in Dubai.`;
  const url = `${SITE_URL}/services`;
  return {
    title: { absolute: withBrand(title) },
    description,
    ...(s.seoServicesKeywords && { keywords: s.seoServicesKeywords }),
    alternates: { canonical: url },
    openGraph: {
      title: withBrand(title),
      description,
      url,
      type: "website",
      ...(s.heroImageUrl && { images: [{ url: s.heroImageUrl, width: 1200, height: 630 }] }),
    },
    twitter: {
      card: "summary_large_image",
      title: withBrand(title),
      description,
      ...(s.heroImageUrl && { images: [s.heroImageUrl] }),
    },
  };
}

export default async function ServicesPage() {
  const raw = await getSettings();
  const s = { ...DEFAULT_SETTINGS, ...raw };
  const title = s.seoServicesTitle || `Cosmetic Dentistry Services Dubai`;
  const description = s.seoServicesDesc || `Explore composite bonding, Invisalign, veneers, and smile makeovers by ${s.doctorName} in Dubai.`;

  let servicesFaqItems: { question: string; answer: string }[] = [];
  if (s.servicesFaqItems) {
    try { servicesFaqItems = JSON.parse(s.servicesFaqItems); } catch { /* keep empty */ }
  }

  const services = await db.service.findMany({
    where: { published: true },
    orderBy: { order: "asc" },
    select: { title: true, slug: true },
  });

  return (
    <>
      <JsonLd
        graph={servicesListingGraph({ title: withBrand(title), description, faqs: servicesFaqItems, services })}
      />
      <Navbar />
      <main className="bg-[#0d0d0d] min-h-screen pt-[68px]">
        {/* Header */}
        <section className="py-20 text-center border-b border-white/[0.06]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6">
            <p className="text-[#c9a84c] text-[11px] font-semibold uppercase tracking-[0.28em] mb-3">
              What We Offer
            </p>
            <h1
              className="text-4xl md:text-5xl font-bold text-white mb-5"
              style={{ fontFamily: "var(--font-playfair)" }}
            >
              Our Services
            </h1>
            <p className="text-white/60 text-[15px] leading-relaxed">
              From subtle enhancements to complete smile makeovers — discover how Dr. Firas can transform your smile.
            </p>
          </div>
        </section>

        <ServicesGrid showHeading={false} />
      </main>
      {servicesFaqItems.length > 0 && <FAQ items={servicesFaqItems} />}
      <ContactSection />
    </>
  );
}

