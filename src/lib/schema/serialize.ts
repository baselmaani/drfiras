// One place turns schema nodes into the text of a JSON-LD <script>.

export type JsonLdNode = {
  "@type": string | string[];
  "@id"?: string;
  [key: string]: unknown;
};

// Drops values that would print as nothing: undefined, null, "", [] and {}.
// 0 and false are real values and stay.
export function prune<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(prune).filter((v) => !isEmpty(v)) as T;
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(value)) {
      const v = prune(raw);
      if (!isEmpty(v)) out[key] = v;
    }
    return out as T;
  }
  return value;
}

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null || v === "") return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object" && !(v instanceof Date)) return Object.keys(v as object).length === 0;
  return false;
}

// Titles and FAQ answers come from the dashboard and the AI connector. A "<"
// in any of them could close the <script> tag, so it is written as \u003c,
// which JSON parsers read back as "<".
export function serializeJsonLd(graph: JsonLdNode[]): string {
  return JSON.stringify({ "@context": "https://schema.org", "@graph": prune(graph) }).replace(/</g, "\\u003c");
}
