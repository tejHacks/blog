import type { NextConfig } from 'next';

// Static export: `npm run build` writes plain HTML to out/.
// On GitHub Pages the site lives at /<repo>/, so the workflow sets BASE_PATH=/blog.
const basePath = process.env.BASE_PATH || '';
const config: NextConfig = { output: 'export', trailingSlash: true, basePath, images: { unoptimized: true } };
export default config;
