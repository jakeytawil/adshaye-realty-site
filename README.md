# AD Shaye Realty website

Static site for adshayerealty.com. No WordPress, no database, no logins on the server — nothing to hack or keep updated.

- Listings: `data/listings.json`
- Photos: `images/listings/<slug>/`
- Office info: `data/site.json`
- Build: `node build.mjs` → `dist/` (no dependencies, any Node 18+)
- Preview locally: `node serve.mjs` → http://localhost:8080

How to update listings: see `CLAUDE.md`. Steven sends changes through the listing form: https://docs.google.com/forms/d/e/1FAIpQLSeVDPob2hGYJsrnV8aXQbJ83GmVSJqRIxHhKuBYv6vWZKX2Cw/viewform (answers land in the form's Responses tab; paste them to Claude in a session with this repo).

## Tests

- `npm run test:build` — fast, no install. Builds the site from sample data (and checks the real data) for broken links, bad data, listings on the wrong page, unescaped text, "undefined"/"NaN" on pages, and the GitHub Pages sub-folder.
- `npm install && npm test` — everything, plus a real browser (Playwright) at desktop, laptop, tablet, phone and small-phone sizes: missing files, JS errors, sideways scrolling, broken images, menu, photo viewer, call bar, 404 page, tap-target and text sizes.

GitHub runs the full suite on every push (`.github/workflows/tests.yml`), and the build tests run before every publish.

## Hosting (GitHub Pages)

`.github/workflows/pages.yml` checks, builds and publishes on every push to `main`. If a check fails, the previous version stays live. Repo Settings → Pages → Source must be "GitHub Actions". For the custom domain: Settings → Pages → Custom domain → `adshayerealty.com`, then point the domain's DNS at GitHub as it instructs.

## Still needed

- `images/logo.png` (header logo, white/transparent works best on the blue bar) and `images/logo-footer.png`
- `images/banner.jpg` (homepage banner) and `images/banner2.jpg` ("Sell your property" background), `images/favicon.ico`
- Photos for each listing, and the full descriptions — the current ones were copied from the old homepage and are cut off ("…").
- Which old listings are still current — most date from 2016–2019.
- Contact form: create a free access key at web3forms.com using sales@adshayerealty.com and paste it into `web3formsKey` in `data/site.json`. Until then the Contact page shows Call / Email buttons.
