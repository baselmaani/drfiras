import Image from "next/image";
import { db } from "@/lib/db";
import { getSettings, DEFAULT_SETTINGS } from "@/lib/settings";
import { mentionsService } from "@/lib/serviceTopics";

const FALLBACK = [
  { id: 1, title: "Composite Bonding", treatment: "Composite Bonding", beforeImage: null },
  { id: 2, title: "Invisalign", treatment: "Invisalign", beforeImage: null },
  { id: 3, title: "Veneers", treatment: "Porcelain Veneers", beforeImage: null },
  { id: 4, title: "Smile Makeover", treatment: "Smile Makeover", beforeImage: null },
];

function BeforeAfterCard({ title, treatment, beforeImage }: {
  title: string;
  treatment: string;
  beforeImage: string | null;
}) {
  return (
    <div className="rounded-2xl overflow-hidden border border-[#c9a84c] transition-all">
      <div className="bg-[#111]">
        {beforeImage ? (
          <Image
            src={beforeImage}
            alt={`Before & After - ${treatment}`}
            width={0}
            height={0}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 384px"
            className="w-full h-auto block"
          />
        ) : (
          <div className="aspect-[3/4] flex items-center justify-center bg-gradient-to-br from-[#1a1a1a] to-[#222]">
            <svg className="w-10 h-10 text-white/15" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
        )}
      </div>

      <div className="p-4 bg-[#141414]">
        <p className="text-sm font-semibold text-white/80" style={{ fontFamily: "var(--font-playfair)" }}>
          {title}
        </p>
        {/* Most cards use the treatment name as their title; printing it twice
            only repeats the keyword (it was ~12 extra mentions per page). */}
        {treatment.trim().toLowerCase() !== title.trim().toLowerCase() && (
          <p className="text-xs text-white/60 mt-0.5">{treatment}</p>
        )}
      </div>
    </div>
  );
}

type BAItem = { id: number; title: string; treatment: string; beforeImage: string | null };

// With a service, shows only that treatment's cases (and nothing when there are
// none), so a veneers page never carries composite bonding photos and headings.
export default async function BeforeAfter({ service }: { service?: { slug: string; title: string } }) {
  const raw = await getSettings();
  const s = { ...DEFAULT_SETTINGS, ...raw };

  let items: BAItem[];
  try {
    const dbItems = await db.beforeAfter.findMany({
      where: { published: true },
      orderBy: { order: "asc" },
      ...(!service && { take: 6 }),
      select: { id: true, title: true, treatment: true, beforeImage: true },
    });
    items = dbItems.length > 0 ? dbItems : FALLBACK;
  } catch {
    items = FALLBACK;
  }

  if (service) {
    items = items.filter((i) => i.beforeImage && mentionsService(service.slug, `${i.treatment} ${i.title}`)).slice(0, 6);
    if (items.length === 0) return null;
  }

  return (
    <section id="before-after" className="py-20 bg-[#0f0f0f]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14">
          <p className="text-[#c9a84c] text-[11px] font-semibold uppercase tracking-[0.28em] mb-3">
            {s.beforeAfterEyebrow}
          </p>
          <h2
            className="text-3xl md:text-4xl font-bold text-white mb-4"
            style={{ fontFamily: "var(--font-playfair)" }}
          >
            {service ? `${service.title} Before & After` : s.beforeAfterHeading}
          </h2>
          <p className="text-white/60 max-w-xl mx-auto text-[15px] leading-relaxed">
            {service ? `Cases treated by ${s.doctorName}. Results vary from patient to patient.` : s.beforeAfterDesc}
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <BeforeAfterCard
              key={item.id}
              title={item.title}
              treatment={item.treatment}
              beforeImage={item.beforeImage}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
