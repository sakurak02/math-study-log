const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const publicDir = path.resolve(__dirname, "../public");
const site = "https://sakurak02.github.io/math-study-log/";
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const name = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(name) : [name];
});
const decode = (value) => value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
const sitemap = fs.readFileSync(path.join(publicDir, "sitemap.xml"), "utf8");
assert.match(sitemap, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
assert.match(sitemap, /<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => decode(match[1]));
assert.equal(new Set(urls).size, urls.length, "Duplicate sitemap URLs");
const titles = new Map();
const descriptions = new Map();
let pages = 0;
let references = 0;
for (const file of walk(publicDir).filter((file) => file.endsWith(".html") && !/^google.*\.html$/.test(path.basename(file)))) {
  const html = fs.readFileSync(file, "utf8");
  const relative = path.relative(publicDir, file).split(path.sep).join("/").replace(/index\.html$/, "");
  const currentUrl = new URL(relative, site).href;
  const canonicalTags = html.match(/<link\b[^>]*rel="canonical"[^>]*>/g) || [];
  assert.equal(canonicalTags.length, 1, `${relative}: canonical must be unique`);
  const canonical = decode(attr(canonicalTags[0], "href"));
  const expected = relative.match(/^daily\/\d{8}\/category-\d+\.html$/) ? new URL("./", currentUrl).href : currentUrl;
  assert.equal(canonical, expected, `${relative}: unexpected canonical`);
  assert.equal((html.match(/<h1\b/g) || []).length, 1, `${relative}: exactly one h1 required`);
  assert.doesNotMatch(html, /<meta\b[^>]*name="robots"[^>]*content="[^"]*(?:noindex|nofollow)/i, relative);
  const titleTags = [...html.matchAll(/<title>([^]*?)<\/title>/g)];
  const descriptionTags = (html.match(/<meta\b[^>]*name="description"[^>]*>/g) || []);
  assert.equal(titleTags.length, 1, `${relative}: exactly one title required`);
  assert.equal(descriptionTags.length, 1, `${relative}: exactly one description required`);
  const title = titleTags[0][1];
  const description = attr(descriptionTags[0], "content");
  assert.ok(title.trim() && description?.trim(), `${relative}: empty metadata`);
  if (canonical === currentUrl) {
    assert.ok(urls.includes(currentUrl), `${relative}: missing from sitemap`);
    assert.ok(!titles.has(title), `${relative}: duplicate title with ${titles.get(title)}`);
    assert.ok(!descriptions.has(description), `${relative}: duplicate description with ${descriptions.get(description)}`);
    titles.set(title, relative);
    descriptions.set(description, relative);
  }
  for (const match of html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([^]*?)<\/script>/g)) JSON.parse(match[1]);
  for (const [tag] of html.matchAll(/<(?:a|img|link|script)\b[^>]*>/g)) {
    if (tag.startsWith("<img")) assert.ok(/\balt="[^"]*"/.test(tag), `${relative}: missing image alt`);
    const target = attr(tag, "href") ?? attr(tag, "src");
    if (!target) continue;
    const url = new URL(decode(target), currentUrl);
    if (!url.href.startsWith(site)) continue;
    const name = decodeURIComponent(url.pathname.slice(new URL(site).pathname.length));
    const destination = path.join(publicDir, name, url.pathname.endsWith("/") ? "index.html" : "");
    assert.ok(fs.existsSync(destination), `${relative}: broken local reference ${target}`);
    if (url.hash && destination.endsWith(".html")) {
      const body = fs.readFileSync(destination, "utf8");
      assert.ok(body.includes(`id="${decodeURIComponent(url.hash.slice(1))}"`), `${relative}: missing anchor ${target}`);
    }
    references += 1;
  }
  pages += 1;
}
for (const url of urls) {
  assert.ok(url.startsWith(site), "Sitemap URL outside site");
  assert.ok(!/category-\d+\.html/.test(url), "Category views must consolidate to daily canonical");
}
const rss = fs.readFileSync(path.join(publicDir, "feed.xml"), "utf8");
assert.match(rss, /<rss version="2\.0"/);
const items = [...rss.matchAll(/<item>([^]*?)<\/item>/g)];
for (const [, item] of items) assert.ok(urls.includes(decode(item.match(/<link>([^<]+)<\/link>/)[1])), "RSS item missing from sitemap");
console.log(`SEO checks passed: ${pages} pages, ${urls.length} sitemap URLs, ${references} local references, ${items.length} RSS items.`);
