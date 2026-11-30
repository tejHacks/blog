import { allPosts, allTags } from '@/lib/posts';
import { site } from '@/lib/site';
import { PostList, TagChips } from './components';

export default function Home() {
  const posts = allPosts();
  return (
    <>
      <section className="intro">
        <h1>{site.name}</h1>
        <p>{site.tagline}</p>
      </section>
      <TagChips tags={allTags()} />
      <PostList posts={posts} />
    </>
  );
}
