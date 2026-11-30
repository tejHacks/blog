import Link from 'next/link';
export default function NotFound() {
  return <section className="intro"><h1>Not found</h1><p><Link href="/">Back to all articles</Link></p></section>;
}
