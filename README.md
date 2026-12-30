# Nitesh Poudel — Portfolio

Zero-build static portfolio site for [niteshpoudel.com](https://niteshpoudel.com/), hosted on Cloudflare Pages (serves the repository root as-is).

## Structure

- `index.html` — Semantic 5-section Swiss-grid landing page (Hero, Experience & Education, `tui-tui`, Writing, Stack & Contact)
- `assets/styles.css` — Monochrome design tokens, scroll-driven animations, native scrollspy, `linear()` spring easing, and responsive layout
- `assets/main.js` — Zero-dependency, Trusted-Types-safe ES module (progressive motion toggle, scrollspy/`aria-current` fallback, `tui-tui` typing & chess animation, copy button)
- `assets/fonts/` — Self-hosted Latin WOFF2 subsets of Inter (`400`–`700`) and JetBrains Mono (`400`–`600`)
- `notes/` — Static HTML engineering notes
- `_headers` — Security headers and strict Content-Security-Policy (including `require-trusted-types-for 'script'`)
