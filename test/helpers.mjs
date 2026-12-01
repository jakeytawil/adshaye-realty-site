import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// A tiny real JPEG so browsers can decode it.
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==",
  "base64",
);

export const site = {
  name: "AD Shaye Realty",
  phone: "718.832.8800",
  fax: "718.832.6490",
  email: "sales@adshayerealty.com",
  address: "342 7th Avenue, Suite 2A",
  cityStateZip: "Brooklyn NY 11215",
  about: "About text.",
  web3formsKey: "",
};

export function listing(over = {}) {
  return {
    slug: "test-listing",
    title: "Test Listing",
    address: "1 Test St, Brooklyn, NY",
    listingType: "sale",
    status: "active",
    price: 500000,
    beds: 2,
    baths: 1,
    sqft: 900,
    description: "First paragraph.\n\nSecond paragraph.",
    features: [],
    photos: [],
    ...over,
  };
}

// A varied set of listings that exercises every page and badge.
export function sampleListings() {
  return [
    listing({ slug: "rent-active", title: "Rent Active", listingType: "rent", price: 3200, photos: ["01.jpg", "02.jpg", "03.jpg"], featured: true }),
    listing({ slug: "sale-open-house", title: "Sale Open House", openHouse: "Sun 12–2pm", photos: ["01.jpg"], featured: true }),
    listing({ slug: "sale-sold", title: "Sale Sold", status: "sold", featured: true }),
    listing({ slug: "rent-rented", title: "Rent Rented", listingType: "rent", status: "rented", price: 2500 }),
    listing({ slug: "no-price", title: "No Price", price: null, beds: "Alcove Studio" }),
    listing({
      slug: "full-details",
      title: "Full <b>Details</b> & \"Quotes\"",
      garage: 1,
      propertyType: "House",
      details: [{ label: "RE Taxes", value: "$10,941" }],
      features: ["Garden", "Washer/Dryer"],
      virtualTour: "https://example.com/tour",
      photos: ["01.jpg", "02.jpg"],
      attachments: [{ label: "Floor plan", file: "floor plan.pdf" }],
    }),
    listing({ slug: "sale-7", title: "Sale Seven", featured: true }),
    listing({ slug: "rent-8", title: "Rent Eight", listingType: "rent", price: 2000 }),
    listing({ slug: "sale-9", title: "Sale Nine" }),
  ];
}

// Copies the site code into a temp folder with the given data, builds it, and returns the result.
export function buildSite(listings, { basePath = "", siteData = site, createFiles = true, dirName = "site" } = {}) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "adshaye-")), dirName);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(repo, "build.mjs"), path.join(dir, "build.mjs"));
  fs.cpSync(path.join(repo, "assets"), path.join(dir, "assets"), { recursive: true });
  fs.mkdirSync(path.join(dir, "data"));
  fs.writeFileSync(path.join(dir, "data/site.json"), JSON.stringify(siteData));
  fs.writeFileSync(path.join(dir, "data/listings.json"), typeof listings === "string" ? listings : JSON.stringify(listings));
  if (createFiles && Array.isArray(listings)) {
    for (const l of listings) {
      const folder = path.join(dir, "images/listings", String(l.slug));
      for (const p of l.photos || []) {
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(path.join(folder, p), JPEG);
      }
      for (const a of l.attachments || []) {
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(path.join(folder, a.file), "%PDF-1.4\n");
      }
    }
  }
  const res = spawnSync(process.execPath, ["build.mjs"], { cwd: dir, encoding: "utf8", env: { ...process.env, BASE_PATH: basePath } });
  return { dir, dist: path.join(dir, "dist"), status: res.status, stdout: res.stdout, stderr: res.stderr };
}

export function htmlFiles(dist) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".html")) out.push(p);
    }
  };
  walk(dist);
  return out;
}

export const read = (p) => fs.readFileSync(p, "utf8");
export const page = (dist, rel) => read(path.join(dist, rel, "index.html"));

// Every local URL referenced by href="", src="" or url('') in an HTML string.
export function localRefs(html) {
  const refs = [];
  for (const m of html.matchAll(/(?:href|src|action)="([^"]*)"|url\('([^']*)'\)/g)) {
    const u = m[1] ?? m[2];
    if (/^(https?:|mailto:|tel:|data:|#|\/\/)/.test(u)) continue;
    refs.push(u);
  }
  return refs;
}

// Resolves a site URL (with base path) to a file in dist, or null if it doesn't exist.
export function resolveUrl(dist, url, basePath = "") {
  let p = url.split(/[?#]/)[0];
  if (basePath) {
    if (!p.startsWith(basePath + "/")) return null;
    p = p.slice(basePath.length);
  }
  p = decodeURIComponent(p);
  let file = path.join(dist, p);
  if (p.endsWith("/")) file = path.join(file, "index.html");
  return fs.existsSync(file) && fs.statSync(file).isFile() ? file : null;
}

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".jpg": "image/jpeg", ".png": "image/png", ".pdf": "application/pdf", ".ico": "image/x-icon" };

// Serves dist like a static host would, optionally under a base path (like GitHub Pages).
export function serve(dist, basePath = "") {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (basePath) {
      if (!p.startsWith(basePath + "/")) return res.writeHead(404).end();
      p = p.slice(basePath.length);
    }
    let file = path.join(dist, p);
    if (!file.startsWith(dist)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) {
      res.writeHead(404, { "Content-Type": "text/html" });
      return res.end(fs.readFileSync(path.join(dist, "404.html")));
    }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}${basePath}` })));
}
