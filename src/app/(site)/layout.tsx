import Footer from "@/components/Footer";
import WhatsAppButton from "@/components/WhatsAppButton";
import { getSettings, DEFAULT_SETTINGS } from "@/lib/settings";
import { db } from "@/lib/db";
import { JsonLd } from "@/components/JsonLd";
import { siteGraph } from "@/lib/schema/entities";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const raw = await getSettings();
  const s = { ...DEFAULT_SETTINGS, ...raw };
  const services = await db.service.findMany({
    where: { published: true },
    orderBy: { order: "asc" },
    select: { title: true, slug: true },
  });

  return (
    <>
      {/* Person, practice and website: the entities every public page refers to */}
      <JsonLd graph={siteGraph(s, services)} />
      {children}
      <Footer />
      <WhatsAppButton
        whatsappUrl={s.whatsapp}
        doctorName={s.doctorName}
        heroImageUrl={s.heroImageUrl || undefined}
      />
    </>
  );
}
