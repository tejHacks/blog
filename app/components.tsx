import Link from 'next/link';
import { formatDate, type PostMeta } from '@/lib/posts';

export function TagChips({ tags, active }: { tags: { tag: string; count?: number }[]; active?: string }) {
  return (
    <ul className="chips">
      {tags.map(({ tag, count }) => (
        <li key={tag}>
          <Link href={`/tags/${tag}/`} className={tag === active ? 'chip active' : 'chip'}>
            {tag}{count ? <span className="count">{count}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PostList({ posts }: { posts: PostMeta[] }) {
  return (
    <ol className="posts">
      {posts.map(p => (
        <li key={p.slug}>
          <Link href={`/posts/${p.slug}/`} className="post-card">
            <h2>{p.title}</h2>
            <p>{p.description}</p>
            <span className="meta">{formatDate(p.date)} · {p.minutes} min read · {p.tags.join(', ')}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
