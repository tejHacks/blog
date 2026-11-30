import Link from 'next/link';
import { notFound } from 'next/navigation';
import { allPosts, allTags } from '@/lib/posts';
import { PostList, TagChips } from '../../components';

export const dynamicParams = false;
export const generateStaticParams = () => allTags().map(({ tag }) => ({ tag }));

export async function generateMetadata({ params }: { params: Promise<{ tag: string }> }) {
  const { tag } = await params;
  return { title: `#${tag}` };
}

export default async function TagPage({ params }: { params: Promise<{ tag: string }> }) {
  const { tag } = await params;
  const posts = allPosts().filter(p => p.tags.includes(tag));
  if (!posts.length) notFound();
  return (
    <>
      <section className="intro">
        <Link href="/" className="back">← All articles</Link>
        <h1>#{tag}</h1>
        <p>{posts.length} article{posts.length === 1 ? '' : 's'}</p>
      </section>
      <TagChips tags={allTags()} active={tag} />
      <PostList posts={posts} />
    </>
  );
}
