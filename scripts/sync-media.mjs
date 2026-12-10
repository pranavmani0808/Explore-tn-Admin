// Builds src/lib/media-manifest.json: every image URL the public site's source uses, with its
// Wikimedia credit when there is one. Run from this repo with the main site checked out next to it:
//   node scripts/sync-media.mjs [path-to-explore-tn-trails-main]
// shortcut: reads the main site's source, so re-run it after the main site adds images.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || '../explore-tn-trails-main');
const src = path.join(root, 'src');
const IMG = /https:\/\/(?:images\.unsplash\.com\/[^"'`\s)]+|(?:upload|thumb)\.wikimedia\.org\/[^"'`\s)]+|[^"'`\s)]+\.(?:jpe?g|png|webp|avif)(?:\?[^"'`\s)]*)?)/gi;

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx?|jsx?)$/.test(e.name)) files.push(p);
  }
})(src);

const credits = new Map();
const creditsFile = path.join(src, 'lib/data/photo-credits.ts');
if (fs.existsSync(creditsFile)) {
  const text = fs.readFileSync(creditsFile, 'utf8');
  for (const c of JSON.parse(text.slice(text.indexOf('= [') + 2, text.lastIndexOf(']') + 1))) credits.set(c.url, c);
}

const byUrl = new Map();
for (const f of files) {
  const rel = path.relative(src, f);
  if (rel === 'lib/data/photo-credits.ts') continue;
  for (const m of fs.readFileSync(f, 'utf8').matchAll(IMG)) {
    if (/[{}]|unpkg\.com|watermelon\.sh/.test(m[0])) continue; // map tile templates, library icons and demo avatars
    const url = m[0].replace(/[,;.]+$/, '');
    const entry = byUrl.get(url) || { url, usedIn: [] };
    if (!entry.usedIn.includes(rel)) entry.usedIn.push(rel);
    byUrl.set(url, entry);
  }
}
for (const c of credits.values()) if (!byUrl.has(c.url)) byUrl.set(c.url, { url: c.url, usedIn: [] });

const host = (u) => new URL(u).hostname.replace(/^(www|upload|thumb|images)\./, '');
const media = [...byUrl.values()].map((e) => {
  const c = credits.get(e.url);
  return { ...e, source: host(e.url), subject: c?.subject ?? null, author: c?.author ?? null, license: c?.license ?? null, page: c?.source ?? null };
}).sort((a, b) => (a.subject ?? a.url).localeCompare(b.subject ?? b.url));

fs.writeFileSync(new URL('../src/lib/media-manifest.json', import.meta.url), JSON.stringify(media, null, 1) + '\n');
console.log(`${media.length} images (${media.filter((m) => m.subject).length} with credits) from ${files.length} files`);
