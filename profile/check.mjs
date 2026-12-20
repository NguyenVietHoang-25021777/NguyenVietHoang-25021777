import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CARDS_DIR = resolve(ROOT, 'profile/cards');
const README_PATH = resolve(ROOT, 'README.md');

const files = readdirSync(CARDS_DIR).filter((f) => f.endsWith('.svg')).sort();
assert.ok(files.length > 0, 'No SVG files found in profile/cards/');
assert.equal(files.length % 2, 0, 'Expected matching light/dark pairs');

for (const file of files) {
  const fullPath = resolve(CARDS_DIR, file);
  const svg = readFileSync(fullPath, 'utf8');

  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), `${file}: missing svg root`);
  assert.ok(svg.trimEnd().endsWith('</svg>'), `${file}: missing closing </svg>`);
  assert.ok(!/<script\b/i.test(svg), `${file}: contains <script>`);
  assert.ok(!/:hover\b/i.test(svg), `${file}: contains :hover`);
  assert.ok(svg.includes('data:font/woff2;base64,'), `${file}: missing embedded subset font`);
  assert.ok(svg.includes('prefers-reduced-motion: reduce'), `${file}: missing reduced-motion rule`);

  const extUrls = (svg.match(/https?:\/\/[^"'\s)]+/g) || []).filter((u) => u !== 'http://www.w3.org/2000/svg');
  assert.deepEqual(extUrls, [], `${file}: contains external URL(s): ${extUrls.join(', ')}`);

  // Rasterize via sharp/librsvg to verify SVG parses cleanly as an image.
  const meta = await sharp(Buffer.from(svg)).metadata();
  assert.ok(meta.width > 0 && meta.height > 0, `${file}: invalid raster dimensions`);
}

// Validate README.md references, light/dark <picture> tags, widths, and alt text.
const readme = readFileSync(README_PATH, 'utf8');
const srcs = [...readme.matchAll(/srcset="(profile\/cards\/[^"]+\.svg)"/g)].map((m) => m[1]);
assert.equal(srcs.length, files.length, 'README.md should reference every rendered SVG card');
for (const rel of srcs) {
  assert.ok(existsSync(resolve(ROOT, rel)), `README references missing file: ${rel}`);
}
const imgs = [...readme.matchAll(/<img\s+([^>]+)>/g)];
assert.equal(imgs.length, files.length / 2, 'Expected one <img> per card pair in README.md');
for (const [, attrs] of imgs) {
  const alt = attrs.match(/alt="([^"]+)"/);
  assert.ok(alt && alt[1].trim().length > 0, `Missing alt text on <img>: ${attrs}`);
}

console.log(`Checked ${files.length} SVG cards and README.md: all valid.`);
