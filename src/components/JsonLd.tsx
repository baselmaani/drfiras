import { serializeJsonLd, type JsonLdNode } from "@/lib/schema/serialize";

// Renders schema nodes as one JSON-LD script. The nodes come from the builders
// in src/lib/schema; this is the only place structured data is written to HTML.
export function JsonLd({ graph }: { graph: JsonLdNode[] }) {
  if (graph.length === 0) return null;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(graph) }} />;
}
