import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';

const DIR = path.join(process.cwd(), 'content/posts');

export type PostMeta = {
  slug: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  tags: string[];
  minutes: number;
};
export type Post = PostMeta & { html: string };

/** "07-javascript-event-loop.md" → "javascript-event-loop" */
const slugOf = (file: string) => file.replace(/\.md$/, '').replace(/^\d+-/, '');

/**
 * The markdown files repeat the title (# heading), the subtitle (*italic line*)
 * and a --- rule at the top so they read well on their own. The page renders
 * those from front matter, so drop them from the body.
 */
function stripHeader(body: string) {
  return body
    .replace(/^\s*# .*\n+/, '')
    .replace(/^\*[^\n]+\*\n+/, '')
    .replace(/^---\n+/, '');
}

function toDate(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v ?? '').slice(0, 10);
}

function read(file: string): Post {
  const raw = fs.readFileSync(path.join(DIR, file), 'utf8');
  const { data, content } = matter(raw);
  const body = stripHeader(content);
  const words = body.split(/\s+/).filter(Boolean).length;
  return {
    slug: slugOf(file),
    title: String(data.title ?? slugOf(file)),
    description: String(data.description ?? ''),
    date: toDate(data.date),
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    minutes: Math.max(1, Math.round(words / 220)),
    html: marked.parse(body, { async: false }),
  };
}

let cache: Post[] | undefined;

export function allPosts(): Post[] {
  if (cache && process.env.NODE_ENV === 'production') return cache;
  const files = fs.readdirSync(DIR).filter(f => f.endsWith('.md'));
  // Posts dated in the future are scheduled: hidden from builds until their day
  // (the daily GitHub Pages rebuild publishes them). `npm run dev` shows everything.
  const today = new Date().toISOString().slice(0, 10);
  const showAll = process.env.NODE_ENV !== 'production' || process.env.SHOW_SCHEDULED === '1';
  cache = files
    .map(read)
    .filter(p => showAll || p.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  return cache;
}

export const getPost = (slug: string) => allPosts().find(p => p.slug === slug);

export function allTags(): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of allPosts()) for (const t of p.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export const formatDate = (d: string) =>
  new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
