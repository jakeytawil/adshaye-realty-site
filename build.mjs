// Builds the static site into dist/ from data/*.json. No dependencies: `node build.mjs`.
// If the listings data is invalid the build fails, so a bad edit never reaches the live site.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(root, "dist");
const site = JSON.parse(fs.readFileSync(path.join(root, "data/site.json"), "utf8"));
const listings = JSON.parse(fs.readFileSync(path.join(root, "data/listings.json"), "utf8"));

const TYPES = ["rent", "sale"];
const STATUSES = ["active", "sold", "rented"];

function validate() {
  const errors = [];
  const seen = new Set();
  if (!Array.isArray(listings)) throw new Error("data/listings.json must be a list [ ... ]");
  listings.forEach((l, i) => {
    const where = `listing #${i + 1} (${l.slug || l.title || "no slug"})`;
    if (!l.slug || !/^[a-z0-9-]+$/.test(l.slug)) errors.push(`${where}: slug must be lowercase letters, numbers and dashes`);
    if (seen.has(l.slug)) errors.push(`${where}: slug is used twice`);
    seen.add(l.slug);
    if (!l.title) errors.push(`${where}: missing title`);
    if (!TYPES.includes(l.listingType)) errors.push(`${where}: listingType must be one of ${TYPES.join(", ")}`);
    if (!STATUSES.includes(l.status)) errors.push(`${where}: status must be one of ${STATUSES.join(", ")}`);
    if (l.price != null && typeof l.price !== "number") errors.push(`${where}: price must be a number (no $ or commas) or null`);
    for (const p of l.photos || []) {
      if (!fs.existsSync(path.join(root, "images/listings", l.slug, p))) errors.push(`${where}: photo not found: images/listings/${l.slug}/${p}`);
    }
    for (const a of l.attachments || []) {
      if (!fs.existsSync(path.join(root, "images/listings", l.slug, a.file))) errors.push(`${where}: attachment not found: images/listings/${l.slug}/${a.file}`);
    }
  });
  if (errors.length) {
    console.error("Listings data has problems:\n- " + errors.join("\n- "));
    process.exit(1);
  }
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (n) => "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
const price = (l) => (l.price == null ? "Price on request" : money(l.price) + (l.listingType === "rent" ? " / month" : ""));
const has = (f) => fs.existsSync(path.join(root, f));
const photoUrl = (l, p) => `/images/listings/${l.slug}/${encodeURIComponent(p)}`;
const cover = (l) => (l.photos?.length ? photoUrl(l, l.photos[0]) : null);
const listingUrl = (l) => `/listings/${l.slug}/`;
const tel = site.phone.replace(/\D/g, "");

function statusLabel(l) {
  if (l.status === "sold") return "Sold";
  if (l.status === "rented") return "Rented";
  if (l.openHouse) return "Open House";
  return l.listingType === "rent" ? "For Rent" : "For Sale";
}

function desc(text) {
  return String(text || "")
    .split(/\n\s*\n/)
    .map((p) => `<p>${esc(p.trim()).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function specs(l) {
  const items = [];
  if (l.sqft) items.push([Number(l.sqft).toLocaleString("en-US"), "Sq Ft"]);
  if (l.beds != null && l.beds !== "") items.push([l.beds, typeof l.beds === "number" ? (l.beds === 1 ? "Bed" : "Beds") : ""]);
  if (l.baths != null && l.baths !== "") items.push([l.baths, l.baths === 1 ? "Bath" : "Baths"]);
  if (l.garage) items.push([l.garage, l.garage === 1 ? "Garage" : "Garages"]);
  return items;
}

const specsHtml = (l) =>
  `<div class="specs">${specs(l).map(([v, u]) => `<div><strong>${esc(v)}</strong> <span>${esc(u)}</span></div>`).join("")}</div>`;

function card(l) {
  const img = cover(l);
  const excerpt = String(l.description || "").replace(/\s+/g, " ").trim();
  return `<article class="card">
  <a class="card-img" href="${listingUrl(l)}">
    ${img ? `<img src="${img}" alt="${esc(l.title)}" loading="lazy">` : `<div class="no-photo">Photos coming soon</div>`}
    <span class="badge badge-${l.status === "active" ? (l.openHouse ? "open" : l.listingType) : "closed"}">${statusLabel(l)}</span>
  </a>
  <div class="card-body">
    <h3><a href="${listingUrl(l)}">${esc(l.title)}</a></h3>
    <div class="price">${price(l)}</div>
    ${excerpt ? `<p class="excerpt">${esc(excerpt.length > 110 ? excerpt.slice(0, 110).trim() + "…" : excerpt)}</p>` : ""}
  </div>
  ${specsHtml(l)}
</article>`;
}

const grid = (items, empty) =>
  items.length ? `<div class="grid">${items.map(card).join("")}</div>` : `<p class="empty">${empty}</p>`;

const NAV = [
  ["/", "Home"],
  ["/rent/", "Rent"],
  ["/buy/", "Buy"],
  ["/open-houses/", "Open Houses"],
  ["/recent-sales/", "Recent Sales"],
  ["/contact/", "Contact"],
];

function layout({ title, active, body, hero, description }) {
  const logo = has("images/logo.png")
    ? `<img src="/images/logo.png" alt="${esc(site.name)}">`
    : `<span class="text-logo">A.D. Shaye <small>Realty</small></span>`;
  const footerLogo = has("images/logo-footer.png") ? `<img src="/images/logo-footer.png" alt="${esc(site.name)}">` : `<span class="text-logo">A.D. Shaye <small>Realty</small></span>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title ? `${title} – ${site.name}` : site.name)}</title>
<meta name="description" content="${esc(description || site.about.slice(0, 155))}">
${has("images/favicon.ico") ? `<link rel="icon" href="/images/favicon.ico">` : ""}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Varela+Round&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/style.css">
</head>
<body>
<header class="site-header">
  <div class="container header-inner">
    <a class="logo" href="/">${logo}</a>
    <button class="menu-toggle" aria-label="Menu" aria-expanded="false"><span></span><span></span><span></span></button>
    <div class="header-right">
      <a class="phone" href="tel:${tel}">☎ ${esc(site.phone)}</a>
      <nav class="main-nav">${NAV.map(([href, label]) => `<a href="${href}"${active === href ? ' class="active"' : ""}>${label}</a>`).join("")}</nav>
    </div>
  </div>
</header>
${hero || ""}
<main>${body}</main>
<footer class="site-footer">
  <div class="container footer-inner">
    <div>
      <a class="logo" href="/">${footerLogo}</a>
      <p>${esc(site.address)}<br>${esc(site.cityStateZip)}</p>
    </div>
    <div>
      <h4>Contact</h4>
      <p>Phone: <a href="tel:${tel}">${esc(site.phone)}</a><br>Fax: ${esc(site.fax)}<br><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></p>
    </div>
    <div>
      <h4>Browse</h4>
      <p>${NAV.slice(1, 5).map(([h, l]) => `<a href="${h}">${l}</a>`).join("<br>")}</p>
    </div>
  </div>
  <div class="container copyright">© ${new Date().getFullYear()} ${esc(site.name)}</div>
</footer>
<div class="mobile-cta"><a href="tel:${tel}">Call ${esc(site.phone)}</a><a href="mailto:${esc(site.email)}">Email us</a></div>
<script src="/assets/site.js"></script>
</body>
</html>`;
}

function banner(title, image) {
  const bg = image || (has("images/banner.jpg") ? "/images/banner.jpg" : null);
  return `<section class="page-head"${bg ? ` style="background-image:url('${bg}')"` : ""}>
  <div class="container"><h1>${esc(title || "")}</h1></div>
</section>`;
}

// BASE_PATH lets the site live in a sub-folder (e.g. GitHub Pages' /adshaye-realty-site); empty on a real domain.
const base = (process.env.BASE_PATH || "").replace(/\/$/, "");

function write(rel, html) {
  const file = path.join(out, rel, "index.html");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, base ? html.replace(/(href="|src="|url\(')\/(?!\/)/g, `$1${base}/`) : html);
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.cpSync(src, dest, { recursive: true });
}

function contactBox() {
  return `<div class="contact-box">
  <h3>Interested?</h3>
  <p>Call or email us and an agent will get back to you as soon as possible.</p>
  <a class="btn" href="tel:${tel}">Call ${esc(site.phone)}</a>
  <a class="btn btn-outline" href="mailto:${esc(site.email)}">Email us</a>
</div>`;
}

function listingPage(l) {
  const photos = l.photos || [];
  const gallery = photos.length
    ? `<div class="gallery">
  <a class="gallery-main" href="${photoUrl(l, photos[0])}" data-index="0"><img src="${photoUrl(l, photos[0])}" alt="${esc(l.title)}"></a>
  ${photos.length > 1 ? `<div class="thumbs">${photos.map((p, i) => `<a href="${photoUrl(l, p)}" data-index="${i}"><img src="${photoUrl(l, p)}" alt="" loading="lazy"></a>`).join("")}</div>` : ""}
</div>`
    : `<div class="no-photo big">Photos coming soon</div>`;

  const meta = [
    ...specs(l).map(([v, u]) => [u || "Bedrooms", v]),
    ["Type", [l.listingType === "rent" ? "For Rent" : "For Sale", l.propertyType].filter(Boolean).join(", ")],
    ["Status", statusLabel(l)],
  ];

  const similar = listings
    .filter((o) => o.slug !== l.slug && o.status === "active" && o.listingType === l.listingType)
    .slice(0, 3);

  const body = `<div class="container listing-layout">
  <div class="listing-main">
    ${gallery}
    <div class="listing-head">
      <h1>${esc(l.title)}</h1>
      <div class="price big">${price(l)}</div>
      ${l.address ? `<div class="address">${esc(l.address)}</div>` : ""}
      ${l.openHouse ? `<div class="open-house">Open House: ${esc(l.openHouse)}</div>` : ""}
    </div>
    <dl class="meta">${meta.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    ${l.description ? `<h2 class="section-title">Description</h2><div class="description">${desc(l.description)}</div>` : ""}
    ${l.details?.length ? `<h2 class="section-title">Additional Details</h2><dl class="details">${l.details.map((d) => `<div><dt>${esc(d.label)}</dt><dd>${esc(d.value)}</dd></div>`).join("")}</dl>` : ""}
    ${l.features?.length ? `<h2 class="section-title">Features</h2><ul class="features">${l.features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
    ${l.virtualTour ? `<h2 class="section-title">Virtual Tour</h2><p><a class="btn" href="${esc(l.virtualTour)}" target="_blank" rel="noopener">Open the virtual tour</a></p>` : ""}
    ${l.attachments?.length ? `<h2 class="section-title">Attachments</h2><ul class="attachments">${l.attachments.map((a) => `<li><a href="/images/listings/${l.slug}/${encodeURIComponent(a.file)}" target="_blank" rel="noopener">📄 ${esc(a.label || a.file)}</a></li>`).join("")}</ul>` : ""}
    ${l.address ? `<h2 class="section-title">Neighborhood</h2><iframe class="map" loading="lazy" src="https://maps.google.com/maps?q=${encodeURIComponent(l.address)}&z=15&output=embed" title="Map"></iframe>` : ""}
  </div>
  <aside class="listing-side">
    ${contactBox()}
    ${similar.length ? `<h3 class="side-title">Similar Properties</h3>${similar.map(card).join("")}` : ""}
  </aside>
</div>`;

  const breadcrumb = `<section class="page-head small"${cover(l) ? ` style="background-image:url('${cover(l)}')"` : has("images/banner.jpg") ? ` style="background-image:url('/images/banner.jpg')"` : ""}>
  <div class="container breadcrumb"><a href="/">Home</a> › <a href="${l.listingType === "rent" ? "/rent/" : "/buy/"}">${l.listingType === "rent" ? "For Rent" : "For Sale"}</a> › <span>${esc(l.title)}</span></div>
</section>`;

  write(`listings/${l.slug}`, layout({ title: l.title, hero: breadcrumb, body, description: String(l.description || "").slice(0, 155) }));
}

function build() {
  validate();
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  copyDir(path.join(root, "assets"), path.join(out, "assets"));
  copyDir(path.join(root, "images"), path.join(out, "images"));

  const active = listings.filter((l) => l.status === "active");
  const featured = listings.filter((l) => l.featured).slice(0, 3);
  const closed = listings.filter((l) => l.status !== "active");

  write("", layout({
    active: "/",
    hero: banner(""),
    body: `${featured.length ? `<section class="band band-soft"><div class="container"><h2 class="band-title">Featured Properties</h2>${grid(featured, "")}</div></section>` : ""}
<section class="band"><div class="container"><h2 class="band-title">Our Most Recent Properties</h2>${grid(active.slice(0, 6), "No properties listed right now. Call us to hear about upcoming listings.")}
${active.length ? `<div class="see-all"><a class="btn" href="/rent/">See all rentals</a><a class="btn" href="/buy/">See all for sale</a></div>` : ""}</div></section>
<section class="sell"${has("images/banner2.jpg") ? ` style="background-image:url('/images/banner2.jpg')"` : ""}><div class="container sell-inner">
  <h2>Sell Your Property</h2>
  <p>${esc(site.about)}</p>
  <p>Give us a call at <a href="tel:${tel}">${esc(site.phone)}</a>, or email us at <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>. An agent will get back to you as soon as possible.</p>
</div></section>`,
  }));

  const listPage = (rel, title, items, empty) =>
    write(rel, layout({ title, active: `/${rel}/`, hero: banner(title), body: `<section class="band"><div class="container">${grid(items, empty)}</div></section>` }));

  listPage("rent", "For Rent", active.filter((l) => l.listingType === "rent"), "No rentals available right now. Call us — new apartments come up all the time.");
  listPage("buy", "For Sale", active.filter((l) => l.listingType === "sale"), "No properties for sale right now. Call us to hear about upcoming listings.");
  listPage("open-houses", "Open Houses", active.filter((l) => l.openHouse), "No open houses scheduled right now. Call us to arrange a private showing.");
  listPage("recent-sales", "Recent Sales", closed, "Check back soon.");

  const officeAddress = `${site.address}, ${site.cityStateZip}`;
  const form = site.web3formsKey
    ? `<form class="contact-form" action="https://api.web3forms.com/submit" method="POST">
  <input type="hidden" name="access_key" value="${esc(site.web3formsKey)}">
  <input type="hidden" name="subject" value="New message from adshayerealty.com">
  <input type="checkbox" name="botcheck" class="hidden" tabindex="-1" autocomplete="off">
  <input name="name" placeholder="Name*" required>
  <input name="email" type="email" placeholder="Email*" required>
  <input name="phone" placeholder="Phone">
  <textarea name="message" placeholder="Message*" rows="6" required></textarea>
  <button class="btn" type="submit">Send Message</button>
</form>`
    : `<p>The quickest way to reach us is by phone or email.</p><p><a class="btn" href="tel:${tel}">Call ${esc(site.phone)}</a> <a class="btn btn-outline" href="mailto:${esc(site.email)}">Email us</a></p>`;

  write("contact", layout({
    title: "Contact",
    active: "/contact/",
    hero: banner("Contact"),
    body: `<iframe class="map wide" loading="lazy" src="https://maps.google.com/maps?q=${encodeURIComponent(officeAddress)}&z=15&output=embed" title="Office map"></iframe>
<section class="band"><div class="container contact-layout">
  <div>
    <h2 class="section-title">Address</h2>
    <address>${esc(site.address)}<br>${esc(site.cityStateZip)}</address>
    <h2 class="section-title">Contact Details</h2>
    <ul class="contact-list">
      <li>Phone: <a href="tel:${tel}">${esc(site.phone)}</a></li>
      <li>Fax: ${esc(site.fax)}</li>
      <li>Email: <a href="mailto:${esc(site.email)}">${esc(site.email)}</a></li>
    </ul>
  </div>
  <div>
    <h2 class="section-title">Send Us a Message</h2>
    ${form}
  </div>
</div></section>`,
  }));

  listings.forEach(listingPage);

  write("404", layout({ title: "Page not found", hero: banner("Page not found"), body: `<section class="band"><div class="container"><p>That page doesn't exist. <a href="/">Go to the homepage</a>.</p></div></section>` }));
  fs.renameSync(path.join(out, "404/index.html"), path.join(out, "404.html"));
  fs.rmdirSync(path.join(out, "404"));

  console.log(`Built ${listings.length} listings into dist/`);
}

build();
