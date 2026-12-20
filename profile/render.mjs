import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = resolve(ROOT, 'profile/config.json');
const DATA_PATH = resolve(ROOT, 'profile/data/github.json');
const CARDS_DIR = resolve(ROOT, 'profile/cards');
const README_PATH = resolve(ROOT, 'README.md');

const FONT_400 = readFileSync(
  resolve(ROOT, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2')
);
const FONT_700 = readFileSync(
  resolve(ROOT, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2')
);

const fontCache = new Map();

// 7-shade crimson ramps for the 40x40 face grid:
// Light mode maps dark pixels (hair/eyes) -> deep crimson, bright pixels (skin) -> pale blush.
// Dark mode flips the intensity ramp relative to the dark card so hair stays dark and skin glows warmly.
const PORTRAIT_SHADES = {
  light: ['#450406', '#6E070B', '#9A0B10', '#C41016', '#E1141A', '#F08A80', '#F7C6BF'],
  dark: ['#3E090C', '#610D12', '#8A1117', '#B81319', '#E1141A', '#FF5A5E', '#FFA8AA'],
};

// 5x7 bitmap pixel font for the header name grid.
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '.': ['00', '00', '00', '00', '00', '11', '11'],
  '-': ['000', '000', '000', '111', '000', '000', '000'],
  '_': ['0000', '0000', '0000', '0000', '0000', '0000', '1111'],
  ' ': ['00', '00', '00', '00', '00', '00', '00'],
};

// Simple 24x24 line icons for items missing from simple-icons.
const CUSTOM_LINE_ICONS = {
  csharp: [
    '<path d="M11 6.5a5.5 5.5 0 1 0 0 11" />',
    '<path d="M15.5 8.5v7M19.5 8.5v7M14 10.5h7M14 13.5h7" />',
  ].join(''),
  java: [
    '<path d="M5 10h10v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-5z" />',
    '<path d="M15 11h2.2a2.3 2.3 0 0 1 0 4.6H15" />',
    '<path d="M8 7c0-1.4 1.2-1.6 1.2-3M12 7c0-1.4 1.2-1.6 1.2-3M4 21h14" />',
  ].join(''),
  repo: [
    '<rect x="4" y="3" width="16" height="18" rx="2" />',
    '<path d="M8 3v18M11.5 8h5M11.5 12h4" />',
  ].join(''),
  star: '<path d="M12 3.5l2.6 5.3 5.9.8-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.8z" />',
  mail: [
    '<rect x="3" y="5" width="18" height="14" rx="2" />',
    '<path d="M3.5 6.5l8.5 6 8.5-6" />',
  ].join(''),
  pin: [
    '<path d="M12 21s6-5.2 6-10.5a6 6 0 1 0-12 0C6 15.8 12 21 12 21z" />',
    '<rect x="10" y="8.5" width="4" height="4" rx="0.8" />',
  ].join(''),
  code: '<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.5 5.5l-3 13" />',
};

const SIMPLE_ICON_MAP = {
  typescript: simpleIcons.siTypescript,
  python: simpleIcons.siPython,
  nodedotjs: simpleIcons.siNodedotjs,
  git: simpleIcons.siGit,
  docker: simpleIcons.siDocker,
  mysql: simpleIcons.siMysql,
  javascript: simpleIcons.siJavascript,
  react: simpleIcons.siReact,
  gmail: simpleIcons.siGmail,
  github: simpleIcons.siGithub,
};

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function unescapeXml(str) {
  return String(str)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function shortHash(text) {
  return createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function formatNumber(n) {
  return Number(n).toLocaleString('en-US');
}

function formatShortDate(iso, withYear = false) {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return withYear ? `${months[m - 1]} ${d}, ${y}` : `${months[m - 1]} ${d}`;
}

function renderIcon(slug, x, y, size, color) {
  const scale = (size / 24).toFixed(4);
  const si = SIMPLE_ICON_MAP[slug];
  if (si?.path) {
    return `<g transform="translate(${x}, ${y}) scale(${scale})"><path d="${si.path}" fill="${color}" /></g>`;
  }
  const line = CUSTOM_LINE_ICONS[slug] || CUSTOM_LINE_ICONS.code;
  return `<g transform="translate(${x}, ${y}) scale(${scale})" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${line}</g>`;
}

async function getSubsetFontBase64(weight, chars) {
  const unique = [...new Set(chars)].sort().join('');
  if (!unique) return null;
  const key = `${weight}:${unique}`;
  if (fontCache.has(key)) return fontCache.get(key);
  const src = weight === 700 ? FONT_700 : FONT_400;
  const buf = await subsetFont(src, unique, { targetFormat: 'woff2' });
  const b64 = Buffer.from(buf).toString('base64');
  fontCache.set(key, b64);
  return b64;
}

function extractCharsByWeight(svgBody) {
  const regular = new Set();
  const bold = new Set();
  const textTagRe = /<text\b([^>]*)>([\s\S]*?)<\/text>/g;
  let match;
  while ((match = textTagRe.exec(svgBody)) !== null) {
    const attrs = match[1];
    const inner = match[2];
    const isBoldText = /font-weight=["'](?:700|bold)["']/.test(attrs) || /\bbold\b/.test(attrs);
    // Strip tspan tags while checking if individual tspans override weight
    const tspanRe = /<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/g;
    let lastIdx = 0;
    let tMatch;
    while ((tMatch = tspanRe.exec(inner)) !== null) {
      const before = unescapeXml(inner.slice(lastIdx, tMatch.index).replace(/<[^>]+>/g, ''));
      const targetBefore = isBoldText ? bold : regular;
      for (const ch of before) targetBefore.add(ch);

      const tAttrs = tMatch[1];
      const tBold =
        /font-weight=["'](?:700|bold)["']/.test(tAttrs) ||
        (/\bbold\b/.test(tAttrs) && !/font-weight=["']400["']/.test(tAttrs)) ||
        (isBoldText && !/font-weight=["'](?:400|normal)["']/.test(tAttrs));
      const tContent = unescapeXml(tMatch[2].replace(/<[^>]+>/g, ''));
      const targetT = tBold ? bold : regular;
      for (const ch of tContent) targetT.add(ch);
      lastIdx = tMatch.index + tMatch[0].length;
    }
    const tail = unescapeXml(inner.slice(lastIdx).replace(/<[^>]+>/g, ''));
    const targetTail = isBoldText ? bold : regular;
    for (const ch of tail) targetTail.add(ch);
  }
  return { regular: [...regular].join(''), bold: [...bold].join('') };
}

async function wrapSvg({ width, height, title, css, body, themeColors }) {
  const { regular, bold } = extractCharsByWeight(body);
  const [b64Regular, b64Bold] = await Promise.all([
    getSubsetFontBase64(400, regular),
    getSubsetFontBase64(700, bold),
  ]);

  const fontFaces = [];
  if (b64Regular) {
    fontFaces.push(
      `@font-face { font-family: 'JetBrains Mono'; font-style: normal; font-weight: 400; src: url('data:font/woff2;base64,${b64Regular}') format('woff2'); }`
    );
  }
  if (b64Bold) {
    fontFaces.push(
      `@font-face { font-family: 'JetBrains Mono'; font-style: normal; font-weight: 700; src: url('data:font/woff2;base64,${b64Bold}') format('woff2'); }`
    );
  }

  const baseCss = `
${fontFaces.join('\n')}
svg { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.bold { font-weight: 700; }
.sq { transform-box: fill-box; transform-origin: center; }
${css}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
`.trim();

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">`,
    `  <title>${escapeXml(title)}</title>`,
    `  <style><![CDATA[\n${baseCss}\n  ]]></style>`,
    `  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="12" fill="${themeColors.card}" stroke="${themeColors.border}" stroke-width="2" />`,
    body,
    `</svg>`,
  ].join('\n');
}

function sampleBadge(x, y, c) {
  return [
    `<g transform="translate(${x}, ${y})">`,
    `  <rect x="0" y="0" width="96" height="22" rx="4" fill="${c.squares[0]}" stroke="${c.border}" stroke-width="1" />`,
    `  <rect x="7" y="7" width="8" height="8" rx="1.5" fill="${c.squares[3]}" />`,
    `  <text x="20" y="15" font-size="10.5" fill="${c.secondary}">Sample data</text>`,
    `</g>`,
  ].join('\n');
}

function sectionHeader(x, y, label, c) {
  return [
    `<g transform="translate(${x}, ${y})">`,
    `  <rect x="0" y="0" width="10" height="10" rx="2" fill="${c.squares[3]}" />`,
    `  <rect x="13" y="0" width="10" height="10" rx="2" fill="${c.squares[2]}" />`,
    `  <rect x="0" y="13" width="10" height="10" rx="2" fill="${c.squares[1]}" />`,
    `  <rect x="13" y="13" width="10" height="10" rx="2" fill="${c.squares[4]}" />`,
    `  <text x="34" y="17" font-size="15" class="bold" letter-spacing="1.4" fill="${c.text}">${escapeXml(label)}</text>`,
    `</g>`,
  ].join('\n');
}

// Compute 40x40 portrait grid once from avatar.jpg using sharp.
async function buildPortraitGrid(config) {
  const avatarPath = resolve(ROOT, config.avatar.path);
  const img = sharp(avatarPath);
  const meta = await img.metadata();
  const baseSide = Math.min(meta.width, meta.height);
  const cropSize = Math.round(baseSide * (config.avatar.crop?.size ?? 0.7));
  const left = Math.max(0, Math.min(meta.width - cropSize, Math.round(meta.width * (config.avatar.crop?.left ?? 0.15))));
  const top = Math.max(0, Math.min(meta.height - cropSize, Math.round(meta.height * (config.avatar.crop?.top ?? 0.03))));

  const { data } = await img
    .extract({ left, top, width: cropSize, height: cropSize })
    .resize(40, 40, { kernel: sharp.kernel.lanczos3 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const N = 40;
  const idx = (r, c) => (r * N + c) * 3;
  // Estimate plain background color from top corners.
  const bgR = (data[idx(0, 0)] + data[idx(0, N - 1)]) / 2;
  const bgG = (data[idx(0, 0) + 1] + data[idx(0, N - 1) + 1]) / 2;
  const bgB = (data[idx(0, 0) + 2] + data[idx(0, N - 1) + 2]) / 2;

  const isBgLike = (r, c) => {
    const i = idx(r, c);
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db);
    return dist < 52 || (data[i] > 232 && data[i + 1] > 232 && data[i + 2] > 232);
  };

  // Flood-fill from top, left, right edges so interior white (shirt collar) stays part of the subject.
  const bgMask = new Uint8Array(N * N);
  const queue = [];
  const tryEnqueue = (r, c) => {
    const pos = r * N + c;
    if (bgMask[pos]) return;
    if (isBgLike(r, c)) {
      bgMask[pos] = 1;
      queue.push(pos);
    }
  };
  for (let c = 0; c < N; c++) tryEnqueue(0, c);
  for (let r = 0; r < N; r++) {
    tryEnqueue(r, 0);
    tryEnqueue(r, N - 1);
  }
  while (queue.length) {
    const pos = queue.shift();
    const r = Math.floor(pos / N);
    const c = pos % N;
    if (r > 0) tryEnqueue(r - 1, c);
    if (r < N - 1) tryEnqueue(r + 1, c);
    if (c > 0) tryEnqueue(r, c - 1);
    if (c < N - 1) tryEnqueue(r, c + 1);
  }

  // Strip 1-pixel anti-aliased bright fringe where hair/shoulders meet the white JPEG background.
  const fringe = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const p = r * N + c;
      if (bgMask[p]) continue;
      const touchesBg =
        (r > 0 && bgMask[p - N]) ||
        (r < N - 1 && bgMask[p + N]) ||
        (c > 0 && bgMask[p - 1]) ||
        (c < N - 1 && bgMask[p + 1]);
      if (!touchesBg) continue;
      const i = p * 3;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      // Neutral grey/bright edge pixels (low saturation) are JPEG background bleed, not warm skin.
      const sat = Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
      if (lum > 145 && sat < 26) fringe.push(p);
    }
  }
  for (const p of fringe) bgMask[p] = 1;

  // Compute luminance for subject pixels and percentile-stretch to maximize facial detail across 7 shades.
  const lums = new Float32Array(N * N);
  const subjectLums = [];
  for (let p = 0; p < N * N; p++) {
    if (bgMask[p]) continue;
    const i = p * 3;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    lums[p] = lum;
    subjectLums.push(lum);
  }
  subjectLums.sort((a, b) => a - b);
  const lo = subjectLums[Math.floor(subjectLums.length * 0.04)] ?? 20;
  const hi = subjectLums[Math.floor(subjectLums.length * 0.96)] ?? 235;
  const span = Math.max(1, hi - lo);

  // Return 40x40 grid of -1 (empty bg) or 0..6 (darkest -> brightest subject shade).
  const grid = [];
  for (let r = 0; r < N; r++) {
    const row = [];
    for (let c = 0; c < N; c++) {
      const p = r * N + c;
      if (bgMask[p]) {
        row.push(-1);
      } else {
        const norm = Math.max(0, Math.min(1, (lums[p] - lo) / span));
        const shade = Math.min(6, Math.floor(norm * 7));
        row.push(shade);
      }
    }
    grid.push(row);
  }
  return grid;
}

// Build 5x7 pixel-font bitmap for the header name.
function buildNameMask(name, cols = 44, rows = 11) {
  const upper = name.trim().toUpperCase();
  const glyphs = [...upper].map((ch) => FONT_5X7[ch] || FONT_5X7[' ']);
  const textWidth = glyphs.reduce((sum, g, i) => sum + g[0].length + (i > 0 ? 1 : 0), 0);
  const startCol = Math.max(1, Math.floor((cols - textWidth) / 2));
  const startRow = Math.floor((rows - 7) / 2);

  const mask = Array.from({ length: rows }, () => Array(cols).fill(false));
  let curCol = startCol;
  for (const glyph of glyphs) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < glyph[r].length; c++) {
        if (glyph[r][c] === '1' && curCol + c < cols && startRow + r < rows) {
          mask[startRow + r][curCol + c] = true;
        }
      }
    }
    curCol += glyph[0].length + 1;
  }
  return mask;
}

// Deterministic sample data used only when profile/data/github.json does not exist.
function buildSampleData(config) {
  const rand = seededRand(25021777);
  const end = new Date('2026-12-20T00:00:00Z');
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 364);
  // Align start to Sunday like GitHub's contribution calendar.
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());

  const weeks = [];
  const cur = new Date(start);
  let totalContributions = 0;
  let dayIndex = 0;

  while (cur <= end) {
    const days = [];
    for (let wd = 0; wd < 7 && cur <= end; wd++) {
      const iso = cur.toISOString().slice(0, 10);
      let count = 0;
      // Plant a clear 21-day longest streak around day 210..230 and a 9-day current streak at the end.
      const daysFromEnd = Math.round((end - cur) / 86400000);
      if (dayIndex >= 210 && dayIndex <= 230) {
        count = 3 + Math.floor(rand() * 8);
      } else if (daysFromEnd <= 8) {
        count = 2 + Math.floor(rand() * 6);
      } else {
        const r = rand();
        if (r > 0.72) count = 5 + Math.floor(rand() * 8);
        else if (r > 0.48) count = 2 + Math.floor(rand() * 4);
        else if (r > 0.34) count = 1;
      }
      totalContributions += count;
      days.push({ date: iso, contributionCount: count, weekday: wd });
      cur.setUTCDate(cur.getUTCDate() + 1);
      dayIndex++;
    }
    weeks.push({ contributionDays: days });
  }

  return {
    isSample: true,
    stats: {
      commits: 418,
      prs: 26,
      issues: 14,
      stars: 19,
      repos: 12,
      followers: 15,
    },
    languages: [
      { name: 'TypeScript', percent: 34 },
      { name: 'JavaScript', percent: 23 },
      { name: 'C#', percent: 18 },
      { name: 'Java', percent: 14 },
      { name: 'Python', percent: 11 },
    ],
    repoLanguages: {},
    calendar: {
      totalContributions,
      weeks,
    },
  };
}

function loadGitHubData(config) {
  if (!existsSync(DATA_PATH)) {
    return buildSampleData(config);
  }
  const raw = JSON.parse(readFileSync(DATA_PATH, 'utf8'));
  return { ...raw, isSample: false };
}

function computeStreaks(calendar) {
  const days = [];
  for (const week of calendar.weeks || []) {
    for (const day of week.contributionDays || []) {
      days.push(day);
    }
  }
  if (!days.length) {
    return {
      days: [],
      total: 0,
      rangeStart: '',
      rangeEnd: '',
      longest: { count: 0, start: '', end: '', dates: [] },
      current: { count: 0, start: '', end: '' },
    };
  }

  let bestLen = 0;
  let bestStart = 0;
  let bestEnd = -1;
  let runLen = 0;
  let runStart = 0;

  for (let i = 0; i < days.length; i++) {
    if (days[i].contributionCount > 0) {
      if (runLen === 0) runStart = i;
      runLen++;
      if (runLen >= bestLen) {
        bestLen = runLen;
        bestStart = runStart;
        bestEnd = i;
      }
    } else {
      runLen = 0;
    }
  }

  // Current streak: walk backwards from the last day (allow today to be 0 if yesterday was active).
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0 && idx > 0 && days[idx - 1].contributionCount > 0) {
    idx--;
  }
  let curLen = 0;
  let curEnd = idx;
  let curStart = idx;
  while (idx >= 0 && days[idx].contributionCount > 0) {
    curLen++;
    curStart = idx;
    idx--;
  }

  const longestDates = bestLen > 0 ? days.slice(bestStart, bestEnd + 1).map((d) => d.date) : [];
  return {
    days,
    total: calendar.totalContributions ?? days.reduce((s, d) => s + d.contributionCount, 0),
    rangeStart: days[0].date,
    rangeEnd: days[days.length - 1].date,
    longest: {
      count: bestLen,
      start: bestLen > 0 ? days[bestStart].date : '',
      end: bestLen > 0 ? days[bestEnd].date : '',
      dates: longestDates,
    },
    current: {
      count: curLen,
      start: curLen > 0 ? days[curStart].date : '',
      end: curLen > 0 ? days[curEnd].date : '',
    },
  };
}

// Round language percentages to integers summing to exactly 100 (largest-remainder method).
function allocateLanguageSquares(languages, maxItems = 5) {
  const valid = (languages || []).filter((l) => l.percent > 0);
  if (!valid.length) return [];
  let items = valid.slice(0, maxItems).map((l) => ({ name: l.name, raw: l.percent }));
  if (valid.length > maxItems) {
    const rest = valid.slice(maxItems).reduce((s, l) => s + l.percent, 0);
    if (rest > 0) {
      items = valid.slice(0, maxItems - 1).map((l) => ({ name: l.name, raw: l.percent }));
      items.push({ name: 'Other', raw: rest + valid[maxItems - 1].percent });
    }
  }
  const sumRaw = items.reduce((s, x) => s + x.raw, 0);
  const scaled = items.map((x) => {
    const exact = (x.raw / sumRaw) * 100;
    return { name: x.name, count: Math.floor(exact), frac: exact - Math.floor(exact) };
  });
  let rem = 100 - scaled.reduce((s, x) => s + x.count, 0);
  const byFrac = [...scaled].sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < rem; i++) {
    byFrac[i % byFrac.length].count++;
  }
  return scaled.filter((x) => x.count > 0);
}

// =============================================================================
// 1. HEADER CARD (1280 x 420)
// =============================================================================
async function renderHeaderCard(config, portraitGrid, mode, c) {
  const width = 1280;
  const height = 420;
  const shades = PORTRAIT_SHADES[mode];

  // Left: 40x40 portrait grid
  const px0 = 40;
  const py0 = 30;
  const pPitch = 9;
  const pSize = 7.4;
  const portraitRects = [];
  for (let r = 0; r < 40; r++) {
    for (let col = 0; col < 40; col++) {
      const shadeIdx = portraitGrid[r][col];
      const fill = shadeIdx < 0 ? c.squares[0] : shades[shadeIdx];
      const x = px0 + col * pPitch;
      const y = py0 + r * pPitch;
      const delay = ((r + col) * 0.018).toFixed(3);
      portraitRects.push(
        `<rect class="sq p-sq" x="${x}" y="${y}" width="${pSize}" height="${pSize}" rx="1.6" fill="${fill}" style="animation-delay:${delay}s" />`
      );
    }
  }

  // Right: 5x7 pixel font name on 44x11 contribution square grid
  const cols = 44;
  const rows = 11;
  const gx0 = 440;
  const gy0 = 56;
  const gPitch = 18;
  const gSize = 14.5;
  const mask = buildNameMask(config.name, cols, rows);
  const rand = seededRand(1777);

  const litFill = mode === 'dark' ? c.squares[4] : c.squares[3];
  const sweepFill = mode === 'dark' ? '#FFD4D5' : '#FF5A5E';
  const idleBgFill = c.squares[0];

  const nameRects = [];
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = gx0 + col * gPitch;
      const y = gy0 + r * gPitch;
      const isLetter = mask[r][col];
      // Seeded random contribution level (0..3) shown at the start of the cycle.
      const rv = rand();
      const randLevel = rv > 0.84 ? 3 : rv > 0.62 ? 2 : rv > 0.36 ? 1 : 0;
      const delay = (col * 0.032 + r * 0.006).toFixed(3);
      if (isLetter) {
        nameRects.push(
          `<rect class="sq n-on rl-${randLevel}" x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="3" fill="${litFill}" style="animation-delay:${delay}s" />`
        );
      } else {
        nameRects.push(
          `<rect class="sq n-bg rl-${randLevel}" x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="3" fill="${idleBgFill}" style="animation-delay:${delay}s" />`
        );
      }
    }
  }

  const css = `
@media (prefers-reduced-motion: no-preference) {
  .p-sq { animation: pPop 13s ease-out infinite backwards; }
  .n-on.rl-0 { animation: nameOn0 13s ease-in-out infinite backwards; }
  .n-on.rl-1 { animation: nameOn1 13s ease-in-out infinite backwards; }
  .n-on.rl-2 { animation: nameOn2 13s ease-in-out infinite backwards; }
  .n-on.rl-3 { animation: nameOn3 13s ease-in-out infinite backwards; }
  .n-bg.rl-0 { animation: bgDim0 13s ease-in-out infinite backwards; }
  .n-bg.rl-1 { animation: bgDim1 13s ease-in-out infinite backwards; }
  .n-bg.rl-2 { animation: bgDim2 13s ease-in-out infinite backwards; }
  .n-bg.rl-3 { animation: bgDim3 13s ease-in-out infinite backwards; }
  .meta-in { animation: metaReveal 13s ease-out infinite backwards; }
}
@keyframes pPop {
  0%, 1% { opacity: 0; transform: scale(0.35); }
  5%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.35); }
}
${[0, 1, 2, 3]
  .map(
    (lvl) => `@keyframes nameOn${lvl} {
  0%, 7% { fill: ${c.squares[lvl]}; transform: scale(1); }
  12% { fill: ${litFill}; transform: scale(1.12); }
  16% { fill: ${litFill}; transform: scale(1); }
  25% { fill: ${litFill}; }
  29% { fill: ${sweepFill}; transform: scale(1.08); }
  34%, 81% { fill: ${litFill}; transform: scale(1); }
  88%, 100% { fill: ${c.squares[lvl]}; transform: scale(1); }
}
@keyframes bgDim${lvl} {
  0%, 7% { fill: ${c.squares[lvl]}; }
  14%, 81% { fill: ${idleBgFill}; }
  88%, 100% { fill: ${c.squares[lvl]}; }
}`
  )
  .join('\n')}
@keyframes metaReveal {
  0%, 9% { opacity: 0; transform: translateY(8px); }
  16%, 82% { opacity: 1; transform: translateY(0); }
  89%, 100% { opacity: 0; transform: translateY(6px); }
}
`;

  const body = `
  <g aria-label="Portrait grid">
    ${portraitRects.join('\n    ')}
  </g>
  <g aria-label="Name pixel grid">
    ${nameRects.join('\n    ')}
  </g>
  <g class="meta-in" style="animation-delay:0.4s">
    <rect x="440" y="294" width="12" height="12" rx="2.5" fill="${c.squares[3]}" />
    <text x="464" y="307" font-size="24" class="bold" fill="${c.text}">${escapeXml(config.role)}</text>
    ${renderIcon('pin', 438, 332, 18, c.squares[3])}
    <text x="464" y="346" font-size="16" fill="${c.secondary}">${escapeXml(config.location)}</text>
    <rect x="440" y="370" width="792" height="1.5" fill="${c.border}" />
    <text x="440" y="392" font-size="13" fill="${c.secondary}">@${escapeXml(config.username)}</text>
    <g transform="translate(1152, 381)">
      <rect x="0" y="0" width="12" height="12" rx="2" fill="${c.squares[0]}" />
      <rect x="16" y="0" width="12" height="12" rx="2" fill="${c.squares[1]}" />
      <rect x="32" y="0" width="12" height="12" rx="2" fill="${c.squares[2]}" />
      <rect x="48" y="0" width="12" height="12" rx="2" fill="${c.squares[3]}" />
      <rect x="64" y="0" width="12" height="12" rx="2" fill="${c.squares[4]}" />
    </g>
  </g>`;

  return wrapSvg({
    width,
    height,
    title: `${config.name} — ${config.role} (${config.location})`,
    css,
    body,
    themeColors: c,
  });
}

// =============================================================================
// 2. ABOUT CARD (1280 x 268) — git log --graph
// =============================================================================
async function renderAboutCard(config, c) {
  const width = 1280;
  const height = 96 + config.about.length * 44 + 20;
  const startY = 104;
  const stepY = 44;
  const lineEndY = startY + (config.about.length - 1) * stepY;
  const lineLen = Math.max(1, lineEndY - startY);

  const rows = config.about.map((entry, idx) => {
    const y = startY + idx * stepY;
    const hash = shortHash(`${entry.message}|${entry.date}`);
    const delay = (0.25 + idx * 0.34).toFixed(2);
    const colonIdx = entry.message.indexOf(':');
    const prefix = colonIdx > 0 ? entry.message.slice(0, colonIdx + 1) : '';
    const rest = colonIdx > 0 ? entry.message.slice(colonIdx + 1) : entry.message;

    const headBadge =
      idx === 0
        ? `<rect x="190" y="${y - 16}" width="124" height="22" rx="4" fill="${c.squares[0]}" stroke="${c.squares[3]}" stroke-width="1" />
           <text x="252" y="${y - 1}" font-size="12.5" class="bold" text-anchor="middle" fill="${c.squares[3]}">(HEAD -&gt; main)</text>`
        : '';
    const msgX = idx === 0 ? 330 : 190;
    const nodeFill = idx === 0 ? c.squares[4] : c.squares[3];

    return `
    <g class="commit-row" style="animation-delay:${delay}s">
      <rect class="sq" x="52" y="${y - 11}" width="12" height="12" rx="2.5" fill="${nodeFill}" />
      <text x="84" y="${y}" font-size="15" class="bold" fill="${c.squares[3]}">${hash}</text>
      ${headBadge}
      <text x="${msgX}" y="${y}" font-size="15.5" fill="${c.text}">${
        prefix ? `<tspan class="bold" fill="${c.squares[4]}">${escapeXml(prefix)}</tspan>${escapeXml(rest)}` : escapeXml(rest)
      }</text>
      <text x="1236" y="${y}" font-size="14" text-anchor="end" fill="${c.secondary}">${escapeXml(entry.date)}</text>
    </g>`;
  });

  const css = `
.branch-line { stroke-dasharray: ${lineLen}; stroke-dashoffset: 0; }
@media (prefers-reduced-motion: no-preference) {
  .branch-line { animation: drawBranch 12s linear infinite; }
  .commit-row { animation: commitIn 12s ease-out infinite backwards; }
}
@keyframes drawBranch {
  0%, 2% { stroke-dashoffset: ${lineLen}; opacity: 1; }
  16%, 84% { stroke-dashoffset: 0; opacity: 1; }
  91%, 100% { stroke-dashoffset: ${lineLen}; opacity: 0; }
}
@keyframes commitIn {
  0%, 1% { opacity: 0; transform: translateX(-10px); }
  6%, 82% { opacity: 1; transform: translateX(0); }
  88%, 100% { opacity: 0; transform: translateX(-6px); }
}
`;

  const body = `
  ${sectionHeader(40, 28, 'ABOUT', c)}
  <text x="1236" y="45" font-size="13" text-anchor="end" fill="${c.secondary}">$ git log --graph --oneline -n ${config.about.length}</text>
  <line x1="40" y1="68" x2="1240" y2="68" stroke="${c.border}" stroke-width="1.5" />
  <line class="branch-line" x1="58" y1="${startY - 5}" x2="58" y2="${lineEndY - 5}" stroke="${c.squares[2]}" stroke-width="3" stroke-linecap="square" />
  ${rows.join('\n')}`;

  return wrapSvg({
    width,
    height,
    title: `About ${config.name} — git log`,
    css,
    body,
    themeColors: c,
  });
}

// =============================================================================
// 3. STACK CARD (1280 x H) — 8 square tiles per row, flipping in one by one
// =============================================================================
async function renderStackCard(config, c) {
  const width = 1280;
  const cols = 8;
  const rowsCount = Math.ceil(config.stack.length / cols);
  const padX = 40;
  const gap = 16;
  const tile = Math.floor((width - padX * 2 - gap * (cols - 1)) / cols); // 136px
  const topY = 82;
  const height = topY + rowsCount * tile + (rowsCount - 1) * gap + 34;

  const tiles = [];
  const totalSlots = rowsCount * cols;
  for (let i = 0; i < totalSlots; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const x = padX + col * (tile + gap);
    const y = topY + row * (tile + gap);
    const item = config.stack[i];

    if (!item) {
      tiles.push(
        `<rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="10" fill="${c.squares[0]}" opacity="0.35" stroke="${c.border}" stroke-width="1" stroke-dasharray="4 4" />`
      );
      continue;
    }

    const delay = (i * 0.14).toFixed(2);
    tiles.push(`
    <g class="sq tile" style="animation-delay:${delay}s">
      <rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="10" fill="${c.squares[0]}" stroke="${c.border}" stroke-width="1.5" />
      <rect x="${x + 10}" y="${y + 10}" width="8" height="8" rx="1.5" fill="${c.squares[3]}" />
      <rect x="${x + 21}" y="${y + 10}" width="8" height="8" rx="1.5" fill="${c.squares[1]}" />
      ${renderIcon(item.icon, x + (tile - 42) / 2, y + 34, 42, c.text)}
      <text x="${x + tile / 2}" y="${y + tile - 20}" font-size="13.5" class="bold" text-anchor="middle" fill="${c.text}">${escapeXml(item.name)}</text>
    </g>`);
  }

  const css = `
@media (prefers-reduced-motion: no-preference) {
  .tile { animation: flipTile 12s cubic-bezier(0.22, 1, 0.36, 1) infinite backwards; }
}
@keyframes flipTile {
  0%, 1% { opacity: 0; transform: scaleX(0.06) scaleY(0.92); }
  7%, 82% { opacity: 1; transform: scaleX(1) scaleY(1); }
  88%, 100% { opacity: 0; transform: scaleX(0.06) scaleY(0.92); }
}
`;

  const body = `
  ${sectionHeader(40, 28, 'TECH STACK', c)}
  <text x="1240" y="45" font-size="13" text-anchor="end" fill="${c.secondary}">${config.stack.length} tools</text>
  <line x1="40" y1="64" x2="1240" y2="64" stroke="${c.border}" stroke-width="1.5" />
  ${tiles.join('\n')}`;

  return wrapSvg({
    width,
    height,
    title: `${config.name} Tech Stack: ${config.stack.map((s) => s.name).join(', ')}`,
    css,
    body,
    themeColors: c,
  });
}

// =============================================================================
// 4. STATS CARD (630 x 340, half width) — stacked block towers, log scale
// =============================================================================
async function renderStatsCard(data, c) {
  const width = 630;
  const height = 340;
  const s = data.stats;
  const metrics = [
    { label: 'Commits', value: s.commits ?? 0 },
    { label: 'PRs', value: s.prs ?? 0 },
    { label: 'Issues', value: s.issues ?? 0 },
    { label: 'Stars', value: s.stars ?? 0 },
    { label: 'Repos', value: s.repos ?? 0 },
  ];

  const maxBlocks = 8;
  const blockSize = 20;
  const blockGap = 4;
  const step = blockSize + blockGap;
  const baseY = 278; // bottom of lowest block
  const colSpan = 108;
  const startX = 68;
  const maxRef = Math.max(100, ...metrics.map((m) => m.value));

  const towers = metrics.map((m, colIdx) => {
    const cx = startX + colIdx * colSpan + 24;
    const count =
      m.value <= 0
        ? 0
        : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / Math.log10(maxRef + 1)) * (maxBlocks - 1)) + 1));

    const blocks = [];
    // Active stacked blocks dropping in bottom-up (plus 1 quiet empty base square if value is 0).
    if (count === 0) {
      const y = baseY - step + blockGap;
      blocks.push(
        `<rect x="${cx - blockSize / 2}" y="${y}" width="${blockSize}" height="${blockSize}" rx="3.5" fill="${c.squares[0]}" />`
      );
    }
    for (let b = 0; b < count; b++) {
      const y = baseY - (b + 1) * step + blockGap;
      const lvl = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.5));
      const delay = (colIdx * 0.16 + b * 0.08).toFixed(2);
      blocks.push(
        `<rect class="sq blk" x="${cx - blockSize / 2}" y="${y}" width="${blockSize}" height="${blockSize}" rx="3.5" fill="${c.squares[lvl]}" style="animation-delay:${delay}s" />`
      );
    }

    const numY = baseY - Math.max(count, 1) * step - 10;
    const numDelay = (colIdx * 0.16 + count * 0.08 + 0.06).toFixed(2);
    return `
    <g>
      ${blocks.join('\n      ')}
      <text class="num bold" x="${cx}" y="${numY}" font-size="16" text-anchor="middle" fill="${c.text}" style="animation-delay:${numDelay}s">${formatNumber(m.value)}</text>
      <text x="${cx}" y="308" font-size="13" text-anchor="middle" fill="${c.secondary}">${m.label}</text>
    </g>`;
  });

  const css = `
@media (prefers-reduced-motion: no-preference) {
  .blk { animation: dropBlock 12s cubic-bezier(0.2, 0.9, 0.3, 1.05) infinite backwards; }
  .num { animation: numPop 12s ease-out infinite backwards; }
}
@keyframes dropBlock {
  0%, 1% { opacity: 0; transform: translateY(-28px) scale(0.8); }
  6%, 82% { opacity: 1; transform: translateY(0) scale(1); }
  88%, 100% { opacity: 0; transform: translateY(10px) scale(0.8); }
}
@keyframes numPop {
  0%, 1% { opacity: 0; transform: translateY(6px); }
  7%, 82% { opacity: 1; transform: translateY(0); }
  88%, 100% { opacity: 0; transform: translateY(4px); }
}
`;

  const followersText = `${formatNumber(s.followers ?? 0)} followers`;
  const badge = data.isSample ? sampleBadge(502, 26, c) : `<text x="598" y="43" font-size="12.5" text-anchor="end" fill="${c.secondary}">${followersText}</text>`;

  const body = `
  ${sectionHeader(32, 26, 'STATS', c)}
  ${badge}
  ${data.isSample ? `<text x="488" y="41" font-size="12" text-anchor="end" fill="${c.secondary}">${followersText}</text>` : ''}
  <line x1="32" y1="62" x2="598" y2="62" stroke="${c.border}" stroke-width="1.5" />
  ${towers.join('\n')}`;

  return wrapSvg({
    width,
    height,
    title: `GitHub Stats — ${s.commits} commits, ${s.prs} PRs, ${s.issues} issues, ${s.stars} stars, ${s.repos} repos`,
    css,
    body,
    themeColors: c,
  });
}

// =============================================================================
// 5. LANGUAGES CARD (630 x 340, half width) — 10x10 grid (1% per square) + legend
// =============================================================================
async function renderLanguagesCard(data, mode, c) {
  const width = 630;
  const height = 340;
  const items = allocateLanguageSquares(data.languages, 5);

  // 5 distinct shades harmonized with the crimson palette for up to 5 legend entries
  const langColors =
    mode === 'dark'
      ? [c.squares[4], c.squares[3], c.squares[2], '#C95B60', c.squares[1]]
      : [c.squares[4], c.squares[3], c.squares[2], '#D86B63', c.squares[1]];

  // Expand items into 100 cells
  const cells = [];
  items.forEach((item, idx) => {
    const color = langColors[idx % langColors.length];
    for (let k = 0; k < item.count; k++) {
      cells.push({ color, group: idx });
    }
  });
  while (cells.length < 100) {
    cells.push({ color: c.squares[0], group: -1 });
  }

  const gx0 = 36;
  const gy0 = 84;
  const pitch = 23;
  const sq = 19;
  const gridRects = [];
  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const col = i % 10;
    const x = gx0 + col * pitch;
    const y = gy0 + r * pitch;
    const delay = (i * 0.018).toFixed(3);
    gridRects.push(
      `<rect class="sq l-sq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3.5" fill="${cells[i].color}" style="animation-delay:${delay}s" />`
    );
  }

  const legendX = 304;
  const legendStartY = 104;
  let cumulative = 0;
  const legendRows = items.map((item, idx) => {
    const y = legendStartY + idx * 42;
    const color = langColors[idx % langColors.length];
    const delay = (cumulative * 0.018 + 0.1).toFixed(2);
    cumulative += item.count;
    return `
    <g class="leg-row" style="animation-delay:${delay}s">
      <rect x="${legendX}" y="${y - 13}" width="16" height="16" rx="3" fill="${color}" />
      <text x="${legendX + 28}" y="${y}" font-size="15" class="bold" fill="${c.text}">${escapeXml(item.name)}</text>
      <text x="594" y="${y}" font-size="15" text-anchor="end" fill="${c.secondary}">${item.count}%</text>
      <line x1="${legendX}" y1="${y + 14}" x2="594" y2="${y + 14}" stroke="${c.border}" stroke-width="1" />
    </g>`;
  });

  const css = `
@media (prefers-reduced-motion: no-preference) {
  .l-sq { animation: langFill 12s ease-out infinite backwards; }
  .leg-row { animation: legIn 12s ease-out infinite backwards; }
}
@keyframes langFill {
  0%, 1% { opacity: 0; transform: scale(0.3); }
  5%, 80% { opacity: 1; transform: scale(1); }
  86%, 100% { opacity: 0; transform: scale(0.3); }
}
@keyframes legIn {
  0%, 1% { opacity: 0; transform: translateX(8px); }
  6%, 80% { opacity: 1; transform: translateX(0); }
  86%, 100% { opacity: 0; transform: translateX(6px); }
}
`;

  const badge = data.isSample ? sampleBadge(502, 26, c) : `<text x="598" y="43" font-size="12.5" text-anchor="end" fill="${c.secondary}">1 square = 1%</text>`;
  const body = `
  ${sectionHeader(32, 26, 'LANGUAGES', c)}
  ${badge}
  <line x1="32" y1="62" x2="598" y2="62" stroke="${c.border}" stroke-width="1.5" />
  <g aria-label="10 by 10 language grid">
    ${gridRects.join('\n    ')}
  </g>
  <g aria-label="Language legend">
    ${legendRows.join('\n')}
  </g>`;

  return wrapSvg({
    width,
    height,
    title: `Languages: ${items.map((i) => `${i.name} ${i.count}%`).join(', ')}`,
    css,
    body,
    themeColors: c,
  });
}

// =============================================================================
// 6. STREAK CARD (1280 x 292) — full year graph + longest streak ripple + metrics
// =============================================================================
async function renderStreakCard(data, mode, c) {
  const width = 1280;
  const height = 292;
  const streak = computeStreaks(data.calendar);
  const weeks = (data.calendar?.weeks || []).slice(-53);
  const maxDayCount = Math.max(1, ...streak.days.map((d) => d.contributionCount));

  const longestIndexByDate = new Map();
  streak.longest.dates.forEach((date, i) => longestIndexByDate.set(date, i));

  const gx0 = 78;
  const gy0 = 104;
  const pitch = 15;
  const sq = 12;

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabels = [];
  let lastMonth = -1;
  const dayRects = [];
  const highlightRects = [];

  const levelColor = (count) => {
    if (count <= 0) return c.squares[0];
    const ratio = count / maxDayCount;
    if (ratio <= 0.25) return c.squares[1];
    if (ratio <= 0.5) return c.squares[2];
    if (ratio <= 0.75) return c.squares[3];
    return c.squares[4];
  };

  const streakBorder = mode === 'dark' ? '#FFF0F0' : '#1E0B0C';
  const streakCore = mode === 'dark' ? '#FF7D80' : '#E1141A';

  weeks.forEach((week, wIdx) => {
    const x = gx0 + wIdx * pitch;
    const firstDay = week.contributionDays?.[0];
    if (firstDay?.date) {
      const m = Number(firstDay.date.slice(5, 7)) - 1;
      if (m !== lastMonth && (wIdx === 0 || wIdx > 1)) {
        monthLabels.push(`<text x="${x}" y="${gy0 - 12}" font-size="11.5" fill="${c.secondary}">${monthNames[m]}</text>`);
        lastMonth = m;
      }
    }

    for (const day of week.contributionDays || []) {
      const wd = day.weekday ?? new Date(day.date + 'T00:00:00Z').getUTCDay();
      const y = gy0 + wd * pitch;
      const delay = (wIdx * 0.028 + wd * 0.008).toFixed(3);
      dayRects.push(
        `<rect class="sq g-sq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${levelColor(day.contributionCount)}" style="animation-delay:${delay}s" />`
      );

      if (longestIndexByDate.has(day.date)) {
        const sIdx = longestIndexByDate.get(day.date);
        const sDelay = (1.65 + sIdx * 0.065).toFixed(3);
        highlightRects.push(
          `<rect class="sq st-hi" x="${x - 0.8}" y="${y - 0.8}" width="${sq + 1.6}" height="${sq + 1.6}" rx="3" fill="${streakCore}" stroke="${streakBorder}" stroke-width="1.6" style="animation-delay:${sDelay}s" />`
        );
      }
    }
  });

  const statX = 918;
  const totalRange =
    streak.rangeStart && streak.rangeEnd
      ? `${formatShortDate(streak.rangeStart, true)} – ${formatShortDate(streak.rangeEnd, true)}`
      : 'Past year';
  const curRange =
    streak.current.count > 0
      ? `${formatShortDate(streak.current.start)} – ${formatShortDate(streak.current.end)}`
      : 'No active streak';
  const longRange =
    streak.longest.count > 0
      ? `${formatShortDate(streak.longest.start)} – ${formatShortDate(streak.longest.end)}`
      : '—';

  const css = `
@media (prefers-reduced-motion: no-preference) {
  .g-sq { animation: graphPop 13s ease-out infinite backwards; }
  .st-hi { animation: streakDay 13s ease-out infinite backwards; }
  .st-stat { animation: statFade 13s ease-out infinite backwards; }
}
@keyframes graphPop {
  0%, 1% { opacity: 0; transform: scale(0.35); }
  5%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.35); }
}
@keyframes streakDay {
  0%, 1% { opacity: 0; transform: scale(0.4); }
  5% { opacity: 1; transform: scale(1.25); }
  9%, 75% { opacity: 1; transform: scale(1); }
  82%, 100% { opacity: 0; transform: scale(0.4); }
}
@keyframes statFade {
  0%, 4% { opacity: 0; transform: translateX(8px); }
  12%, 82% { opacity: 1; transform: translateX(0); }
  88%, 100% { opacity: 0; transform: translateX(6px); }
}
`;

  const badge = data.isSample ? sampleBadge(1144, 26, c) : `<text x="1240" y="43" font-size="12.5" text-anchor="end" fill="${c.secondary}">53 weeks</text>`;

  const body = `
  ${sectionHeader(40, 26, 'CONTRIBUTIONS & STREAK', c)}
  ${badge}
  <line x1="40" y1="62" x2="1240" y2="62" stroke="${c.border}" stroke-width="1.5" />

  <g aria-label="Weekday labels">
    <text x="40" y="${gy0 + 1 * pitch + 10}" font-size="11" fill="${c.secondary}">Mon</text>
    <text x="40" y="${gy0 + 3 * pitch + 10}" font-size="11" fill="${c.secondary}">Wed</text>
    <text x="40" y="${gy0 + 5 * pitch + 10}" font-size="11" fill="${c.secondary}">Fri</text>
  </g>
  <g aria-label="Month labels">
    ${monthLabels.join('\n    ')}
  </g>
  <g aria-label="Year contribution graph">
    ${dayRects.join('\n    ')}
  </g>
  <g aria-label="Longest streak highlight">
    ${highlightRects.join('\n    ')}
  </g>

  <g transform="translate(78, 232)">
    <rect x="0" y="2" width="12" height="12" rx="2.5" fill="${streakCore}" stroke="${streakBorder}" stroke-width="1.4" />
    <text x="20" y="12" font-size="12" fill="${c.secondary}">Longest streak highlighted</text>
    <g transform="translate(652, 0)">
      <text x="0" y="12" font-size="11.5" fill="${c.secondary}">Less</text>
      <rect x="34" y="2" width="11" height="11" rx="2" fill="${c.squares[0]}" />
      <rect x="49" y="2" width="11" height="11" rx="2" fill="${c.squares[1]}" />
      <rect x="64" y="2" width="11" height="11" rx="2" fill="${c.squares[2]}" />
      <rect x="79" y="2" width="11" height="11" rx="2" fill="${c.squares[3]}" />
      <rect x="94" y="2" width="11" height="11" rx="2" fill="${c.squares[4]}" />
      <text x="112" y="12" font-size="11.5" fill="${c.secondary}">More</text>
    </g>
  </g>

  <line x1="894" y1="80" x2="894" y2="264" stroke="${c.border}" stroke-width="1.5" />

  <g class="st-stat" style="animation-delay:0.25s">
    <rect x="${statX}" y="88" width="10" height="10" rx="2" fill="${c.squares[3]}" />
    <text x="${statX + 18}" y="97" font-size="12" fill="${c.secondary}">TOTAL CONTRIBUTIONS</text>
    <text x="${statX}" y="124" font-size="24" class="bold" fill="${c.text}">${formatNumber(streak.total)}</text>
    <text x="${statX + 128}" y="122" font-size="12" fill="${c.secondary}">${escapeXml(totalRange)}</text>
  </g>
  <line x1="${statX}" y1="140" x2="1240" y2="140" stroke="${c.border}" stroke-width="1" />

  <g class="st-stat" style="animation-delay:0.5s">
    <rect x="${statX}" y="154" width="10" height="10" rx="2" fill="${c.squares[2]}" />
    <text x="${statX + 18}" y="163" font-size="12" fill="${c.secondary}">CURRENT STREAK</text>
    <text x="${statX}" y="190" font-size="24" class="bold" fill="${c.text}">${streak.current.count} ${streak.current.count === 1 ? 'day' : 'days'}</text>
    <text x="${statX + 128}" y="188" font-size="12" fill="${c.secondary}">${escapeXml(curRange)}</text>
  </g>
  <line x1="${statX}" y1="206" x2="1240" y2="206" stroke="${c.border}" stroke-width="1" />

  <g class="st-stat" style="animation-delay:0.75s">
    <rect x="${statX}" y="220" width="10" height="10" rx="2" fill="${c.squares[4]}" />
    <text x="${statX + 18}" y="229" font-size="12" fill="${c.secondary}">LONGEST STREAK</text>
    <text x="${statX}" y="256" font-size="24" class="bold" fill="${c.squares[4]}">${streak.longest.count} ${streak.longest.count === 1 ? 'day' : 'days'}</text>
    <text x="${statX + 128}" y="254" font-size="12" fill="${c.secondary}">${escapeXml(longRange)}</text>
  </g>`;

  return wrapSvg({
    width,
    height,
    title: `Contributions: ${streak.total}, Current streak: ${streak.current.count} days, Longest streak: ${streak.longest.count} days`,
    css,
    body,
    themeColors: c,
  });
}

// =============================================================================
// 7. PROJECTS HEADING (1280 x 68) + FOUR HALF-WIDTH PROJECT CARDS (630 x 196)
// =============================================================================
async function renderProjectsHeading(config, c) {
  const width = 1280;
  const height = 68;
  const barSquares = [];
  for (let i = 0; i < 16; i++) {
    const x = 960 + i * 16;
    const fill = c.squares[(i % 4) + 1];
    const delay = (i * 0.06).toFixed(2);
    barSquares.push(
      `<rect class="sq h-sq" x="${x}" y="28" width="11" height="11" rx="2" fill="${fill}" style="animation-delay:${delay}s" />`
    );
  }

  const css = `
@media (prefers-reduced-motion: no-preference) {
  .h-sq { animation: hPop 11s ease-out infinite backwards; }
}
@keyframes hPop {
  0%, 1% { opacity: 0; transform: scale(0.3); }
  6%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.3); }
}
`;

  const body = `
  ${sectionHeader(40, 22, 'FEATURED PROJECTS', c)}
  <text x="940" y="39" font-size="13" text-anchor="end" fill="${c.secondary}">${String(config.projects.length).padStart(2, '0')} REPOS</text>
  ${barSquares.join('\n  ')}`;

  return wrapSvg({
    width,
    height,
    title: 'Featured Projects',
    css,
    body,
    themeColors: c,
  });
}

async function renderProjectCard(project, idx, data, c) {
  const width = 630;
  const height = 196;
  const fetchedLang = data.repoLanguages?.[project.repo];
  const langName = fetchedLang?.name || project.language || 'Code';
  const langColor = fetchedLang?.color || c.squares[3];

  // Decorative 6-square strip in top-right
  const deco = [];
  for (let i = 0; i < 6; i++) {
    const x = 508 + i * 15;
    const delay = (idx * 0.12 + i * 0.06).toFixed(2);
    deco.push(
      `<rect class="sq p-dot" x="${x}" y="28" width="10" height="10" rx="2" fill="${c.squares[(i % 4) + 1]}" style="animation-delay:${delay}s" />`
    );
  }

  // Build tag pills neatly aligned from left after language indicator or right-aligned
  const tags = project.tags || [];
  let tagCursor = 598;
  const tagEls = [];
  for (let i = tags.length - 1; i >= 0; i--) {
    const label = `#${tags[i]}`;
    const pillW = Math.max(66, label.length * 7.6 + 18);
    const px = tagCursor - pillW;
    const delay = (0.35 + i * 0.1).toFixed(2);
    tagEls.push(`
    <g class="p-in" style="animation-delay:${delay}s">
      <rect x="${px}" y="142" width="${pillW}" height="24" rx="4" fill="${c.squares[0]}" stroke="${c.border}" stroke-width="1" />
      <text x="${px + pillW / 2}" y="158" font-size="11.5" text-anchor="middle" fill="${c.secondary}">${escapeXml(label)}</text>
    </g>`);
    tagCursor = px - 8;
  }

  const css = `
@media (prefers-reduced-motion: no-preference) {
  .p-dot { animation: dotPop 11s ease-out infinite backwards; }
  .p-in { animation: cardIn 11s ease-out infinite backwards; }
}
@keyframes dotPop {
  0%, 1% { opacity: 0; transform: scale(0.25); }
  7%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.25); }
}
@keyframes cardIn {
  0%, 2% { opacity: 0; transform: translateY(6px); }
  10%, 82% { opacity: 1; transform: translateY(0); }
  89%, 100% { opacity: 0; transform: translateY(4px); }
}
`;

  const body = `
  ${deco.join('\n  ')}
  <g class="p-in" style="animation-delay:0.1s">
    <rect x="30" y="26" width="32" height="32" rx="6" fill="${c.squares[0]}" stroke="${c.border}" stroke-width="1.2" />
    ${renderIcon('repo', 36, 32, 20, c.squares[3])}
    <text x="74" y="48" font-size="20" class="bold" fill="${c.text}">${escapeXml(project.name)}</text>
  </g>
  <line x1="30" y1="74" x2="598" y2="74" stroke="${c.border}" stroke-width="1" />
  <text class="p-in" x="30" y="108" font-size="15" fill="${c.secondary}" style="animation-delay:0.22s">${escapeXml(project.description)}</text>
  <g class="p-in" style="animation-delay:0.3s">
    <rect x="30" y="148" width="12" height="12" rx="2.5" fill="${langColor}" />
    <text x="50" y="159" font-size="13.5" class="bold" fill="${c.text}">${escapeXml(langName)}</text>
  </g>
  ${tagEls.join('\n')}`;

  return wrapSvg({
    width,
    height,
    title: `${project.name} — ${project.description}`,
    css,
    body,
    themeColors: c,
  });
}

// =============================================================================
// 8. LINKS CARDS (305 x 96 each, 4 buttons)
// =============================================================================
async function renderLinkCard(link, idx, c) {
  const width = 305;
  const height = 96;
  const delay = (idx * 0.15).toFixed(2);

  // Clip handle cleanly if very long
  const handle = link.handle.length > 20 ? link.handle.slice(0, 19) + '…' : link.handle;

  const css = `
@media (prefers-reduced-motion: no-preference) {
  .lk-icon { animation: lkPop 11s ease-out infinite backwards; }
  .lk-txt { animation: lkSlide 11s ease-out infinite backwards; }
  .lk-sq { animation: lkPop 11s ease-out infinite backwards; }
}
@keyframes lkPop {
  0%, 1% { opacity: 0; transform: scale(0.3); }
  8%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.3); }
}
@keyframes lkSlide {
  0%, 2% { opacity: 0; transform: translateX(-8px); }
  10%, 82% { opacity: 1; transform: translateX(0); }
  88%, 100% { opacity: 0; transform: translateX(-6px); }
}
`;

  const body = `
  <g class="sq lk-icon" style="animation-delay:${delay}s">
    <rect x="20" y="22" width="52" height="52" rx="9" fill="${c.squares[0]}" stroke="${c.border}" stroke-width="1.5" />
    ${renderIcon(link.icon, 33, 35, 26, c.squares[3])}
  </g>
  <g class="lk-txt" style="animation-delay:${(idx * 0.15 + 0.12).toFixed(2)}s">
    <text x="88" y="45" font-size="16" class="bold" fill="${c.text}">${escapeXml(link.label)}</text>
    <text x="88" y="67" font-size="12" fill="${c.secondary}">${escapeXml(handle)}</text>
  </g>
  <rect class="sq lk-sq" x="271" y="16" width="8" height="8" rx="1.5" fill="${c.squares[3]}" style="animation-delay:${(idx * 0.15 + 0.2).toFixed(2)}s" />
  <rect class="sq lk-sq" x="282" y="16" width="8" height="8" rx="1.5" fill="${c.squares[2]}" style="animation-delay:${(idx * 0.15 + 0.26).toFixed(2)}s" />
  <rect class="sq lk-sq" x="282" y="27" width="8" height="8" rx="1.5" fill="${c.squares[1]}" style="animation-delay:${(idx * 0.15 + 0.32).toFixed(2)}s" />`;

  return wrapSvg({
    width,
    height,
    title: `${link.label} (${link.handle})`,
    css,
    body,
    themeColors: c,
  });
}

// =============================================================================
// 9. FOOTER CARD (1280 x 110) — git push origin main -> bar -> Everything up-to-date
// =============================================================================
async function renderFooterCard(c) {
  const width = 1280;
  const height = 110;
  const barCount = 24;
  const bx0 = 398;
  const bPitch = 21;
  const bSq = 16;

  const barRects = [];
  for (let i = 0; i < barCount; i++) {
    const x = bx0 + i * bPitch;
    const lvl = Math.min(4, 1 + Math.floor((i / (barCount - 1)) * 3.2));
    const delay = (0.35 + i * 0.065).toFixed(3);
    barRects.push(
      `<rect x="${x}" y="47" width="${bSq}" height="${bSq}" rx="3" fill="${c.squares[0]}" />`,
      `<rect class="sq f-sq" x="${x}" y="47" width="${bSq}" height="${bSq}" rx="3" fill="${c.squares[lvl]}" style="animation-delay:${delay}s" />`
    );
  }

  const doneDelay = (0.35 + barCount * 0.065 + 0.08).toFixed(2);
  const css = `
@media (prefers-reduced-motion: no-preference) {
  .f-cmd { animation: fCmd 11s ease-out infinite backwards; }
  .f-sq { animation: fBar 11s ease-out infinite backwards; }
  .f-done { animation: fDone 11s ease-out infinite backwards; }
}
@keyframes fCmd {
  0%, 1% { opacity: 0; transform: translateX(-8px); }
  5%, 84% { opacity: 1; transform: translateX(0); }
  90%, 100% { opacity: 0; transform: translateX(-6px); }
}
@keyframes fBar {
  0%, 1% { opacity: 0; transform: scale(0.25); }
  6%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.25); }
}
@keyframes fDone {
  0%, 1% { opacity: 0; transform: translateX(8px); }
  7%, 82% { opacity: 1; transform: translateX(0); }
  88%, 100% { opacity: 0; transform: translateX(6px); }
}
`;

  const body = `
  <g class="f-cmd">
    <rect x="40" y="48" width="12" height="12" rx="2.5" fill="${c.squares[3]}" />
    <text x="64" y="60" font-size="16" class="bold" fill="${c.text}"><tspan fill="${c.squares[3]}">$</tspan> git push origin main</text>
  </g>
  <g aria-label="Push progress squares">
    ${barRects.join('\n    ')}
  </g>
  <g class="f-done" style="animation-delay:${doneDelay}s">
    <rect x="944" y="47" width="16" height="16" rx="3" fill="${c.squares[4]}" />
    <text x="972" y="60" font-size="16" class="bold" fill="${c.text}">Everything up-to-date</text>
  </g>`;

  return wrapSvg({
    width,
    height,
    title: 'git push origin main — Everything up-to-date',
    css,
    body,
    themeColors: c,
  });
}

// =============================================================================
// README.md GENERATOR
// =============================================================================
function pictureTag(name, alt, widthAttr) {
  return [
    `<picture>`,
    `<source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">`,
    `<source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg">`,
    `<img alt="${escapeXml(alt)}" src="profile/cards/${name}-light.svg" width="${widthAttr}">`,
    `</picture>`,
  ].join('');
}

function buildReadme(config) {
  const projectLinks = config.projects.map((p, i) => {
    const pic = pictureTag(`project-${i + 1}`, `${p.name}: ${p.description}`, '49%');
    return `<a href="${p.url}">${pic}</a>`;
  });

  const projectRows = [];
  for (let i = 0; i < projectLinks.length; i += 2) {
    const pair = projectLinks.slice(i, i + 2).join('&nbsp;');
    projectRows.push(`<p align="center">\n  ${pair}\n</p>`);
  }

  const linkButtons = config.links
    .map((l, i) => {
      const pic = pictureTag(`link-${i + 1}`, `${l.label} — ${l.handle}`, '23%');
      return `<a href="${l.url}">${pic}</a>`;
    })
    .join('&nbsp;');

  return [
    `<p align="center">`,
    `  ${pictureTag('header', `${config.name} — ${config.role}, ${config.location}`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('about', `About ${config.name} — git log`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('stack', `${config.name} tech stack`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('stats', `${config.name} GitHub statistics`, '49%')}&nbsp;${pictureTag('languages', `${config.name} top languages`, '49%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('streak', `${config.name} contribution calendar and streak`, '100%')}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('projects-heading', 'Featured projects heading', '100%')}`,
    `</p>`,
    ``,
    ...projectRows.flatMap((row) => [row, '']),
    `<p align="center">`,
    `  ${linkButtons}`,
    `</p>`,
    ``,
    `<p align="center">`,
    `  ${pictureTag('footer', 'git push origin main — Everything up-to-date', '100%')}`,
    `</p>`,
    ``,
  ].join('\n');
}

// =============================================================================
// MAIN
// =============================================================================
async function main() {
  const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  const data = loadGitHubData(config);
  const portraitGrid = await buildPortraitGrid(config);

  mkdirSync(CARDS_DIR, { recursive: true });

  const written = [];
  for (const mode of ['light', 'dark']) {
    const c = config.colors[mode];
    const cards = [
      ['header', await renderHeaderCard(config, portraitGrid, mode, c)],
      ['about', await renderAboutCard(config, c)],
      ['stack', await renderStackCard(config, c)],
      ['stats', await renderStatsCard(data, c)],
      ['languages', await renderLanguagesCard(data, mode, c)],
      ['streak', await renderStreakCard(data, mode, c)],
      ['projects-heading', await renderProjectsHeading(config, c)],
      ['footer', await renderFooterCard(c)],
    ];

    for (let i = 0; i < config.projects.length; i++) {
      cards.push([`project-${i + 1}`, await renderProjectCard(config.projects[i], i, data, c)]);
    }
    for (let i = 0; i < config.links.length; i++) {
      cards.push([`link-${i + 1}`, await renderLinkCard(config.links[i], i, c)]);
    }

    for (const [name, svg] of cards) {
      const filePath = resolve(CARDS_DIR, `${name}-${mode}.svg`);
      writeFileSync(filePath, svg + '\n', 'utf8');
      written.push(`${name}-${mode}.svg`);
    }
  }

  writeFileSync(README_PATH, buildReadme(config), 'utf8');
  console.log(
    `Rendered ${written.length} SVG cards (${data.isSample ? 'sample data' : 'live GitHub data'}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
