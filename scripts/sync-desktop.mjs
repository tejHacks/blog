// Copy new or changed articles from ~/Desktop/articles into content/posts.
// Usage: npm run sync   (or: node scripts/sync-desktop.mjs /some/other/folder)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const src = process.argv[2] ?? path.join(os.homedir(), 'Desktop', 'articles');
const dest = path.join(process.cwd(), 'content', 'posts');
if (!fs.existsSync(src)) { console.error(`No folder at ${src}`); process.exit(1); }

let copied = 0;
for (const f of fs.readdirSync(src).filter(f => f.endsWith('.md'))) {
  const text = fs.readFileSync(path.join(src, f), 'utf8');
  if (!text.startsWith('---')) { console.warn(`skip ${f}: no front matter (title/description/date/tags)`); continue; }
  const out = path.join(dest, f);
  if (fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text) continue;
  fs.writeFileSync(out, text);
  console.log(`copied ${f}`); copied++;
}
console.log(copied ? `${copied} article(s) updated.` : 'Everything is already up to date.');
