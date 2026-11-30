# Notes from the Stack

A small static blog: Markdown files in, plain HTML out. No database, no server, free to host.

## Write and publish

1. Write an article as Markdown with front matter:

   ```md
   ---
   title: "My article"
   description: "One-sentence summary shown on the list."
   date: 2026-11-30
   tags: [mobile, security]
   ---

   # My article
   ...
   ```

   Keep drafts in `~/Desktop/articles`, then run `npm run sync` to copy new or changed ones into `content/posts/`. (A leading number like `07-` sets your own file order and is dropped from the URL.)

2. Preview: `npm run dev` → http://localhost:3000
3. Build: `npm run build` writes the whole site to `out/`.
4. Host for free: push to GitHub and enable GitHub Pages, Netlify or Cloudflare Pages with build command `npm run build` and output folder `out`.

## Structure

- `content/posts/*.md`: the articles
- `lib/posts.ts`: reads front matter, renders Markdown, reading time, tags
- `app/`: home page, `/posts/<slug>/`, `/tags/<tag>/`
- `lib/site.ts`: site name, tagline, links
