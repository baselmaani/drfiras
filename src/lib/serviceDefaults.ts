// Built-in copy for treatment pages whose dashboard entry is still incomplete.
// Anything filled in on the dashboard wins; these only cover empty fields.
// (Invisalign used to be a hard-coded page, so its dashboard edits never showed.)
type Faq = { question: string; answer: string };
type ServiceDefaults = { metaTitle: string; metaDesc: string; content: string; faqs: Faq[] };

const SERVICE_DEFAULTS: Record<string, ServiceDefaults> = {
  "invisalign-dubai": {
    metaTitle: "Invisalign Dubai",
    metaDesc:
      "Straighten your teeth discreetly with Invisalign in Dubai by Dr. Firas Zoghieb. Clear, removable aligners. No metal braces. Free consultation at our Al Wasl clinic.",
    content: `
<h2>What is Invisalign?</h2>
<p>Invisalign is the world's most trusted clear aligner system, used to straighten teeth without metal wires or brackets. Using a series of custom-made, removable plastic aligners, Invisalign gradually moves your teeth into their ideal position — giving you a straighter, more confident smile.</p>
<p>Dr. Firas Zoghieb is a certified Invisalign provider at his clinic in Al Wasl, Dubai. He combines clinical precision with an aesthetic eye to ensure your results are not only straighter — but beautifully proportioned.</p>
<h2>What Can Invisalign Treat?</h2>
<ul><li>Crowded or overlapping teeth</li><li>Gaps between teeth</li><li>Overbite and underbite</li><li>Crossbite and open bite</li><li>Mild to moderate misalignment</li><li>Relapse after previous orthodontic treatment</li></ul>
<h2>The Invisalign Process</h2>
<p>Your Invisalign journey begins with a detailed consultation and digital scan of your teeth — no messy impressions. Dr. Firas will show you a 3D simulation of your expected results before treatment begins. Your custom aligners are then produced and delivered to the clinic, and you will receive new sets approximately every one to two weeks as your smile gradually transforms.</p>
<p>Progress check-ups every 6–8 weeks ensure your treatment stays on track. Once complete, retainers are provided to preserve your beautiful new smile.</p>
<h2>Why Choose Dr. Firas for Invisalign in Dubai?</h2>
<ul><li>Certified Invisalign Provider — accredited by Align Technology</li><li>Experienced in combining Invisalign with cosmetic treatments for complete smile transformations</li><li>Gentle, minimally invasive approach with a focus on natural-looking results</li><li>Conveniently located in Al Wasl, Dubai with flexible appointment times</li><li>Free initial consultation — no obligation</li></ul>
`,
    faqs: [
      {
        question: "What is Invisalign and how does it work?",
        answer:
          "Invisalign uses a series of custom-made, clear plastic aligners to gradually shift your teeth into the correct position. Each set of aligners is worn for about one to two weeks before moving to the next set. The aligners are nearly invisible and can be removed for eating, drinking, and cleaning.",
      },
      {
        question: "How long does Invisalign treatment take in Dubai?",
        answer:
          "Treatment length depends on the complexity of your case. Minor corrections can take as little as 3–6 months, while moderate to complex cases may take 12–18 months. Dr. Firas will give you a personalised timeline estimate during your free consultation.",
      },
      {
        question: "Is Invisalign painful?",
        answer:
          "Most patients experience mild pressure or discomfort for a few days when switching to a new set of aligners — this is normal and a sign the aligners are working. The discomfort is generally much less than with traditional metal braces and typically resolves within 2–3 days.",
      },
      {
        question: "Can I eat and drink with Invisalign aligners in?",
        answer:
          "You should remove your aligners before eating or drinking anything other than plain water. This prevents staining and damage to the aligners, and protects your teeth from decay caused by food trapped under the trays. Aligners should be worn for 20–22 hours per day for best results.",
      },
      {
        question: "Am I a good candidate for Invisalign?",
        answer:
          "Invisalign is suitable for correcting mild to moderate crowding, spacing, overbite, underbite, and crossbite issues. Severe orthodontic cases may require traditional braces. Dr. Firas will assess your teeth at your consultation and advise whether Invisalign is the right option for you.",
      },
      {
        question: "How much does Invisalign cost in Dubai?",
        answer:
          "Invisalign costs vary depending on the length and complexity of treatment. During your free consultation at our Al Wasl clinic, Dr. Firas Zoghieb will provide a detailed, transparent quote with no hidden fees. Flexible payment options may be available.",
      },
      {
        question: "Is Invisalign covered by dental insurance in the UAE?",
        answer:
          "Some UAE dental insurance plans cover a portion of orthodontic treatment, which may include Invisalign. We recommend checking your specific policy. Our team can provide the necessary documentation to help you submit a claim.",
      },
      {
        question: "How often do I need appointments during Invisalign treatment?",
        answer:
          "You will typically have progress check-ups every 6–8 weeks so Dr. Firas can monitor your tooth movement and provide the next sets of aligners. These appointments are usually brief and straightforward.",
      },
      {
        question: "Will I need retainers after Invisalign?",
        answer:
          "Yes. Retainers are an essential part of any orthodontic treatment. After completing Invisalign, you will be provided with retainers to wear at night to maintain your new smile. Without retainers, teeth can gradually shift back over time.",
      },
      {
        question: "What is the difference between Invisalign and traditional braces?",
        answer:
          "Invisalign aligners are clear, removable, and more comfortable than metal braces. They have no wires or brackets that can irritate the cheeks or gums. Traditional braces are fixed and may be more effective for very complex cases, but Invisalign is suitable for the vast majority of patients who prefer a discreet option.",
      },
    ],
  },
};

type Fillable = {
  metaTitle?: string | null;
  metaDesc?: string | null;
  content?: string | null;
  faqItems?: string | null;
};

export function withServiceDefaults<T extends Fillable & { slug: string }>(service: T): T {
  const d = SERVICE_DEFAULTS[service.slug];
  if (!d) return service;
  const hasFaqs = service.faqItems && service.faqItems.trim() !== "[]" && service.faqItems.trim() !== "";
  return {
    ...service,
    metaTitle: service.metaTitle || d.metaTitle,
    metaDesc: service.metaDesc || d.metaDesc,
    content: service.content?.replace(/<[^>]*>|&nbsp;/g, "").trim() ? service.content : d.content,
    faqItems: hasFaqs ? service.faqItems : JSON.stringify(d.faqs),
  };
}
