# AD Shaye Realty website — how to update listings

This is a static website. The listings live in `data/listings.json` and their photos in `images/listings/<slug>/`. `node build.mjs` turns those into the site in `dist/`. Pushing to `main` publishes the site automatically.

## The only files you should change for a listing update

- `data/listings.json` — the listings
- `images/listings/<slug>/` — that listing's photos and PDFs
- `data/site.json` — only if the office phone, email, address or "about" text changes

Do not edit `build.mjs`, `assets/`, or anything else unless explicitly asked to change the design.

## Listing fields

```json
{
  "slug": "598-16th-street",          // unique, lowercase-with-dashes, becomes the URL /listings/<slug>/
  "title": "598 16th Street Brooklyn NY 11218",
  "address": "598 16th Street, Brooklyn, NY 11218",   // used for the map; be as specific as the form allows
  "listingType": "sale",              // "sale" or "rent"
  "status": "active",                 // "active", "sold" or "rented"
  "featured": false,                  // true = shown in the top "Featured Properties" row (max 3 shown)
  "price": 2899999,                   // plain number, no $ or commas; monthly rent for rentals; null = "Price on request"
  "beds": 3,                          // number, or text like "Alcove Studio"
  "baths": 2,
  "sqft": 1200,                       // optional
  "garage": 1,                        // optional
  "propertyType": "Condo",            // optional: House, Condo, Co-op, Townhouse…
  "openHouse": "Sun Dec 7, 12–2pm",   // optional; when set, it shows on the Open Houses page
  "description": "Paragraphs separated by a blank line (\n\n). Single \n = line break.",
  "details": [{ "label": "RE Taxes", "value": "$10,941" }],   // optional extra facts table
  "features": ["Dishwasher", "Washer/Dryer"],
  "virtualTour": "https://…",        // optional
  "photos": ["01.jpg", "02.jpg"],     // files in images/listings/<slug>/, first one is the cover photo
  "attachments": [{ "label": "Floor plan", "file": "floor-plan.pdf" }]   // files in the same folder
}
```

Newest listings go at the **top** of the list — the homepage shows them in file order.

## Common requests (they arrive as answers to the listing Google Form)

- **Add a listing:** add a new object at the top of `data/listings.json`. Make a slug from the address. Save photos as `images/listings/<slug>/01.jpg`, `02.jpg`… in the order given (first = cover). Resize big photos to max 2000px wide.
- **Mark as sold / rented:** set `"status": "sold"` or `"rented"`. It moves to Recent Sales automatically. Don't delete it unless asked.
- **Remove a listing:** delete its object and its `images/listings/<slug>/` folder.
- **Price change / edits:** change just those fields.
- **Open house:** set `openHouse` to the date and time as text; clear it (`""`) once it has passed.

Keep the seller's wording in descriptions; fix only obvious typos.

## Before pushing

1. Run `node build.mjs`. It checks the data (valid types, unique slugs, every photo file exists) and fails with a clear message if anything is wrong. Fix it until it passes.
2. Run `npm run test:build` (no install needed). It also catches things like a rent typed as a sale price. Fix the data until it passes — never edit or skip a test to make it pass.
3. Commit with a message like `Add listing: 123 5th Ave` and push to `main`.

The same checks run on GitHub before publishing. If they fail, the old site stays online, so nothing breaks for visitors.

If you change the design (`build.mjs`, `assets/`), run the full suite with `npm install && npm test`; it opens every page in a real browser at desktop and phone sizes.
