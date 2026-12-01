// Opens every page in a real browser at desktop and phone sizes.
// Needs Playwright: `npm install` then `npx playwright install chromium`.
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { sampleListings, buildSite, serve } from "./helpers.mjs";

const { chromium, devices } = createRequire(import.meta.url)("playwright");

const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 } },
  laptop: { viewport: { width: 1024, height: 768 } },
  tablet: { viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true },
  phone: devices["iPhone 13"],
  "small phone": { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

const PAGES = ["/", "/rent/", "/buy/", "/open-houses/", "/recent-sales/", "/contact/", ...sampleListings().map((l) => `/listings/${l.slug}/`)];

for (const basePath of ["", "/adshaye-realty-site"]) {
  describe(`in a browser${basePath ? " (GitHub Pages sub-folder)" : ""}`, () => {
    let browser, server, base;

    before(async () => {
      const r = buildSite(sampleListings(), { basePath });
      assert.equal(r.status, 0, r.stderr);
      ({ server, url: base } = await serve(r.dist, basePath));
      browser = await chromium.launch();
    });
    after(async () => {
      await browser?.close();
      server?.close();
    });

    async function open(ctxOpts, url) {
      const ctx = await browser.newContext(ctxOpts);
      const p = await ctx.newPage();
      const problems = [];
      // Outside services (Google Fonts/Maps) aren't part of this test.
      await p.route((u) => !u.href.startsWith(base.replace(/\/[^/]*$/, "")), (route) => route.abort());
      p.on("pageerror", (e) => problems.push(`JS error: ${e.message}`));
      p.on("console", (m) => m.type() === "error" && !/net::ERR_FAILED|ERR_BLOCKED/.test(m.text()) && problems.push(`console: ${m.text()}`));
      p.on("response", (res) => res.status() >= 400 && problems.push(`${res.status()} ${res.url()}`));
      await p.goto(base + url, { waitUntil: "load" });
      return { ctx, p, problems };
    }

    for (const [name, opts] of Object.entries(VIEWPORTS)) {
      test(`${name}: every page loads with no missing files, no errors and no sideways scrolling`, async () => {
        const failures = [];
        for (const url of PAGES) {
          const { ctx, p, problems } = await open(opts, url);
          const { scroll, client, styled, wide } = await p.evaluate(() => ({
            scroll: document.documentElement.scrollWidth,
            client: document.documentElement.clientWidth,
            styled: getComputedStyle(document.querySelector(".site-header")).backgroundColor !== "rgba(0, 0, 0, 0)",
            wide: [...document.querySelectorAll("body *")]
              .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && !el.closest(".lightbox"))
              .slice(0, 3)
              .map((el) => el.tagName + "." + el.className),
          }));
          if (scroll > client) failures.push(`${url}: page is ${scroll - client}px wider than the screen (${wide.join(", ")})`);
          if (!styled) failures.push(`${url}: stylesheet didn't load`);
          for (const pr of problems) failures.push(`${url}: ${pr}`);
          await ctx.close();
        }
        assert.deepEqual(failures, []);
      });
    }

    test("every image on every page actually loads", async () => {
      const failures = [];
      for (const url of PAGES) {
        const { ctx, p } = await open(VIEWPORTS.desktop, url);
        await p.evaluate(() => Promise.all([...document.images].map((i) => (i.loading = "eager", i.decode().catch(() => {})))));
        const broken = await p.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute("src")));
        for (const b of broken) failures.push(`${url}: broken image ${b}`);
        await ctx.close();
      }
      assert.deepEqual(failures, []);
    });

    test("clicking every menu item goes to the right page", async () => {
      const { ctx, p } = await open(VIEWPORTS.desktop, "/");
      for (const [label, heading] of [["Rent", "For Rent"], ["Buy", "For Sale"], ["Open Houses", "Open Houses"], ["Recent Sales", "Recent Sales"], ["Contact", "Contact"]]) {
        await p.click(`.main-nav >> text="${label}"`);
        assert.equal(await p.textContent(".page-head h1"), heading);
        assert.equal(await p.getAttribute(".main-nav a.active", "href"), `${basePath}/${label.toLowerCase().replace(" ", "-").replace("buy", "buy")}/`.replace("/rent/", "/rent/"));
      }
      await p.click(".logo");
      assert.equal(new URL(p.url()).pathname, `${basePath}/`);
      await ctx.close();
    });

    test("clicking a listing card opens its page, and the breadcrumb leads back", async () => {
      const { ctx, p } = await open(VIEWPORTS.desktop, "/rent/");
      await p.click('.card h3 a:has-text("Rent Active")');
      assert.equal(await p.textContent(".listing-head h1"), "Rent Active");
      await p.click('.breadcrumb a:has-text("For Rent")');
      assert.equal(await p.textContent(".page-head h1"), "For Rent");
      await ctx.close();
    });

    test("phone menu opens and closes, and its links work", async () => {
      const { ctx, p } = await open(VIEWPORTS.phone, "/");
      assert.equal(await p.isVisible(".main-nav"), false, "menu should start closed on phones");
      await p.click(".menu-toggle");
      assert.equal(await p.isVisible(".main-nav"), true);
      assert.equal(await p.getAttribute(".menu-toggle", "aria-expanded"), "true");
      await p.click('.main-nav >> text="Contact"');
      assert.equal(await p.textContent(".page-head h1"), "Contact");
      assert.equal(await p.isVisible(".main-nav"), false, "menu should be closed on the new page");
      await ctx.close();
    });

    test("desktop shows the full menu and no hamburger button", async () => {
      const { ctx, p } = await open(VIEWPORTS.desktop, "/");
      assert.equal(await p.isVisible(".main-nav"), true);
      assert.equal(await p.isVisible(".menu-toggle"), false);
      await ctx.close();
    });

    test("call/email bar is pinned on phones and hidden on desktop", async () => {
      let { ctx, p } = await open(VIEWPORTS.phone, "/listings/rent-active/");
      assert.equal(await p.isVisible(".mobile-cta"), true);
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      const bar = await p.locator(".mobile-cta").boundingBox();
      const vh = await p.evaluate(() => innerHeight);
      assert.ok(Math.abs(bar.y + bar.height - vh) < 2, "bar should stay at the bottom of the screen");
      // The bar must not cover the footer's last line.
      const covered = await p.evaluate(() => {
        const last = document.querySelector(".copyright").getBoundingClientRect();
        return last.bottom > document.querySelector(".mobile-cta").getBoundingClientRect().top;
      });
      assert.equal(covered, false, "the bar covers the bottom of the page");
      assert.equal(await p.getAttribute(".mobile-cta a:first-child", "href"), "tel:7188328800");
      await ctx.close();
      ({ ctx, p } = await open(VIEWPORTS.desktop, "/"));
      assert.equal(await p.isVisible(".mobile-cta"), false);
      await ctx.close();
    });

    test("photo viewer: opens on the clicked photo, next/previous wrap around, closes with ×, Escape and clicking outside", async () => {
      const { ctx, p } = await open(VIEWPORTS.desktop, "/listings/rent-active/");
      await p.click('.thumbs a[data-index="1"]');
      assert.equal(await p.textContent(".lb-count"), "2 / 3");
      assert.match(await p.getAttribute(".lightbox img", "src"), /02\.jpg$/);
      await p.click(".lb-next");
      await p.click(".lb-next");
      assert.equal(await p.textContent(".lb-count"), "1 / 3", "next should wrap to the first photo");
      await p.click(".lb-prev");
      assert.equal(await p.textContent(".lb-count"), "3 / 3", "previous should wrap to the last photo");
      await p.keyboard.press("ArrowLeft");
      assert.equal(await p.textContent(".lb-count"), "2 / 3");
      await p.click(".lb-close");
      assert.equal(await p.locator(".lightbox").count(), 0);
      await p.click(".gallery-main");
      assert.equal(await p.textContent(".lb-count"), "1 / 3");
      await p.keyboard.press("Escape");
      assert.equal(await p.locator(".lightbox").count(), 0);
      await p.click(".gallery-main");
      await p.mouse.click(720, 15);
      assert.equal(await p.locator(".lightbox").count(), 0, "clicking the dark area should close it");
      // Opening it again must not stack two viewers or double the key handling.
      await p.click(".gallery-main");
      await p.keyboard.press("ArrowRight");
      assert.equal(await p.locator(".lightbox").count(), 1);
      assert.equal(await p.textContent(".lb-count"), "2 / 3");
      await ctx.close();
    });

    test("photo viewer works on a phone and fits the screen", async () => {
      const { ctx, p } = await open(VIEWPORTS.phone, "/listings/rent-active/");
      await p.tap(".gallery-main");
      const box = await p.locator(".lightbox img").boundingBox();
      const vw = await p.evaluate(() => innerWidth);
      assert.ok(box.width <= vw, "photo is wider than the phone screen");
      await p.tap(".lb-next");
      assert.equal(await p.textContent(".lb-count"), "2 / 3");
      await p.tap(".lb-close");
      assert.equal(await p.locator(".lightbox").count(), 0);
      await ctx.close();
    });

    test("a listing with a single photo has no next/previous buttons", async () => {
      const { ctx, p } = await open(VIEWPORTS.desktop, "/listings/sale-open-house/");
      await p.click(".gallery-main");
      assert.equal(await p.locator(".lb-next").count(), 0);
      assert.equal(await p.textContent(".lb-count"), "1 / 1");
      await ctx.close();
    });

    test("pages without a gallery don't throw errors from the photo script", async () => {
      const { ctx, problems } = await open(VIEWPORTS.desktop, "/listings/sale-sold/");
      assert.deepEqual(problems, []);
      await ctx.close();
    });

    test("an unknown address shows the 404 page with working styles and links", async () => {
      const { ctx, p } = await open(VIEWPORTS.desktop, "/no-such-page/");
      assert.equal(await p.textContent(".page-head h1"), "Page not found");
      await p.click('main a:has-text("Go to the homepage")');
      assert.equal(new URL(p.url()).pathname, `${basePath}/`);
      await ctx.close();
    });

    test("text stays readable: body text is at least 13px and buttons are big enough to tap on phones", async () => {
      const { ctx, p } = await open(VIEWPORTS.phone, "/listings/full-details/");
      const tiny = await p.evaluate(() =>
        [...document.querySelectorAll("p, li, dd, a, h1, h2, h3")]
          .filter((el) => el.offsetParent && el.textContent.trim() && parseFloat(getComputedStyle(el).fontSize) < 13)
          .map((el) => el.textContent.trim().slice(0, 30)),
      );
      assert.deepEqual(tiny, []);
      const small = await p.evaluate(() =>
        [...document.querySelectorAll(".btn, .mobile-cta a, .menu-toggle")]
          .filter((el) => el.offsetParent || getComputedStyle(el).position === "fixed")
          .filter((el) => el.getBoundingClientRect().height < 40)
          .map((el) => el.textContent.trim() || el.className),
      );
      assert.deepEqual(small, []);
      await ctx.close();
    });
  });
}
