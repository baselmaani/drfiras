// The three entities every public page shares: Dr. Firas (the person), the
// practice listing he works from, and the website. Pages point at them by @id.
import {
  SITE_NAME,
  SITE_URL,
  GEO_LAT,
  GEO_LNG,
  GOOGLE_MAPS_CID,
  GOOGLE_BUSINESS_NAME,
  OPENING_HOURS,
} from "@/lib/constants";
import type { JsonLdNode } from "./serialize";

export const LANG = "en-AE";

export const ID = {
  person: `${SITE_URL}/#person`,
  personImage: `${SITE_URL}/#person-image`,
  practice: `${SITE_URL}/#practice`,
  website: `${SITE_URL}/#website`,
};

export const ref = (id: string) => ({ "@id": id });

// Absolute URL for a path or an already-absolute URL.
export function absUrl(url: string): string {
  return url.startsWith("/") ? `${SITE_URL}${url}` : url;
}

export const serviceUrl = (slug: string) => `${SITE_URL}/services/${slug}`;

// "Composite Bonding in Dubai" → "Composite Bonding": the place is carried by
// areaServed, not by the treatment's name.
export function serviceName(title: string): string {
  return title.replace(/\s+(in\s+)?Dubai\s*$/i, "").trim() || title.trim();
}

// A service as other pages refer to it. It carries its own type, name and url,
// so the reference reads correctly on pages that don't hold the full node.
export function serviceStub(service: { title: string; slug: string }): JsonLdNode {
  const url = serviceUrl(service.slug);
  return { "@type": "Service", "@id": `${url}#service`, name: serviceName(service.title), url };
}

export const DUBAI = { "@type": "City", name: "Dubai", sameAs: "https://www.wikidata.org/wiki/Q612" };

// "+971 50 869 6919" → "+971508696919"
function e164(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  return digits ? `+${digits}` : "";
}

// The address setting ends with the city, which addressLocality already states.
function streetAddress(address: string): string {
  return address.replace(/,?\s*Dubai(,?\s*(UAE|United Arab Emirates))?\s*$/i, "").trim();
}

type Settings = Record<string, string>;

export function siteGraph(s: Settings, services: { title: string; slug: string }[]): JsonLdNode[] {
  const fullName = s.doctorName || SITE_NAME;
  const honorific = /^Dr\.?\s+/i.test(fullName) ? "Dr." : "";
  const name = fullName.replace(/^Dr\.?\s+/i, "").trim();
  const [givenName, ...rest] = name.split(/\s+/);
  const familyName = rest.join(" ");
  const photo = s.doctorPhotoUrl || s.heroImageUrl;

  // Shown only when filled in on Dashboard → Settings.
  const credentials = [
    s.doctorQualifications && {
      "@type": "EducationalOccupationalCredential",
      credentialCategory: "degree",
      name: s.doctorQualifications,
    },
    s.doctorLicense && {
      "@type": "EducationalOccupationalCredential",
      credentialCategory: "license",
      name: `Dubai Health Authority licence ${s.doctorLicense}`,
      recognizedBy: { "@type": "Organization", name: "Dubai Health Authority" },
    },
  ].filter(Boolean);

  const person: JsonLdNode = {
    "@type": "Person",
    "@id": ID.person,
    name,
    honorificPrefix: honorific,
    alternateName: honorific ? [fullName, `${honorific} ${givenName}`] : [],
    givenName,
    familyName,
    jobTitle: s.specialty,
    description: s.doctorBio || s.heroBody,
    url: `${SITE_URL}/about`,
    image: photo
      ? { "@type": "ImageObject", "@id": ID.personImage, contentUrl: absUrl(photo), caption: fullName }
      : undefined,
    hasCredential: credentials,
    worksFor: ref(ID.practice),
    knowsAbout: ["Composite Bonding", "Invisalign", "Dental Veneers", "Cosmetic Dentistry", "Smile Makeovers", "Teeth Whitening"],
    sameAs: [s.instagram, s.tiktok].filter(Boolean),
  };

  const practice: JsonLdNode = {
    "@type": "Dentist",
    "@id": ID.practice,
    // Must match the Google Business Profile listing name exactly.
    name: GOOGLE_BUSINESS_NAME,
    url: SITE_URL,
    telephone: e164(s.phone || ""),
    email: s.email,
    image: photo ? ref(ID.personImage) : undefined,
    logo: s.logoUrl ? absUrl(s.logoUrl) : undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: streetAddress(s.address || ""),
      addressLocality: "Dubai",
      addressRegion: "Dubai",
      addressCountry: "AE",
    },
    geo: { "@type": "GeoCoordinates", latitude: GEO_LAT, longitude: GEO_LNG },
    hasMap: `https://maps.google.com/?cid=${GOOGLE_MAPS_CID}`,
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [...OPENING_HOURS.days],
        opens: OPENING_HOURS.opens,
        closes: OPENING_HOURS.closes,
      },
    ],
    areaServed: DUBAI,
    medicalSpecialty: "https://schema.org/Dentistry",
    employee: ref(ID.person),
    hasOfferCatalog:
      services.length > 0
        ? {
            "@type": "OfferCatalog",
            name: "Cosmetic dental treatments",
            itemListElement: services.map((svc) => ({ "@type": "Offer", itemOffered: serviceStub(svc) })),
          }
        : undefined,
  };

  const website: JsonLdNode = {
    "@type": "WebSite",
    "@id": ID.website,
    url: SITE_URL,
    name: SITE_NAME,
    inLanguage: LANG,
    publisher: ref(ID.person),
  };

  return [person, practice, website];
}
