// Per-repo settings. Everything else in website/ is the shared docs template
// (templates/docs-fumadocs in the pipeline repo); keep repo-specific values here.
export const site = {
  name: "philosophers",
  repo: "mlrcbsousa/philosophers",
  branch: "main",
  // label shown as ~/<path> in the header, lowercase like the design system
  path: "philosophers",
  description: "The dining philosophers in C with POSIX threads and mutexes: one thread per philosopher, one mutex per fork, a monitor for starvation, a log checker, and a visualiser in the browser.",
  // GitHub Pages project path; overridden by DOCS_BASE_PATH (empty for a custom domain)
  basePath: process.env.DOCS_BASE_PATH ?? "/philosophers",
  // the browser demo lives at <basePath>/demo/ (web/dist copied in by scripts/sync.mjs)
  demo: true,
  portfolio: "https://manuel.software/projects/philosophers",
  // public URL of the site (for absolute link-preview URLs); no trailing slash
  url: process.env.SITE_URL ?? "https://mlrcbsousa.github.io/philosophers",
  // 1200×630 link-preview card, rendered by web/scripts/og.mjs into docs/assets/
  ogImage: "assets/og.jpg",
  ogAlt: "Dining philosophers: a round table with forks and a timeline of who eats, sleeps and waits",
};
