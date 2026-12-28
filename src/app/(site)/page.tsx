export const revalidate = 60;

import type { Metadata } from "next";
import { getSettings, DEFAULT_SETTINGS } from "@/lib/settings";
import { SITE_NAME, SITE_URL } from "@/lib/constants";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import About from "@/components/About";
import ServicesGrid from "@/components/ServicesGrid";
import BeforeAfter from "@/components/BeforeAfter";
import GoogleReviews from "@/components/GoogleReviews";
import ContactSection from "@/components/ContactSection";
import FAQSection from "@/components/FAQSection";
import { JsonLd } from "@/components/JsonLd";
import { homeGraph } from "@/lib/schema/pages";

export async function generateMetadata(): Promise<Metadata> {
  const raw = await getSettings();
  const s = { ...DEFAULT_SETTINGS, ...raw };
  const title = s.seoHomeTitle || `${s.doctorName} | Composite Bonding & Cosmetic Dentist Dubai`;
  const description = s.seoHomeDesc || `Cosmetic dentistry in Al Wasl, Dubai with ${s.doctorName}: composite bonding, Invisalign, veneers and whitening. Book a free consultation.`;
  return {
    title: { absolute: title },
    description,
    keywords: s.seoHomeKeywords || "cosmetic dentist dubai, composite bonding dubai, invisalign dubai, veneers dubai",
    alternates: { canonical: SITE_URL },
    openGraph: {
      title,
      description,
      url: SITE_URL,
      type: "website",
      ...(s.heroImageUrl && { images: [{ url: s.heroImageUrl, width: 1200, height: 630 }] }),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(s.heroImageUrl && { images: [s.heroImageUrl] }),
    },
  };
}

export default async function Home() {
  const raw = await getSettings();
  const s = { ...DEFAULT_SETTINGS, ...raw };
  let faqItems: { question: string; answer: string }[] = [];
  if (s.faqItems) {
    try { faqItems = JSON.parse(s.faqItems); } catch { /* keep empty */ }
  }
  const title = s.seoHomeTitle || `${s.doctorName} | Composite Bonding & Cosmetic Dentist Dubai`;
  return (
    <>
      <JsonLd
        graph={homeGraph({
          title,
          description: s.heroBody,
          faqs: faqItems,
          hasPhoto: Boolean(s.doctorPhotoUrl || s.heroImageUrl),
        })}
      />
      <Navbar />
      <Hero />
      <ServicesGrid />
      <BeforeAfter />
      <GoogleReviews />
      <ContactSection />
      <About />
      <FAQSection />
    </>
  );
}



