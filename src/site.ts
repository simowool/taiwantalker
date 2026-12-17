// One place for site-wide settings. Edit here, nowhere else.
export const SITE = {
  name: 'Taiwan Talker',
  tagline: 'Taiwan, explained. Every answer sourced.',
  url: 'https://taiwantalker.com',
  operator: 'the TaiwanTalker Team',
  // Reader messages go through the form at /contact and land in /review.
  contactPath: '/contact',
  // Buttondown: create a free account, then put your username here.
  // Leave empty to hide the subscribe form.
  buttondownUsername: 'taiwantalker',
  // Cloudflare Web Analytics token (Dashboard → Analytics → Web Analytics).
  // Leave empty to disable.
  cloudflareAnalyticsToken: '',
  // Months after which an answer is flagged "needs re-verification".
  staleAfterMonths: 6,
};

export const CATEGORIES: Record<string, string> = {
  company: 'Company & work',
  visa: 'Visas & residency',
  tax: 'Tax',
  banking: 'Banking & money',
  health: 'Health insurance',
  housing: 'Housing',
  family: 'Family & school',
  life: 'Daily life',
};

// One or two sentences shown at the top of each section hub (/topics/<key>).
export const CATEGORY_INTROS: Record<string, string> = {
  company: 'Setting up and running a business in Taiwan: company registration, foreign investment approval, hiring and invoicing.',
  visa: 'Residence and work rights: the Gold Card, ARCs, permanent residency (APRC) and bringing your family.',
  tax: 'Who counts as a Taiwan tax resident, what is withheld from your salary, and how to file and get refunds.',
  banking: 'Bank accounts, transfers and investing in Taiwan as a foreigner, starting with the ID you need to open an account, with or without an ARC.',
  health: 'National Health Insurance: when you can join, what it costs and what happens when you leave.',
  housing: 'Renting and buying: deposits, contracts and what landlords can and cannot ask for.',
  family: 'Bringing your spouse and children to Taiwan: family residence permits, dependants’ work rights, school and health insurance.',
  life: 'Phones, driving licences and the everyday paperwork of living in Taiwan.',
};

export const topicUrl = (key: string) => `/topics/${key}`;

// News stage labels (see NEWS.md).
export const STAGES: Record<string, string> = {
  'in-force': 'In force',
  announced: 'Announced',
  proposed: 'Proposed',
  discussion: 'Under discussion',
};
export const newsUrl = (id: string) => `/news/${id}`;

// Hero / share picture of a news story: the realistic AI picture when the story has an
// imagePrompt (served by the Worker, falls back to the graphic), else its own image.
export function newsHero(n: { id: string; data: { image?: { src: string; alt: string; credit: string }; imagePrompt?: string; imageAlt?: string } }) {
  const d = n.data;
  if (d.imagePrompt) return { src: `/img/news/${n.id}.jpg`, alt: d.imageAlt ?? d.image?.alt ?? '', credit: 'AI-generated image, not a photo of the event', ai: true };
  if (d.image) return { ...d.image, ai: false };
  return undefined;
}
