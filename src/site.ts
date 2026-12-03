// One place for site-wide settings. Edit here, nowhere else.
export const SITE = {
  name: 'Taiwan Talker',
  tagline: 'Taiwan, explained. Every answer sourced.',
  url: 'https://taiwantalker.com',
  operator: 'the TaiwanTalker Team',
  contactEmail: 'hello@taiwantalker.com', // change before launch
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
