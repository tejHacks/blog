import type { NextConfig } from 'next';

// Static export: `npm run build` writes plain HTML to out/, which any free
// static host (GitHub Pages, Netlify, Cloudflare Pages) can serve.
const config: NextConfig = { output: 'export', trailingSlash: true };
export default config;
