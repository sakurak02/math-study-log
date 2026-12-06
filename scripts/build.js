const fs = require("node:fs");
const path = require("node:path");
const MarkdownIt = require("markdown-it");
const { loadLogs } = require("./load-logs");
const { createLandingPage, createShopPage } = require("./site-pages");
const { jsonLd, lastModified, webpSize } = require("./seo");

const rootDir = path.resolve(__dirname, "..");
const publicDir = path.join(rootDir, "public");
const logsDir = path.join(rootDir, "logs");
const dailyOutputDir = path.join(publicDir, "daily");
const siteUrl = "https://sakurak02.github.io/math-study-log";
const siteName = "ひたすら数学";
const defaultDescription =
  "64歳から数学を学び直し、毎日の勉強を写真と短い記録で残す学習記録サイトです。";
const siteOgImageUrl = `${siteUrl}/og-image.png`;
const gaMeasurementId = "G-LTZZZFVRKP";
const markdown = new MarkdownIt({ html: false, linkify: true, typographer: false, breaks: true });

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttribute(value = "") {
  return escapeHtml(value).replace(/\r?\n/g, "&#10;");
}

function withoutFirstHeading(source = "") {
  return source.trim()
    .replace(/^\uFEFF?[ \t]*#[ \t]+\d{4}-\d{2}-\d{2}[ \t]*(?:\r?\n|$)/, "").trim()
    .replace(/^##[ \t]+記録メモ[ \t]*(?:\r?\n|$)/, "").trim();
}

function excerptFromMarkdown(source = "", maxLength = 180) {
  const text = markdown
    .parse(withoutFirstHeading(source), {})
    .filter((token) => token.type === "inline")
    .map((token) =>
      (token.children || [])
        .map((child) => {
          if (["text", "code_inline", "image"].includes(child.type)) return child.content;
          if (["softbreak", "hardbreak"].includes(child.type)) return " ";
          return "";
        })
        .join("")
    )
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

function cardExcerptFromMarkdown(source = "", maxLength = 240) {
  const text = markdown
    .parse(withoutFirstHeading(source), {})
    .filter((token) => token.type === "inline")
    .map((token) =>
      (token.children || [])
        .map((child) => {
          if (["text", "code_inline", "image"].includes(child.type)) return child.content;
          if (["softbreak", "hardbreak"].includes(child.type)) return "\n";
          return "";
        })
        .join("")
    )
    .join("\n")
    .split("\n")
    .map((line) =>
      line
        .replace(/^[ \t]*[-*+][ \t]*/, "")
        .replace(/[ \t]+/g, " ")
        .trim()
    )
    .filter(Boolean)
    .join("\n");

  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

function normalizeStudyNoteMarkdown(source = "") {
  const lines = source.split(/\r?\n/);

  for (let start = 0; start < lines.length;) {
    if (!/^[ \t]*-(?![- \t])\S/.test(lines[start])) {
      start += 1;
      continue;
    }

    let end = start;
    while (end < lines.length && /^[ \t]*-(?![- \t])\S/.test(lines[end])) end += 1;

    if (end - start >= 2) {
      for (let index = start; index < end; index += 1) {
        lines[index] = lines[index].replace(/^([ \t]*)-/, "$1- ");
      }
    }
    start = end;
  }

  return lines.join("\n");
}

const formatDotDate = (date) => date.replace(/-/g, ".");

function formatJapaneseDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  return `${year}年${month}月${day}日`;
}

function gaTag() {
  return `
<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', '${gaMeasurementId}');
</script>`;
}

function socialMetaTags({ title, description, url, image }) {
  return `<meta name="description" content="${escapeHtml(description)}">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(url)}">
<meta property="og:type" content="website">
<meta property="og:image" content="${escapeHtml(image)}">
<meta property="og:image:alt" content="${escapeHtml(title)}">
<meta property="og:site_name" content="${siteName}">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(image)}">`;
}

function documentHead({ title, description, url, canonical = url, image = siteOgImageUrl, extra = "" }) {
  return `<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<link rel="icon" type="image/svg+xml" href="${url.includes("/daily/") ? "../../" : url.endsWith("/shop/") ? "../" : "./"}assets/favicon.svg">
${socialMetaTags({ title, description, url: canonical, image })}
<link rel="canonical" href="${escapeAttribute(canonical)}">
<link rel="alternate" type="application/rss+xml" title="ひたすら数学の学習記録" href="${siteUrl}/feed.xml">
${jsonLd({ "@context": "https://schema.org", "@type": "WebPage", url: canonical, name: title, description, inLanguage: "ja", isPartOf: { "@type": "WebSite", name: siteName, url: `${siteUrl}/` } })}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
${gaTag()}${extra ? `\n${extra}` : ""}`;
}

const someCloudsLink = () =>
  `<a class="some-clouds-link" href="https://sakurak02.github.io/some-clouds/">some clouds</a>`;

function baseStyles() {
  return `:root {
  --bg: #f7fafa;
  --panel: #ffffff;
  --ink: #192323;
  --ink-soft: #6b7777;
  --accent: #315f63;
  --line: #d4e1e1;
  --empty: #edf4f4;
}
* { box-sizing: border-box; }
html { background: var(--bg); }
body { min-width: 320px; margin: 0; background: var(--bg); color: var(--ink); font-family: "Noto Sans JP", sans-serif; line-height: 1.8; }
a { color: inherit; }
img { max-width: 100%; }
.log-category { margin-top: 5px; color: var(--ink-soft); font-size: 11px; font-weight: 400; overflow-wrap: anywhere; }
p, h1, h2, h3, figure { margin: 0; }
.some-clouds-link { position: fixed; top: 10px; right: 14px; z-index: 10; color: var(--ink-soft); font: 500 9px/1.5 "JetBrains Mono", monospace; letter-spacing: .08em; text-decoration: none; }
.some-clouds-link:hover, .some-clouds-link:focus-visible { color: var(--accent); }
header { border-bottom: 1px solid var(--line); background: var(--panel); }
.header-inner { position: relative; width: min(1120px, calc(100% - 48px)); min-height: 112px; margin: 0 auto; padding: 30px 150px 24px 0; }
.header-title, .page-kicker { color: var(--accent); font: 600 11px/1.5 "JetBrains Mono", monospace; letter-spacing: .1em; }
.header-date { margin-top: 5px; font-size: 27px; font-weight: 700; line-height: 1.45; }
.header-guide-wrap { position: absolute; top: 18px; right: 0; display: flex; align-items: center; gap: 8px; }
.header-guide-copy { color: var(--ink-soft); font-size: 10px; }
.header-guide { width: 108px; height: auto; }
main { width: min(1120px, calc(100% - 48px)); margin: 0 auto; padding: 34px 0 48px; }
footer { padding: 18px 24px; border-top: 1px solid var(--line); color: var(--ink-soft); font-size: 11px; text-align: center; }
@media (max-width: 600px) {
  .some-clouds-link { top: 6px; right: 9px; }
  .header-inner { width: calc(100% - 28px); min-height: 98px; padding: 24px 116px 18px 0; }
  .header-date { font-size: 22px; }
  .header-guide-wrap { top: 15px; gap: 4px; }
  .header-guide-copy { font-size: 8px; }
  .header-guide { width: 88px; }
  main { width: calc(100% - 24px); padding: 24px 0 36px; }
}`;
}

function imageSizeAttributes(log, filename) {
  const size = log.imageSizes?.[filename];
  return size ? ` width="${size.width}" height="${size.height}"` : "";
}

function renderStudyNote(source) {
  const tokens = markdown.parse(normalizeStudyNoteMarkdown(source), {});
  const levels = tokens.filter((token) => token.type === "heading_open").map((token) => Number(token.tag.slice(1)));
  const shift = levels.length ? 3 - Math.min(...levels) : 0;
  for (const token of tokens) {
    if (token.type !== "heading_open" && token.type !== "heading_close") continue;
    const original = Number(token.tag.slice(1));
    if (token.type === "heading_open") token.attrSet("class", `markdown-heading-original-${original}`);
    token.tag = `h${Math.min(6, original + shift)}`;
  }
  return markdown.renderer.render(tokens, markdown.options, {});
}

function dailyLogDataAttributes(log) {
  return `data-daily-log-entry data-category="${escapeAttribute(log.category)}" data-date-key="${log.dateKey}" data-date="${escapeAttribute(log.date)}" data-year="${log.dateKey.slice(0, 4)}" data-month="${log.dateKey.slice(4, 6)}" data-card-excerpt="${escapeAttribute(cardExcerptFromMarkdown(log.markdown))}" data-archive-excerpt="${escapeAttribute(excerptFromMarkdown(log.markdown))}" data-cover-image="${escapeAttribute(log.coverImage || "")}" data-page-count="${log.pageCount}" data-cover-width="${log.imageSizes?.[log.coverImage]?.width || ""}" data-cover-height="${log.imageSizes?.[log.coverImage]?.height || ""}"`;
}

function createDailyLogCard(log) {
  const image = log.coverImage
    ? `<img class="daily-log-image" src="./daily/${log.dateKey}/images/${encodeURIComponent(log.coverImage)}" alt="${escapeAttribute(`${formatJapaneseDate(log.date)} ${log.category}の学習写真`)}"${imageSizeAttributes(log, log.coverImage)} loading="lazy" decoding="async">`
    : `<div class="daily-log-image-placeholder" aria-label="学習写真なし"><span>NO IMAGE</span></div>`;
  const pageLabel = `写真 ${log.pageCount}枚`;
  return `<article class="daily-log-card" ${dailyLogDataAttributes(log)}>
  <a class="daily-log-card-link" href="./daily/${log.dateKey}/" aria-label="${escapeHtml(formatJapaneseDate(log.date))}の学習記録を開く">
    <div class="daily-log-media">${image}</div>
    <div class="daily-log-body">
      <time class="daily-log-date" datetime="${log.date}">${formatDotDate(log.date)}</time>
      <p class="log-category">${escapeHtml(log.category)}</p>
      <p class="daily-log-excerpt">${escapeHtml(cardExcerptFromMarkdown(log.markdown))}</p>
      <div class="daily-log-pages">${pageLabel}</div>
    </div>
  </a>
</article>`;
}

function createDailyLogArchiveItem(log) {
  return `<article class="daily-log-archive-item" ${dailyLogDataAttributes(log)}>
  <a class="daily-log-archive-link" href="./daily/${log.dateKey}/" aria-label="${escapeHtml(formatJapaneseDate(log.date))}の学習記録を開く">
    <time class="daily-log-archive-date" datetime="${log.date}">${formatDotDate(log.date)}</time>
    <span class="daily-log-archive-excerpt">${escapeHtml(excerptFromMarkdown(log.markdown))}</span>
  </a>
</article>`;
}

function groupArchive(logs) {
  const years = new Map();
  for (const log of logs) {
    const year = log.dateKey.slice(0, 4);
    const month = log.dateKey.slice(4, 6);
    if (!years.has(year)) years.set(year, new Map());
    if (!years.get(year).has(month)) years.get(year).set(month, []);
    years.get(year).get(month).push(log);
  }
  return [...years.entries()].map(([year, months]) => `<section class="daily-log-year" data-archive-year="${year}">
  <h3>${year}</h3>
  ${[...months.entries()].map(([month, monthLogs]) => `<details class="daily-log-month" data-archive-month="${year}-${month}">
    <summary>${Number(month)}月</summary>
    <div class="daily-log-archive-list">${monthLogs.map(createDailyLogArchiveItem).join("\n")}</div>
  </details>`).join("\n")}
</section>`).join("\n");
}

const categorySubjects = new Map([
  ["数学I", ["数と式", "集合と命題", "2次関数", "図形と計量", "データの分析"]],
  ["数学A", ["場合の数", "確率", "図形の性質", "数学と人間の活動"]],
  ["数学II", ["式と証明", "複素数と方程式", "図形と方程式", "三角関数", "指数関数と対数関数", "微分法", "積分法"]],
  ["数学B", ["数列", "統計的な推測", "数学と社会生活"]],
  ["数学C", ["平面上のベクトル", "空間のベクトル", "複素数平面", "式と曲線"]],
  ["数学III", ["関数", "極限", "微分法", "微分法の応用", "積分法", "積分法の応用"]],
  ["未分類", []]
]);

function categoryPageName(log, index) {
  if (log.categories.length === 1 && log.categories[index].images.length === log.images.length) return "";
  return `category-${index + 1}.html`;
}

function createCategoryIndex(logs) {
  const grouped = new Map();
  for (const log of logs) {
    for (const [index, { category }] of log.categories.entries()) {
      if (!grouped.has(category)) grouped.set(category, []);
      grouped.get(category).push({ log, pageName: categoryPageName(log, index) });
    }
  }
  const list = (category) => {
    const entries = grouped.get(category) || [];
    return entries.length
      ? `<div class="category-list">${entries.map(({ log, pageName }) => `<a class="daily-log-archive-link" href="./daily/${log.dateKey}/${pageName}"><time class="daily-log-archive-date" datetime="${log.date}">${formatDotDate(log.date)}</time><span class="daily-log-archive-excerpt">${escapeHtml(excerptFromMarkdown(log.markdown))}</span></a>`).join("\n")}</div>`
      : `<p class="category-empty">学習記録はまだありません。</p>`;
  };
  const chapter = (category, label) => `<details class="category-chapter" data-category-name="${escapeAttribute(category)}"><summary>${escapeHtml(label)}</summary>${list(category)}</details>`;
  const known = new Set(["未分類", "総合演習"]);
  const subjects = [...categorySubjects].map(([subject, chapters]) => {
    if (!chapters.length) return chapter(subject, subject);
    return `<details class="category-subject"><summary>${subject}</summary><div class="category-chapters">${chapters.map((name) => {
      const category = `${subject}｜${name}`;
      known.add(category);
      return chapter(category, name);
    }).join("\n")}</div></details>`;
  });
  // Keep free-text categories discoverable without discarding their value.
  for (const category of grouped.keys()) {
    if (!known.has(category)) subjects.push(chapter(category, category));
  }
  subjects.push(chapter("総合演習", "総合演習"));
  return `<section class="category-index" aria-labelledby="category-title"><h2 class="daily-log-kicker" id="category-title">CATEGORY</h2><div class="category-subjects">${subjects.join("\n")}</div></section>`;
}

function homepageScript() {
  return `<script>
(() => {
  const latestGrid = document.querySelector("#daily-log-latest");
  const archive = document.querySelector("#daily-log-archive");
  const yearsContainer = document.querySelector("#daily-log-years");
  const entries = [...document.querySelectorAll("[data-daily-log-entry]")]
    .map((element) => ({ ...element.dataset }))
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const tablet = window.matchMedia("(max-width: 820px)");
  const mobile = window.matchMedia("(max-width: 600px)");
  if (!latestGrid || !archive || !yearsContainer || entries.length === 0) return;

  const applyData = (element, entry) => {
    element.dataset.dailyLogEntry = "";
    for (const key of ["dateKey", "date", "year", "month", "category", "cardExcerpt", "archiveExcerpt", "coverImage", "pageCount", "coverWidth", "coverHeight"]) element.dataset[key] = entry[key];
  };
  const japaneseDate = (date) => {
    const [year, month, day] = date.split("-").map(Number);
    return year + "年" + month + "月" + day + "日";
  };
  const createCard = (entry) => {
    const article = document.createElement("article");
    article.className = "daily-log-card";
    applyData(article, entry);
    const link = document.createElement("a");
    link.className = "daily-log-card-link";
    link.href = "./daily/" + entry.dateKey + "/";
    link.setAttribute("aria-label", japaneseDate(entry.date) + "の学習記録を開く");
    const media = document.createElement("div");
    media.className = "daily-log-media";
    if (entry.coverImage) {
      const image = document.createElement("img");
      image.className = "daily-log-image";
      image.src = "./daily/" + entry.dateKey + "/images/" + encodeURIComponent(entry.coverImage);
      image.alt = japaneseDate(entry.date) + " " + entry.category + "の学習写真";
      if (entry.coverWidth && entry.coverHeight) { image.width = Number(entry.coverWidth); image.height = Number(entry.coverHeight); }
      image.decoding = "async";
      image.loading = "lazy";
      media.append(image);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "daily-log-image-placeholder";
      placeholder.setAttribute("aria-label", "学習写真なし");
      placeholder.textContent = "NO IMAGE";
      media.append(placeholder);
    }
    const body = document.createElement("div");
    body.className = "daily-log-body";
    const time = document.createElement("time");
    time.className = "daily-log-date";
    time.dateTime = entry.date;
    time.textContent = entry.date.replace(/-/g, ".");
    const category = document.createElement("p");
    category.className = "log-category";
    category.textContent = entry.category;
    const excerpt = document.createElement("p");
    excerpt.className = "daily-log-excerpt";
    excerpt.textContent = entry.cardExcerpt;
    const pages = document.createElement("div");
    pages.className = "daily-log-pages";
    pages.textContent = "写真 " + entry.pageCount + "枚";
    body.append(time, category, excerpt, pages);
    link.append(media, body);
    article.append(link);
    return article;
  };
  const createArchiveItem = (entry) => {
    const article = document.createElement("article");
    article.className = "daily-log-archive-item";
    applyData(article, entry);
    const link = document.createElement("a");
    link.className = "daily-log-archive-link";
    link.href = "./daily/" + entry.dateKey + "/";
    link.setAttribute("aria-label", japaneseDate(entry.date) + "の学習記録を開く");
    const time = document.createElement("time");
    time.className = "daily-log-archive-date";
    time.dateTime = entry.date;
    time.textContent = entry.date.replace(/-/g, ".");
    const excerpt = document.createElement("span");
    excerpt.className = "daily-log-archive-excerpt";
    excerpt.textContent = entry.archiveExcerpt;
    link.append(time, excerpt);
    article.append(link);
    return article;
  };
  const arrange = () => {
    const latestCount = mobile.matches ? 5 : tablet.matches ? 12 : 20;
    const openMonths = new Set([...yearsContainer.querySelectorAll(".daily-log-month[open]")].map((details) => details.dataset.archiveMonth));
    latestGrid.replaceChildren(...entries.slice(0, latestCount).map(createCard));
    yearsContainer.replaceChildren();
    const years = new Map();
    for (const entry of entries.slice(latestCount)) {
      if (!years.has(entry.year)) years.set(entry.year, new Map());
      if (!years.get(entry.year).has(entry.month)) years.get(entry.year).set(entry.month, []);
      years.get(entry.year).get(entry.month).push(entry);
    }
    years.forEach((months, year) => {
      const section = document.createElement("section");
      section.className = "daily-log-year";
      section.dataset.archiveYear = year;
      const heading = document.createElement("h3");
      heading.textContent = year;
      section.append(heading);
      months.forEach((monthEntries, month) => {
        const monthKey = year + "-" + month;
        const details = document.createElement("details");
        details.className = "daily-log-month";
        details.dataset.archiveMonth = monthKey;
        details.open = openMonths.has(monthKey);
        const summary = document.createElement("summary");
        summary.textContent = Number(month) + "月";
        const list = document.createElement("div");
        list.className = "daily-log-archive-list";
        list.append(...monthEntries.map(createArchiveItem));
        details.append(summary, list);
        section.append(details);
      });
      yearsContainer.append(section);
    });
    archive.hidden = entries.length <= latestCount;
  };
  for (const query of [tablet, mobile]) {
    if (query.addEventListener) query.addEventListener("change", arrange);
    else query.addListener(arrange);
  }
  arrange();
})();
</script>`;
}

function homeStyles() {
  return `.daily-log-heading { margin-bottom: 14px; }
.daily-log-heading h2 { margin-top: 2px; font-size: 22px; }
.daily-log-kicker, .daily-log-subheading, .about-kicker, .about-start { font-family: "JetBrains Mono", monospace; }
.daily-log-kicker, .about-kicker { color: var(--accent); font-size: 10px; font-weight: 600; letter-spacing: .1em; }
.daily-log-subheading { margin-bottom: 9px; color: var(--ink-soft); font-size: 9px; font-weight: 600; letter-spacing: .1em; }
.daily-log-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
.daily-log-card { min-width: 0; overflow: hidden; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); }
.daily-log-card-link { display: flex; height: 100%; flex-direction: column; color: inherit; text-decoration: none; }
.daily-log-card:has(.daily-log-card-link:hover), .daily-log-card:has(.daily-log-card-link:focus-visible) { border-color: var(--accent); }
.daily-log-media { aspect-ratio: 1 / 1; overflow: hidden; border-bottom: 1px solid var(--line); background: var(--empty); }
.daily-log-image, .daily-log-image-placeholder { display: block; width: 100%; height: 100%; }
.daily-log-image { object-fit: cover; object-position: top; }
.daily-log-image-placeholder { display: grid; place-items: center; color: var(--ink-soft); font: 500 10px/1.5 "JetBrains Mono", monospace; }
.daily-log-body { display: flex; min-height: 88px; flex: 1; flex-direction: column; padding: 8px; }
.daily-log-date { font: 600 10px/1.45 "JetBrains Mono", monospace; }
.daily-log-body .log-category { font-size: 9px; }
.category-index { margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--line); }
.category-subjects { margin-top: 10px; }
.category-index summary { width: fit-content; padding: 5px 0; color: var(--ink-soft); font-size: 12px; cursor: pointer; }
.category-index summary:hover, .category-index summary:focus-visible { color: var(--accent); }
.category-chapters { margin-left: 18px; }
.category-list { margin: 4px 0 12px; border-left: 2px solid var(--line); }
.category-empty { padding: 4px 12px 10px; color: var(--ink-soft); font-size: 11px; }
.daily-log-excerpt { display: -webkit-box; min-height: 4.65em; max-height: 4.65em; margin-top: 4px; overflow: hidden; color: var(--ink-soft); font-size: 11px; line-height: 1.55; overflow-wrap: anywhere; white-space: pre-line; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.daily-log-pages { margin-top: auto; padding-top: 5px; border-top: 1px solid var(--line); color: var(--ink-soft); font: 500 9px/1.4 "JetBrains Mono", monospace; }
.daily-log-empty { padding: 20px 0; color: var(--ink-soft); font-size: 13px; }
.daily-log-archive { margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--line); }
.daily-log-archive[hidden] { display: none; }
.daily-log-archive-heading { margin-bottom: 14px; color: var(--ink-soft); font-size: 12px; font-weight: 600; }
.daily-log-year + .daily-log-year { margin-top: 24px; }
.daily-log-year > h3 { margin-bottom: 8px; font: 600 16px/1.5 "JetBrains Mono", monospace; }
.daily-log-month { overflow: hidden; border: 1px solid var(--line); border-radius: 7px; background: var(--panel); }
.daily-log-month + .daily-log-month { margin-top: 8px; }
.daily-log-month > summary { padding: 9px 12px; color: var(--ink-soft); cursor: pointer; font-size: 12px; font-weight: 600; }
.daily-log-month > summary:hover, .daily-log-month > summary:focus-visible { color: var(--accent); }
.daily-log-month[open] > summary { border-bottom: 1px solid var(--line); }
.daily-log-archive-item + .daily-log-archive-item { border-top: 1px solid var(--line); }
.daily-log-archive-link { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 14px; padding: 9px 12px; color: inherit; text-decoration: none; }
.daily-log-archive-link:hover, .daily-log-archive-link:focus-visible { background: var(--empty); outline: 0; }
.daily-log-archive-date { font: 600 10px/1.6 "JetBrains Mono", monospace; }
.daily-log-archive-excerpt { display: -webkit-box; max-height: 3.2em; overflow: hidden; color: var(--ink-soft); font-size: 11px; line-height: 1.6; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.guide-divider { position: relative; height: 64px; margin: 24px 0 14px; }
.guide-divider::before, .guide-divider::after { position: absolute; top: 53px; border-top: 1px solid var(--line); content: ""; }
.guide-divider::before { right: calc(50% + 45px); left: 0; }
.guide-divider::after { right: 0; left: calc(50% + 45px); }
.divider-guide { position: absolute; top: -20px; left: 50%; z-index: 1; width: 100px; transform: translateX(-50%); }
.section-divider { margin: 28px 0; border-top: 1px solid var(--line); }
.about-section { max-width: 720px; }
.about-title { margin-top: 3px; font-size: 19px; font-weight: 700; }
.about-start { margin-top: 8px; color: var(--ink-soft); font-size: 9px; letter-spacing: .06em; }
.about-text { margin-top: 12px; color: var(--ink-soft); font-size: 13px; line-height: 1.9; }
.about-with-guide { position: relative; max-width: none; min-height: 190px; padding-right: 230px; }
.about-guide { position: absolute; top: -2px; right: 0; width: 220px; text-align: center; pointer-events: none; }
.about-guide-image { display: block; width: 100%; height: auto; }
.about-guide-caption { margin: 3px auto 0; padding: 0 6px; color: var(--ink-soft); font-size: 10px; overflow-wrap: anywhere; }
@media (max-width: 900px) { .daily-log-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
@media (max-width: 820px) { .daily-log-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } .about-with-guide { min-height: 168px; padding-right: 180px; } .about-guide { width: 170px; } }
@media (max-width: 700px) { .daily-log-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) {
  .daily-log-grid { grid-template-columns: minmax(0, 1fr); gap: 14px; }
  .daily-log-archive-link { display: block; padding: 8px 10px; }
  .daily-log-archive-date { display: block; margin-bottom: 1px; }
  .guide-divider { height: 58px; margin: 20px 0 12px; }
  .guide-divider::before, .guide-divider::after { top: 51px; }
  .divider-guide { top: -13px; width: 88px; }
  .about-title { font-size: 18px; }
  .about-with-guide { min-height: 0; padding-right: 0; }
  .about-guide { position: static; width: min(240px, 82%); margin: 22px auto 0; }
  .about-guide-image { width: 120px; margin: 0 auto; }
}`;
}

function createHomePage(logs) {
  const sorted = [...logs].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const latest = sorted.slice(0, 20);
  const archived = sorted.slice(20);
  const latestWithImage = sorted.find((log) => log.coverImage);
  const ogImage = latestWithImage
    ? `${siteUrl}/daily/${latestWithImage.dateKey}/images/${encodeURIComponent(latestWithImage.coverImage)}`
    : siteOgImageUrl;
  const year = sorted[0]?.date.slice(0, 4) || new Date().getFullYear();
  const logContent = sorted.length
    ? `<div class="daily-log-subheading">LATEST</div>
    <div class="daily-log-grid" id="daily-log-latest">${latest.map(createDailyLogCard).join("\n")}</div>
    <section class="daily-log-archive" id="daily-log-archive" aria-labelledby="daily-log-archive-title"${archived.length ? "" : " hidden"}>
      <div class="daily-log-archive-heading" id="daily-log-archive-title">過去の学習記録</div>
      <div id="daily-log-years">${groupArchive(archived)}</div>
    </section>`
    : `<p class="daily-log-empty">学習記録はまだありません。</p>`;
  return `<!DOCTYPE html>
<html lang="ja">
<head>
${documentHead({ title: "数学学習記録｜手書きノートと学習メモ｜ひたすら数学", description: "高校数学を学び直した日々の手書きノートと学習メモ。日付・年月・数学の教科と章から、これまでの学習記録を読むことができます。", url: `${siteUrl}/study-log.html`, image: ogImage })}
<style>${baseStyles()}\n${homeStyles()}</style>
</head>
<body>
${someCloudsLink()}
<header><div class="header-inner">
  <div class="header-title">MATH STUDY LOG</div>
  <h1 class="header-date">数学学習記録</h1>
  <div class="header-guide-wrap"><span class="header-guide-copy">クーモとまなぶ</span><img class="header-guide" src="./images/kuumo/s1.png" alt="案内キャラクター クーモ"></div>
</div></header>
<main>
  <p style="margin-bottom:24px"><a href="./">ひたすら数学 トップへ</a>　<a href="./shop/">自作数学教材</a>　<a href="./feed.xml">RSS</a></p>
  <section class="daily-log-section" aria-labelledby="daily-log-title">
    <div class="daily-log-heading"><div class="daily-log-kicker">LEARNING LOG</div><h2 id="daily-log-title">学習記録</h2></div>
    ${logContent}
  </section>
  ${createCategoryIndex(sorted)}
  ${retainedDailyKeys(logs).length ? `<section class="category-index" aria-label="以前の学習記録"><h2 class="daily-log-kicker">以前の学習記録</h2>${retainedDailyKeys(logs).map((key) => `<p><a href="./daily/${key}/">${key.slice(0, 4)}.${key.slice(4, 6)}.${key.slice(6)}</a></p>`).join("")}</section>` : ""}
  <div class="guide-divider" aria-hidden="true"><img class="divider-guide" src="./images/kuumo/s2.png" alt=""></div>
  <section class="about-section">
    <div class="about-kicker">MY GOAL</div>
    <h2 class="about-title">64歳から、数学を学びなおしたい</h2>
    <p class="about-text">数学をひとつずつ学び直しながら、<br>毎日の勉強を、紙の記録として残しています。<br><br>たくさん進む日も、少しだけの日も。<br>5年かけて、少しずつ積み上げていきます。</p>
  </section>
  <div class="section-divider"></div>
  <section class="about-section about-with-guide">
    <div class="about-kicker">ABOUT THIS STUDY</div>
    <h2 class="about-title">このサイトについて</h2>
    <div class="about-start">STARTED AUGUST 2026</div>
    <p class="about-text">その日に勉強したノートや答案を、写真と短い記録で残しています。<br><br>見に来てくださって、ありがとうございます。<br>ここを見たあと、ほんの少しでも「自分もやろうかな」と思ってもらえたらうれしいです。<br><br>クーモと一緒に、今日も少しずつ。</p>
    <figure class="about-guide"><img class="about-guide-image" src="./images/kuumo/s3.png" alt="" aria-hidden="true" loading="lazy"><figcaption class="about-guide-caption">some clouds からちぎれて生まれた、学びの案内役クーモ。</figcaption></figure>
  </section>
</main>
<footer>Math Study Log © ${year}</footer>
${sorted.length ? homepageScript() : ""}
</body>
</html>
`;
}

function mathJaxTags() {
  return `<script>window.MathJax = { tex: { inlineMath: [['$', '$'], ['\\\\(', '\\\\)']] } };</script>
<script defer src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"></script>`;
}

function dailyStyles() {
  return `.record-main { width: min(860px, calc(100% - 48px)); }
.page-head { margin-bottom: 26px; padding-bottom: 18px; border-bottom: 1px solid var(--line); }
.page-head h1 { margin-top: 4px; font-size: 25px; line-height: 1.5; }
.page-head .log-category { display: block; margin-top: 8px; color: var(--ink-soft); font-size: 12px; font-weight: 400; line-height: 1.7; }
.page-actions { margin-bottom: 14px; }
.text-link { color: var(--accent); font-size: 12px; text-decoration-color: var(--line); text-underline-offset: 3px; }
.daily-entry { width: min(760px, 100%); margin: 0 auto; }
.daily-sheets { display: grid; gap: 30px; }
.daily-sheet-label { margin-bottom: 7px; color: var(--ink-soft); font: 600 10px/1.5 "JetBrains Mono", monospace; letter-spacing: .08em; }
.daily-sheet-link { display: block; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); }
.daily-sheet-link:hover, .daily-sheet-link:focus-visible { border-color: var(--accent); }
.daily-sheet-image { display: block; width: 100%; height: auto; border-radius: 7px; }
.daily-no-images { padding: 28px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--ink-soft); font-size: 13px; text-align: center; }
.study-details { display: grid; grid-template-columns: 6em minmax(0, 1fr); gap: 8px 16px; margin: 28px 0 0; padding: 18px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); font-size: 14px; }
.study-details dt { color: var(--ink-soft); }
.study-details dd { min-width: 0; margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.daily-markdown { margin-top: 38px; padding-top: 26px; border-top: 1px solid var(--line); }
.daily-markdown-heading { margin-bottom: 18px; color: var(--accent); font: 600 11px/1.5 "JetBrains Mono", monospace; letter-spacing: .1em; }
.daily-markdown-content { font-size: 15px; line-height: 1.9; }
.daily-markdown-content > *:first-child { margin-top: 0; }
.daily-markdown-content h1, .daily-markdown-content h2, .daily-markdown-content h3 { margin: 30px 0 12px; line-height: 1.55; }
.daily-markdown-content .markdown-heading-original-1 { font-size: 21px; } .daily-markdown-content .markdown-heading-original-2 { font-size: 18px; } .daily-markdown-content .markdown-heading-original-3 { font-size: 16px; }
.daily-markdown-content p, .daily-markdown-content ul, .daily-markdown-content ol, .daily-markdown-content blockquote, .daily-markdown-content pre, .daily-markdown-content table { margin: 0 0 18px; }
.daily-markdown-content ul, .daily-markdown-content ol { max-width: 100%; margin: .75rem 0 .75rem 1.5rem; padding-left: 1rem; }
.daily-markdown-content li { margin: .35rem 0; line-height: 1.8; overflow-wrap: anywhere; }
.daily-markdown-content blockquote { padding: 9px 14px; border-left: 3px solid var(--line); color: var(--ink-soft); }
.daily-markdown-content pre { max-width: 100%; padding: 13px 14px; overflow-x: auto; border: 1px solid var(--line); border-radius: 7px; background: var(--panel); }
.daily-markdown-content code { font-family: "JetBrains Mono", monospace; }
.daily-markdown-content table { display: block; width: max-content; max-width: 100%; overflow-x: auto; border-collapse: collapse; }
.daily-markdown-content th, .daily-markdown-content td { padding: 7px 9px; border: 1px solid var(--line); text-align: left; }
.daily-markdown-content a { color: var(--accent); }
.day-navigation { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 32px; padding-top: 18px; border-top: 1px solid var(--line); }
.day-navigation > :last-child { text-align: right; }
@media (max-width: 600px) { .record-main { width: calc(100% - 24px); } .page-head h1 { font-size: 22px; } .daily-sheets { gap: 24px; } .daily-markdown { margin-top: 30px; padding-top: 22px; } .daily-markdown-content { font-size: 14px; } }`;
}

function createStudyDetails(log) {
  const rows = [
    ["教材", log.material],
    ["範囲", log.scope],
    ["問題数", log.problemCount == null ? null : `${log.problemCount}問`],
    ["用紙枚数", log.paperCount == null ? null : `${log.paperCount}枚`],
    ["苦戦度", log.difficulty],
    ["喜び度", log.joy]
  ].filter(([, value]) => value != null && value !== "");
  return rows.length
    ? `<dl class="study-details" aria-label="学習内容">${rows.map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`).join("")}</dl>`
    : "";
}

function createDailyPage(log, index, logs, categoryView) {
  const previous = index > 0 ? logs[index - 1] : null;
  const next = index < logs.length - 1 ? logs[index + 1] : null;
  const category = categoryView?.category ?? log.category;
  const photos = categoryView?.images ?? log.images;
  const coverImage = categoryView ? photos[0] : log.coverImage;
  const url = `${siteUrl}/daily/${log.dateKey}/${categoryView?.pageName ?? ""}`;
  const markdownSource = withoutFirstHeading(log.markdown);
  const noteHeading = /^##[ \t]+記録メモ[ \t]*\r?$/m.test(log.markdown) ? "記録メモ" : "STUDY NOTE";
  const note = markdownSource
    ? `<section class="daily-markdown" aria-labelledby="daily-markdown-heading"><h2 class="daily-markdown-heading" id="daily-markdown-heading">${noteHeading}</h2><div class="daily-markdown-content">${renderStudyNote(markdownSource)}</div></section>`
    : "";
  const context = [category, log.material, log.scope].filter(Boolean).join("・");
  const pageTitle = `${formatDotDate(log.date)} ${context ? `${context}｜` : ""}数学学習記録｜${siteName}`;
  const description = `${formatJapaneseDate(log.date)}の数学学習記録。${context ? `${context}。` : ""}${excerptFromMarkdown(log.markdown, 120) || `学習写真${photos.length}枚と、その日の学習内容を掲載しています。`}`;
  const canonical = `${siteUrl}/daily/${log.dateKey}/`;
  const coverUrl = coverImage ? `${siteUrl}/daily/${log.dateKey}/images/${encodeURIComponent(coverImage)}` : siteOgImageUrl;
  const images = photos.length
    ? photos.map((image, imageIndex) => `<figure class="daily-sheet">
  <figcaption class="daily-sheet-label">写真 ${imageIndex + 1} / ${photos.length}枚</figcaption>
  <a class="daily-sheet-link" href="./images/${encodeURIComponent(image)}" target="_blank" rel="noopener" aria-label="${escapeHtml(formatJapaneseDate(log.date))} 写真${imageIndex + 1}を原寸で開く">
    <img class="daily-sheet-image" src="./images/${encodeURIComponent(image)}" alt="${escapeAttribute(`${formatJapaneseDate(log.date)} ${category}${log.scope ? ` ${log.scope}` : ""}の学習ノート 写真${imageIndex + 1}`)}"${imageSizeAttributes(log, image)} loading="${imageIndex === 0 ? "eager" : "lazy"}" decoding="async">
  </a>
</figure>`).join("\n")
    : `<p class="daily-no-images">学習写真はありません。</p>`;
  const previousLink = previous ? `<a class="text-link" href="../${previous.dateKey}/">← ${formatDotDate(previous.date)}</a>` : `<span></span>`;
  const nextLink = next ? `<a class="text-link" href="../${next.dateKey}/">${formatDotDate(next.date)} →</a>` : `<span></span>`;
  const navigation = categoryView
    ? `<div class="day-navigation"><a class="text-link" href="./">この日の全写真を見る</a><span></span></div>`
    : `<nav class="day-navigation" aria-label="学習日を移動">${previousLink}${nextLink}</nav>`;
  return `<!DOCTYPE html>
<html lang="ja">
<head>
${documentHead({ title: pageTitle, description, url, canonical, image: coverUrl, extra: /\$|\\\(|\\\[/.test(markdownSource) ? mathJaxTags() : "" })}
<style>${baseStyles()}\n${dailyStyles()}</style>
</head>
<body>
${someCloudsLink()}
<header><div class="header-inner"><div class="header-title">MATH STUDY LOG</div><div class="header-date">数学学習記録</div><div class="header-guide-wrap"><span class="header-guide-copy">クーモとまなぶ</span><img class="header-guide" src="../../images/kuumo/s1.png" alt="案内キャラクター クーモ"></div></div></header>
<main class="record-main">
  <div class="page-actions"><a class="text-link" href="../../study-log.html">← 学習記録へ戻る</a>　<a class="text-link" href="../../">ひたすら数学 トップへ</a>　<a class="text-link" href="../../shop/">自作数学教材</a></div>
  <div class="page-head"><div class="page-kicker">LEARNING LOG</div><h1>${formatDotDate(log.date)}</h1><p class="log-category">${escapeHtml(category)}</p></div>
  <article class="daily-entry">
    <section class="daily-sheets" aria-label="${escapeHtml(formatJapaneseDate(log.date))}の学習写真">${images}</section>
    ${createStudyDetails(log)}
    ${note}
    ${navigation}
  </article>
</main>
<footer>Math Study Log © ${log.date.slice(0, 4)}</footer>
</body>
</html>
`;
}

function cleanPublicOutput() {
  fs.mkdirSync(publicDir, { recursive: true });
  const preserved = new Set(["assets", "images", "daily", "og-image.png", "CNAME", ".nojekyll"]);
  for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
    if (!preserved.has(entry.name) && !/^google.*\.html$/.test(entry.name)) fs.rmSync(path.join(publicDir, entry.name), { recursive: true, force: true });
  }
  fs.mkdirSync(dailyOutputDir, { recursive: true });
  fs.writeFileSync(path.join(dailyOutputDir, ".gitkeep"), "", "utf8");
}

function retainedDailyKeys(logs) {
  const generated = new Set(logs.map((log) => log.dateKey));
  return fs.readdirSync(dailyOutputDir).filter((key) =>
    /^\d{8}$/.test(key) && !generated.has(key) &&
    fs.existsSync(path.join(dailyOutputDir, key, "index.html"))
  ).sort().reverse();
}

function writeSitemap(logs) {
  const dailyKeys = [...logs.map((log) => log.dateKey), ...retainedDailyKeys(logs)];
  const common = ["scripts/build.js", "scripts/seo.js"];
  const records = new Map(logs.map((log) => [log.dateKey, log]));
  const entries = [
    { url: `${siteUrl}/`, paths: [...common, "scripts/site-pages.js"] },
    { url: `${siteUrl}/study-log.html`, paths: [...common, "scripts/load-logs.js", "logs"] },
    { url: `${siteUrl}/shop/`, paths: [...common, "scripts/site-pages.js", "scripts/shop-products.html", "public/assets/products"] },
    ...dailyKeys.map((key) => ({ url: `${siteUrl}/daily/${key}/`, paths: records.has(key) ? [...common, "scripts/load-logs.js", path.relative(rootDir, records.get(key).sourceDir)] : [`public/daily/${key}`] }))
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(({ url, paths }) => { const modified = lastModified(rootDir, paths); return `  <url>\n    <loc>${escapeHtml(url)}</loc>${modified ? `\n    <lastmod>${modified}</lastmod>` : ""}\n  </url>`; }).join("\n")}
</urlset>
`;
  fs.writeFileSync(path.join(publicDir, "sitemap.xml"), xml, "utf8");
}

function writeRss(logs) {
  const sorted = [...logs].sort((a, b) => b.dateKey.localeCompare(a.dateKey)).slice(0, 30);
  const modified = lastModified(rootDir, ["logs", "scripts/build.js", "scripts/seo.js"]);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${siteName}｜数学学習記録</title><link>${siteUrl}/study-log.html</link>
<description>${escapeHtml(defaultDescription)}</description><language>ja</language>
<atom:link href="${siteUrl}/feed.xml" rel="self" type="application/rss+xml"/>
${modified ? `<lastBuildDate>${new Date(modified).toUTCString()}</lastBuildDate>` : ""}
${sorted.map((log) => `<item><title>${escapeHtml(`${formatDotDate(log.date)} ${log.category}の学習記録`)}</title><link>${siteUrl}/daily/${log.dateKey}/</link><guid isPermaLink="true">${siteUrl}/daily/${log.dateKey}/</guid><pubDate>${new Date(`${log.date}T00:00:00+09:00`).toUTCString()}</pubDate><description>${escapeHtml(excerptFromMarkdown(log.markdown) || `${formatJapaneseDate(log.date)}の${log.category}の学習記録。学習写真${log.pageCount}枚。`)}</description></item>`).join("\n")}
</channel></rss>\n`;
  fs.writeFileSync(path.join(publicDir, "feed.xml"), xml, "utf8");
}

function build() {
  const logs = loadLogs(logsDir);
  for (const log of logs) log.imageSizes = Object.fromEntries(log.images.map((name) => [name, webpSize(path.join(log.sourceDir, name))]));
  cleanPublicOutput();
  for (const [index, log] of logs.entries()) {
    const outputDir = path.join(dailyOutputDir, log.dateKey);
    const outputImagesDir = path.join(outputDir, "images");
    fs.mkdirSync(outputDir, { recursive: true });
    if (log.images.length > 0) {
      fs.mkdirSync(outputImagesDir, { recursive: true });
      for (const image of log.images) fs.copyFileSync(path.join(log.sourceDir, image), path.join(outputImagesDir, image));
    }
    fs.writeFileSync(path.join(outputDir, "index.html"), createDailyPage(log, index, logs), "utf8");
    for (const [categoryIndex, category] of log.categories.entries()) {
      const pageName = categoryPageName(log, categoryIndex);
      if (pageName) {
        const page = createDailyPage(log, index, logs, { ...category, pageName });
        fs.writeFileSync(path.join(outputDir, pageName), page, "utf8");
      }
    }
  }
  fs.writeFileSync(path.join(publicDir, "study-log.html"), createHomePage(logs), "utf8");
  fs.writeFileSync(path.join(publicDir, "index.html"), createLandingPage({ documentHead, siteUrl }), "utf8");
  fs.mkdirSync(path.join(publicDir, "shop"), { recursive: true });
  fs.writeFileSync(path.join(publicDir, "shop/index.html"), createShopPage({ documentHead, siteUrl }), "utf8");
  writeSitemap(logs);
  writeRss(logs);
  fs.writeFileSync(path.join(publicDir, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`, "utf8");
  console.log("Math Study Log build complete.");
  console.log(`Daily logs : ${logs.length}`);
}

build();
