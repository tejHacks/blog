import Link from 'next/link';
import { notFound } from 'next/navigation';
import { allPosts, formatDate, getPost } from '@/lib/posts';

export const dynamicParams = false;
export const generateStaticParams = () => allPosts().map(p => ({ slug: p.slug }));

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const post = getPost((await params).slug);
  return post ? { title: post.title, description: post.description } : {};
}

export default async function PostPage({ params }: Props) {
  const post = getPost((await params).slug);
  if (!post) notFound();

  const posts = allPosts();
  const i = posts.findIndex(p => p.slug === post.slug);
  const newer = posts[i - 1];
  const older = posts[i + 1];

  return (
    <article>
      <header className="post-header">
        <Link href="/" className="back">← All articles</Link>
        <h1>{post.title}</h1>
        <p className="lede">{post.description}</p>
        <p className="meta">
          {formatDate(post.date)} · {post.minutes} min read ·{' '}
          {post.tags.map((t, n) => (
            <span key={t}>{n ? ', ' : ''}<Link href={`/tags/${t}/`}>{t}</Link></span>
          ))}
        </p>
      </header>
      {/* Our own markdown, rendered at build time. */}
      <div className="prose" dangerouslySetInnerHTML={{ __html: post.html }} />
      <nav className="pager">
        {older ? <Link href={`/posts/${older.slug}/`}>← {older.title}</Link> : <span />}
        {newer ? <Link href={`/posts/${newer.slug}/`}>{newer.title} →</Link> : <span />}
      </nav>
    </article>
  );
}
