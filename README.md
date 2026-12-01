# AD Shaye Realty website

Static site for adshayerealty.com. No WordPress, no database, no logins on the server — nothing to hack or keep updated.

- Listings: `data/listings.json`
- Photos: `images/listings/<slug>/`
- Office info: `data/site.json`
- Build: `node build.mjs` → `dist/` (no dependencies, any Node 18+)
- Preview locally: `node serve.mjs` → http://localhost:8080

How to update listings: see `CLAUDE.md`.

## Hosting (Cloudflare Pages, free)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick this repo.
2. Build command: `node build.mjs` · Output directory: `dist`.
3. Custom domains → add `adshayerealty.com` and `www.adshayerealty.com`, then point the domain's DNS at Cloudflare as it instructs.

Every push to `main` republishes the site in about a minute. If a build fails, the previous version stays live.

## Still needed

- `images/logo.png` (header logo, white/transparent works best on the blue bar) and `images/logo-footer.png`
- `images/banner.jpg` (homepage banner) and `images/banner2.jpg` ("Sell your property" background), `images/favicon.ico`
- Photos for each listing, and the full descriptions — the current ones were copied from the old homepage and are cut off ("…").
- Which old listings are still current — most date from 2016–2019.
- Contact form: create a free access key at web3forms.com using sales@adshayerealty.com and paste it into `web3formsKey` in `data/site.json`. Until then the Contact page shows Call / Email buttons.
