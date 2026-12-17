// Makes the share/hero image for a news story: public/images/news/<id>.png (1200×630).
// The same file is the story's hero image on the site and its og:image.
// Usage: node scripts/news-image.mjs src/content/news/<id>.md [...]   (default: stories without an image file)
// Reads title, category, stage and the optional figure { value, label } from the frontmatter.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const W = 1200, H = 630;
const OUT = 'public/images/news';
const font = (pkg, file) => readFileSync(join('node_modules/@fontsource', pkg, 'files', file));
const fonts = [
  { name: 'Fraunces', data: font('fraunces', 'fraunces-latin-400-normal.woff'), weight: 400 },
  { name: 'Fraunces', data: font('fraunces', 'fraunces-latin-600-normal.woff'), weight: 600 },
  { name: 'Fraunces', data: font('fraunces', 'fraunces-latin-700-normal.woff'), weight: 700 },
  { name: 'Inter', data: font('inter', 'inter-latin-500-normal.woff'), weight: 500 },
  { name: 'Inter', data: font('inter', 'inter-latin-600-normal.woff'), weight: 600 },
];
const CATEGORIES = { company: 'Company & work', visa: 'Visas & residency', tax: 'Tax', banking: 'Banking & money', health: 'Health insurance', housing: 'Housing', family: 'Family & school', life: 'Daily life' };
const STAGES = { 'in-force': 'In force', announced: 'Announced', proposed: 'Proposed', discussion: 'Under discussion' };
const ISLAND = 'M165.7 39.4L159.6 46.6L158.7 48.1L158.1 50.3L157.5 52.7L157.2 55.2L157.5 57.5L158.4 62.6L158.4 63.8L157.8 65.1L158.1 67.7L159.0 69.6L161.1 71.0L163.6 71.3L163.6 72.0L162.7 71.8L161.7 72.0L160.8 72.3L160.2 72.7L161.1 74.3L161.4 76.3L161.1 78.2L159.3 79.3L159.0 80.1L159.3 81.1L159.9 81.8L160.2 82.8L159.3 83.6L157.2 84.7L155.0 87.3L155.0 88.3L155.0 90.6L154.7 91.4L154.4 92.2L154.1 93.1L153.8 95.2L153.8 95.8L153.5 96.3L153.2 96.6L153.5 97.2L153.8 97.5L154.1 98.0L154.4 98.5L154.4 98.8L153.8 99.6L151.9 101.4L150.1 104.1L148.6 105.4L148.0 106.0L148.3 106.6L148.0 107.1L145.8 108.8L144.9 109.6L144.0 111.5L143.1 115.4L140.9 119.0L140.3 120.4L140.3 121.8L140.9 123.5L141.5 124.3L141.8 124.6L142.1 125.1L142.1 126.0L141.8 127.3L140.6 129.2L140.3 130.3L140.3 132.3L139.1 137.5L137.2 143.1L134.5 156.0L133.0 159.1L129.3 180.0L128.1 188.4L127.1 190.0L125.0 193.1L124.1 194.7L123.5 196.7L122.9 200.4L122.9 203.6L122.5 206.8L121.0 210.1L120.4 210.7L118.9 211.8L118.3 212.6L118.0 213.4L117.3 215.2L115.8 217.9L114.9 222.1L114.0 224.2L110.9 228.9L110.3 229.8L106.0 233.6L104.8 234.8L104.8 235.8L104.8 237.8L104.8 238.8L104.5 239.7L103.9 240.8L102.3 242.8L100.8 244.2L95.6 247.9L91.9 251.6L91.0 252.1L90.4 253.0L88.9 257.4L87.9 259.0L85.2 262.3L84.3 264.3L83.6 268.2L82.1 273.7L79.1 279.2L78.4 281.1L78.1 286.3L78.1 291.1L78.4 308.0L77.8 310.4L76.9 312.3L76.0 313.1L74.8 314.3L74.8 317.1L75.1 320.1L75.1 322.0L73.5 319.8L71.4 318.1L68.9 317.0L66.2 316.4L66.2 318.4L65.6 319.2L64.4 319.0L63.1 317.9L63.1 317.1L63.4 314.9L61.6 311.8L61.6 311.0L61.6 310.4L61.6 309.3L61.6 305.9L61.9 304.8L62.8 303.7L62.8 302.7L56.4 285.8L55.8 284.8L53.9 282.7L52.7 279.4L52.1 278.4L49.3 276.4L48.4 275.8L48.1 275.6L47.5 275.4L47.2 274.2L47.2 273.7L45.7 272.8L42.6 271.2L41.1 270.3L39.5 268.9L38.6 268.4L37.7 267.9L37.4 268.1L36.8 268.2L35.9 268.2L31.9 264.9L27.9 259.3L31.9 264.3L31.6 262.0L30.7 260.7L30.4 259.6L28.5 257.6L25.5 254.9L24.5 253.5L23.9 251.9L24.5 250.5L25.2 249.1L24.5 247.2L23.6 245.3L22.1 242.8L20.6 239.5L20.3 238.1L20.3 237.2L20.9 235.9L20.9 235.2L20.6 234.8L20.3 234.5L19.9 234.1L19.6 233.3L18.7 231.7L18.4 231.1L17.8 226.7L17.5 224.6L16.9 223.4L15.7 222.1L17.2 221.0L18.1 219.0L17.8 217.4L15.7 217.1L15.4 217.8L15.0 218.8L14.4 219.6L13.2 219.6L12.9 218.8L12.9 216.7L12.6 215.9L11.4 215.2L10.8 215.9L10.1 216.8L9.2 217.1L8.3 216.3L8.0 215.1L8.3 214.0L8.6 213.2L9.5 212.7L10.8 212.6L11.7 212.3L12.0 211.3L11.7 210.9L8.6 210.1L8.6 209.4L11.1 209.4L10.8 208.5L9.5 207.4L8.6 206.3L8.9 205.1L9.5 204.6L10.5 204.3L11.1 203.5L10.8 202.1L10.1 201.1L10.5 200.2L11.1 198.9L11.7 198.2L11.7 197.4L11.7 196.6L12.9 193.8L13.2 193.1L14.1 193.0L12.9 192.2L13.5 190.8L14.7 190.8L15.7 190.3L16.3 190.5L16.0 189.4L15.4 189.8L14.7 189.7L13.8 189.7L13.8 188.6L14.7 186.9L16.0 186.7L17.5 186.7L16.3 183.4L15.0 180.8L15.7 179.5L15.7 178.9L14.7 178.4L14.7 177.9L15.4 177.1L15.7 176.4L16.9 174.6L14.1 174.8L14.1 172.0L15.7 170.4L15.7 165.1L15.7 161.2L16.6 157.9L18.1 155.4L18.4 152.2L19.3 149.4L19.6 148.5L21.8 145.8L22.1 144.9L22.1 144.4L23.9 143.0L24.5 142.0L25.2 139.7L25.5 138.7L27.9 136.5L28.5 135.6L29.4 133.1L30.7 130.6L32.5 125.4L33.4 124.0L34.3 122.9L35.3 122.4L35.9 122.1L36.5 121.7L36.5 120.7L36.8 119.8L38.6 118.5L38.9 117.6L39.2 114.3L39.5 113.3L40.5 112.6L44.1 108.3L44.1 108.0L44.4 106.9L45.4 106.1L46.3 103.9L47.2 100.0L50.3 94.8L51.2 91.7L52.1 89.8L56.4 85.1L58.8 82.6L59.5 81.2L59.8 79.2L60.4 77.3L62.2 74.0L62.8 72.0L63.4 71.2L65.6 70.5L66.2 69.8L66.5 69.0L66.8 68.2L68.3 66.8L69.9 65.7L71.7 65.2L73.8 65.7L73.5 63.8L74.5 62.7L75.7 61.5L76.3 59.6L76.6 59.1L77.8 58.5L78.1 56.8L80.0 53.1L80.6 52.2L80.9 51.6L80.9 51.1L80.6 50.5L80.3 49.9L80.9 48.9L81.5 48.3L81.8 47.5L82.1 46.3L82.4 45.3L83.0 44.4L84.0 43.7L84.6 43.4L84.6 43.1L84.9 42.2L85.5 40.1L86.1 39.2L89.2 34.7L91.3 32.0L93.8 29.9L99.6 28.1L101.1 27.1L102.3 26.2L103.6 25.4L106.6 24.3L113.1 23.2L116.7 22.6L118.3 22.0L120.4 20.2L120.7 19.9L121.6 19.9L122.5 19.9L123.8 20.2L124.4 21.0L124.7 22.0L125.3 22.4L126.2 22.0L125.3 20.2L123.2 18.3L122.2 17.7L122.5 16.8L123.2 16.3L123.8 16.0L124.1 15.7L124.7 14.1L125.6 12.2L127.8 10.4L131.1 8.8L134.5 8.0L138.2 8.3L139.4 9.4L142.8 14.0L144.0 16.3L144.3 16.2L145.2 16.0L146.1 15.8L146.7 16.0L146.7 16.3L146.4 16.8L146.1 17.2L146.1 18.0L146.4 18.3L147.7 19.3L148.0 19.6L148.6 20.1L149.8 20.5L164.5 24.1L165.7 24.8L165.1 25.9L165.1 26.8L165.1 28.5L166.0 31.4L167.0 32.6L167.6 32.9L169.7 32.6L170.9 32.6L172.2 33.1L173.4 33.7L174.3 34.5L167.6 37.8L165.7 39.4Z';

const CREAM = '#f4f1e8';
// One deep, muted ground per section so the front page doesn't read as one block of green.
// [background, island fill, soft text/outline]
const PALETTE = {
  company: ['#14523f', '#1c6a52', '#cfe0d6'],
  visa:    ['#1f3a5f', '#2a4d7a', '#cdd9e8'],
  tax:     ['#5b2333', '#742f43', '#ecd3d9'],
  banking: ['#23395b', '#2f4b75', '#d0dae9'],
  health:  ['#0f5257', '#176a70', '#cbe3e4'],
  housing: ['#7a3b22', '#94492b', '#f0d9cc'],
  family:  ['#4b2e57', '#5f3b6e', '#e2d4e8'],
  life:    ['#2f3438', '#41474c', '#dcdcd6'],
};
const h = (type, style, children = []) => ({ type, props: { style: { display: 'flex', ...style }, children } });

function fm(text) {
  const block = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  const get = (k, src = block) => src.match(new RegExp('^' + k + ':\\s*"?(.*?)"?\\s*$', 'm'))?.[1];
  const fig = block.match(/^figure:\n((?:[ \t]+.*\n?)*)/m)?.[1];
  const sub = (k) => fig?.match(new RegExp('^\\s+' + k + ':\\s*"?(.*?)"?\\s*$', 'm'))?.[1];
  return { title: get('title'), category: get('category'), stage: get('stage'), value: sub('value'), label: sub('label') };
}

function card(d) {
  const [GREEN, FILL, MINT] = PALETTE[d.category] ?? PALETTE.company;
  const main = d.value
    ? [
        h('div', { fontFamily: 'Fraunces', fontWeight: 700, fontSize: d.value.length > 7 ? 120 : 150, lineHeight: 1, letterSpacing: -4, color: CREAM }, d.value),
        h('div', { fontFamily: 'Fraunces', fontWeight: 400, fontSize: 38, lineHeight: 1.2, color: MINT, marginTop: 22, maxWidth: 680 }, d.label ?? ''),
      ]
    : [h('div', { fontFamily: 'Fraunces', fontWeight: 600, fontSize: d.title.length > 70 ? 54 : 64, lineHeight: 1.1, letterSpacing: -1, color: CREAM, maxWidth: 720 }, d.title)];
  return h('div', { width: W - 128, height: H - 112, background: GREEN, position: 'relative', padding: '56px 64px', flexDirection: 'column', justifyContent: 'space-between' }, [
    // Taiwan outline, right side
    h('div', { position: 'absolute', left: 840, top: 40, width: 300, height: 550 },
      [{ type: 'svg', props: { width: 300, height: 550, viewBox: '0 0 182 330',
        children: [{ type: 'path', props: { d: ISLAND, fill: FILL, stroke: MINT, strokeWidth: 1.2 } }] } }]),
    h('div', { flexDirection: 'column' }, [
      h('div', { fontFamily: 'Inter', fontWeight: 600, fontSize: 22, letterSpacing: 3, color: CREAM }, 'TAIWAN TALKER · NEWS'),
      h('div', { fontFamily: 'Inter', fontWeight: 500, fontSize: 22, color: MINT, marginTop: 8 }, CATEGORIES[d.category] ?? ''),
    ]),
    h('div', { flexDirection: 'column' }, main),
    h('div', { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: 720, height: 44 }, [
      h('div', { fontFamily: 'Inter', fontWeight: 600, fontSize: 20, letterSpacing: 2, color: CREAM, borderWidth: 2, borderStyle: 'solid', borderColor: CREAM, paddingTop: 6, paddingBottom: 6, paddingLeft: 12, paddingRight: 12 }, (STAGES[d.stage] ?? '').toUpperCase()),
      h('div', { fontFamily: 'Inter', fontWeight: 500, fontSize: 22, color: MINT }, 'taiwantalker.com/news'),
    ]),
  ]);
}

const DIR = 'src/content/news';
const args = process.argv.slice(2);
const files = args.length ? args : readdirSync(DIR).filter((f) => f.endsWith('.md') && !existsSync(join(OUT, basename(f, '.md') + '.png'))).map((f) => join(DIR, f));
mkdirSync(OUT, { recursive: true });
for (const file of files) {
  const d = fm(readFileSync(file, 'utf8'));
  if (!d.title) { console.log('✗ ' + file + ': no title'); process.exitCode = 1; continue; }
  const svg = await satori(card(d), { width: W, height: H, fonts });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
  const out = join(OUT, basename(file, '.md') + '.png');
  writeFileSync(out, png);
  console.log('✓ ' + out + ' (' + Math.round(png.length / 1024) + ' KB)');
}
