import type { Metadata } from 'next';
import Link from 'next/link';
import { site } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  title: { default: site.name, template: `%s · ${site.name}` },
  description: site.tagline,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="wrap header">
          <Link href="/" className="brand">{site.name}</Link>
          <nav>
            <Link href="/">Articles</Link>
            <a href={site.github}>GitHub</a>
          </nav>
        </header>
        <main className="wrap">{children}</main>
        <footer className="wrap footer">
          © {new Date().getFullYear()} {site.author} · Written by hand, built with Next.js
        </footer>
      </body>
    </html>
  );
}
