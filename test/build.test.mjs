import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { repo, site, listing, sampleListings, buildSite, htmlFiles, read, page, localRefs, resolveUrl } from "./helpers.mjs";

const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");
const cardTitles = (html) => [...html.matchAll(/<article class="card">[\s\S]*?<h3><a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1]);

describe("the real site data", () => {
  test("data/listings.json and data/site.json build without errors", () => {
    const res = spawnSync(process.execPath, ["build.mjs"], { cwd: repo, encoding: "utf8", env: { ...process.env, BASE_PATH: "" } });
    assert.equal(res.status, 0, res.stderr);
  });

  test("site.json has every field the pages use", () => {
    const real = JSON.parse(read(path.join(repo, "data/site.json")));
    for (const k of Object.keys(site)) assert.ok(k in real, `missing "${k}" in data/site.json`);
    assert.match(real.email, /^[^@\s]+@[^@\s]+\.[a-z]+$/);
    assert.equal(real.phone.replace(/\D/g, "").length, 10, "phone should be 10 digits");
  });

  test("every listing has a sensible price for its type", () => {
    const listings = JSON.parse(read(path.join(repo, "data/listings.json")));
    for (const l of listings) {
      if (l.price == null) continue;
      if (l.listingType === "rent") assert.ok(l.price < 50000, `${l.slug}: rent of $${l.price}/month looks like a sale price`);
      if (l.listingType === "sale") assert.ok(l.price >= 50000, `${l.slug}: sale price $${l.price} looks like a monthly rent`);
    }
  });
});

describe("data validation stops bad edits", () => {
  const fails = (listings, pattern, opts) => {
    const r = buildSite(listings, opts);
    assert.notEqual(r.status, 0, "build should have failed");
    assert.match(r.stderr, pattern);
    assert.ok(!fs.existsSync(path.join(r.dist, "index.html")), "nothing should be written when data is bad");
  };

  test("missing slug", () => fails([listing({ slug: undefined })], /slug/));
  test("slug with spaces or capitals", () => fails([listing({ slug: "Bad Slug" })], /slug must be lowercase/));
  test("duplicate slug", () => fails([listing(), listing()], /used twice/));
  test("missing title", () => fails([listing({ title: "" })], /missing title/));
  test("unknown listingType", () => fails([listing({ listingType: "lease" })], /listingType must be/));
  test("unknown status", () => fails([listing({ status: "pending" })], /status must be/));
  test("price typed as text", () => fails([listing({ price: "$3,000" })], /price must be a number/));
  test("photo file that doesn't exist", () => fails([listing({ photos: ["missing.jpg"] })], /photo not found/, { createFiles: false }));
  test("attachment file that doesn't exist", () => fails([listing({ attachments: [{ label: "x", file: "x.pdf" }] })], /attachment not found/, { createFiles: false }));
  test("listings file that isn't a list", () => fails({ slug: "x" }, /must be a list/));
  test("broken JSON", () => fails("[ { \"slug\": ", /JSON|Unexpected/));
  test("reports every problem at once, not just the first", () => {
    const r = buildSite([listing({ slug: "a", status: "nope" }), listing({ slug: "b", listingType: "nope" })]);
    assert.match(r.stderr, /status must be/);
    assert.match(r.stderr, /listingType must be/);
  });
  test("an empty list is allowed", () => assert.equal(buildSite([]).status, 0));
});

for (const basePath of ["", "/adshaye-realty-site"]) {
  describe(`built site${basePath ? " in a sub-folder (GitHub Pages address)" : " on its own domain"}`, () => {
    const r = buildSite(sampleListings(), { basePath });
    const files = r.status === 0 ? htmlFiles(r.dist) : [];

    test("build succeeds", () => assert.equal(r.status, 0, r.stderr));

    test("every page exists", () => {
      for (const rel of ["", "rent", "buy", "open-houses", "recent-sales", "contact", ...sampleListings().map((l) => `listings/${l.slug}`)]) {
        assert.ok(fs.existsSync(path.join(r.dist, rel, "index.html")), `missing page /${rel}`);
      }
      assert.ok(fs.existsSync(path.join(r.dist, "404.html")));
    });

    test("every link, image, stylesheet and script points to a file that exists", () => {
      const broken = [];
      for (const f of files) {
        for (const u of localRefs(read(f))) {
          if (!resolveUrl(r.dist, u, basePath)) broken.push(`${path.relative(r.dist, f)} → ${u}`);
        }
      }
      assert.deepEqual(broken, []);
    });

    test("every page loads the stylesheet and script", () => {
      for (const f of files) {
        const html = read(f);
        assert.ok(html.includes(`href="${basePath}/assets/style.css"`), `${f} has no stylesheet`);
        assert.ok(html.includes(`src="${basePath}/assets/site.js"`), `${f} has no script`);
      }
    });

    test("no page shows undefined, null or NaN", () => {
      for (const f of files) {
        const t = text(read(f));
        for (const bad of ["undefined", "null", "NaN", "[object Object]"]) assert.ok(!t.includes(bad), `${path.relative(r.dist, f)} shows "${bad}"`);
      }
    });

    test("every page has a unique title and exactly one <h1> at most", () => {
      const titles = new Map();
      for (const f of files) {
        const html = read(f);
        const t = html.match(/<title>([^<]*)<\/title>/)?.[1];
        assert.ok(t, `${f} has no <title>`);
        if (!f.endsWith("index.html") || !f.includes("listings")) continue;
        assert.ok(!titles.has(t), `two pages share the title "${t}"`);
        titles.set(t, f);
        assert.ok((html.match(/<h1/g) || []).length <= 1, `${f} has more than one <h1>`);
      }
    });

    test("every page is mobile-ready and in English", () => {
      for (const f of files) {
        const html = read(f);
        assert.ok(html.includes('name="viewport"'), `${f} has no viewport tag`);
        assert.ok(html.startsWith("<!doctype html>"), `${f} has no doctype`);
        assert.ok(html.includes('<html lang="en">'));
      }
    });

    test("phone and email links are correct on every page", () => {
      for (const f of files) {
        const html = read(f);
        for (const m of html.matchAll(/href="tel:([^"]*)"/g)) assert.equal(m[1], "7188328800");
        for (const m of html.matchAll(/href="mailto:([^"]*)"/g)) assert.equal(m[1], "sales@adshayerealty.com");
        assert.ok(html.includes('href="tel:7188328800"'), `${f} has no call link`);
      }
    });

    test("the current page is highlighted in the menu", () => {
      assert.match(page(r.dist, "rent"), new RegExp(`<a href="${basePath}/rent/" class="active">Rent</a>`));
      assert.match(page(r.dist, ""), new RegExp(`<a href="${basePath}/" class="active">Home</a>`));
    });
  });
}

describe("listings land on the right pages", () => {
  const r = buildSite(sampleListings());

  test("Rent shows only active rentals", () => {
    assert.deepEqual(cardTitles(page(r.dist, "rent")).sort(), ["Rent Active", "Rent Eight"]);
  });
  test("Buy shows only active sales", () => {
    const titles = cardTitles(page(r.dist, "buy"));
    assert.ok(titles.includes("Sale Open House") && titles.includes("No Price"));
    assert.ok(!titles.includes("Sale Sold") && !titles.includes("Rent Active"));
  });
  test("Recent Sales shows sold and rented listings only", () => {
    assert.deepEqual(cardTitles(page(r.dist, "recent-sales")).sort(), ["Rent Rented", "Sale Sold"]);
  });
  test("Open Houses shows only listings with an open house", () => {
    assert.deepEqual(cardTitles(page(r.dist, "open-houses")), ["Sale Open House"]);
  });
  test("homepage shows at most 3 featured and 6 recent active listings, newest first", () => {
    const html = page(r.dist, "");
    const featured = cardTitles(html.split("Our Most Recent Properties")[0]);
    const recent = cardTitles(html.split("Our Most Recent Properties")[1]);
    assert.equal(featured.length, 3);
    assert.equal(recent.length, 6);
    assert.equal(recent[0], "Rent Active");
    assert.ok(!recent.includes("Sale Sold"), "sold listings shouldn't be in Most Recent");
  });
  test("empty pages show a friendly message instead of nothing", () => {
    const e = buildSite([listing({ status: "sold" })]);
    for (const rel of ["rent", "buy", "open-houses"]) assert.match(page(e.dist, rel), /class="empty"/, `/${rel} has no empty message`);
    assert.ok(!page(e.dist, "").includes("See all rentals"), "no See all buttons when nothing is listed");
  });
  test("similar properties never include the listing itself or sold ones", () => {
    const html = page(r.dist, "listings/rent-active");
    const side = cardTitles(html.split('class="listing-side"')[1]);
    assert.ok(!side.includes("Rent Active"));
    assert.ok(!side.includes("Rent Rented"));
    assert.ok(side.includes("Rent Eight"));
  });
});

describe("listing page content", () => {
  const r = buildSite(sampleListings());
  const full = page(r.dist, "listings/full-details");

  test("prices are formatted", () => {
    assert.match(page(r.dist, "listings/rent-active"), /\$3,200 \/ month/);
    assert.match(page(r.dist, "listings/sale-open-house"), /\$500,000</);
    assert.match(page(r.dist, "listings/no-price"), /Price on request/);
  });
  test("text from listings is escaped, so a stray < or & can't break the page", () => {
    assert.ok(full.includes("Full &lt;b&gt;Details&lt;/b&gt; &amp; &quot;Quotes&quot;"));
    assert.ok(!full.includes("<b>Details</b>"));
  });
  test("description paragraphs and line breaks are kept", () => {
    assert.match(full, /<p>First paragraph\.<\/p><p>Second paragraph\.<\/p>/);
  });
  test("details, features, tour, attachment and map all render", () => {
    assert.match(full, /RE Taxes<\/dt><dd>\$10,941/);
    assert.match(full, /<li>Garden<\/li>/);
    assert.match(full, /href="https:\/\/example\.com\/tour"/);
    assert.match(full, /floor%20plan\.pdf/);
    assert.match(full, /maps\.google\.com\/maps\?q=1%20Test%20St/);
  });
  test("gallery has one thumbnail per photo and the first photo is the cover", () => {
    const html = page(r.dist, "listings/rent-active");
    assert.equal((html.match(/class="thumbs"/g) || []).length, 1);
    assert.equal((html.match(/data-index="\d"/g) || []).length, 4);
    assert.match(html, /class="gallery-main" href="\/images\/listings\/rent-active\/01\.jpg"/);
  });
  test("a listing without photos says photos are coming instead of a broken image", () => {
    assert.match(page(r.dist, "listings/sale-sold"), /Photos coming soon/);
  });
  test("badges match the listing state", () => {
    const home = page(r.dist, "");
    assert.match(home, /badge-open">Open House</);
    assert.match(home, /badge-closed">Sold</);
    assert.match(page(r.dist, "rent"), /badge-rent">For Rent</);
  });
  test("text values like 'Alcove Studio' for beds are shown as-is", () => {
    assert.match(page(r.dist, "listings/no-price"), /Alcove Studio/);
  });
  test("singular and plural units are right", () => {
    const one = buildSite([listing({ beds: 1, baths: 1, garage: 1 })]);
    const html = page(one.dist, "buy");
    assert.match(html, /<strong>1<\/strong> <span>Bed<\/span>/);
    assert.match(html, /<strong>1<\/strong> <span>Garage<\/span>/);
    assert.match(html, /<strong>1<\/strong> <span>Bath<\/span>/);
  });
  test("optional sections are left out when empty", () => {
    const bare = buildSite([listing({ description: "", features: [], address: "" })]);
    const html = page(bare.dist, "listings/test-listing");
    for (const s of ["Description", "Features", "Virtual Tour", "Attachments", "Neighborhood", "Additional Details"]) {
      assert.ok(!html.includes(`>${s}</h2>`), `empty "${s}" section shown`);
    }
  });
});

describe("contact page", () => {
  test("without a form key it shows call and email buttons, not a broken form", () => {
    const r = buildSite([]);
    const html = page(r.dist, "contact");
    assert.ok(!html.includes("<form"));
    assert.match(html, /Call 718\.832\.8800/);
  });
  test("with a form key it posts to Web3Forms with the key and required fields", () => {
    const r = buildSite([], { siteData: { ...site, web3formsKey: "abc-123" } });
    const html = page(r.dist, "contact");
    assert.match(html, /action="https:\/\/api\.web3forms\.com\/submit" method="POST"/);
    assert.match(html, /name="access_key" value="abc-123"/);
    for (const f of ["name", "email", "message"]) assert.match(html, new RegExp(`name="${f}"[^>]*required`));
  });
});

describe("build robustness", () => {
  test("works from a folder whose path has spaces", () => {
    const r = buildSite(sampleListings(), { dirName: "My Site Folder" });
    assert.equal(r.status, 0, r.stderr);
  });
  test("a rebuild removes pages for deleted listings", () => {
    const r = buildSite([listing({ slug: "old" }), listing({ slug: "keep" })]);
    fs.writeFileSync(path.join(r.dir, "data/listings.json"), JSON.stringify([listing({ slug: "keep" })]));
    spawnSync(process.execPath, ["build.mjs"], { cwd: r.dir });
    assert.ok(!fs.existsSync(path.join(r.dist, "listings/old")));
    assert.ok(fs.existsSync(path.join(r.dist, "listings/keep")));
  });
  test("a base path with a trailing slash doesn't produce double slashes", () => {
    const r = buildSite([listing()], { basePath: "/sub/" });
    assert.ok(!page(r.dist, "").includes("/sub//"));
  });
});
