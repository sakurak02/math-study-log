const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

function jsonLd(value) {
  return `<script type="application/ld+json">${JSON.stringify(value).replace(/</g, "\\u003c")}</script>`;
}

// Git history, rather than build time or filesystem mtime, survives CI checkouts.
const modifiedCache = new Map();
function lastModified(root, paths) {
  const key = JSON.stringify([root, ...paths]);
  if (!modifiedCache.has(key)) {
    let value = "";
    try {
      value = execFileSync("git", ["log", "-1", "--format=%cI", "--", ...paths], {
        cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"]
      }).trim();
    } catch { /* Archives and test fixtures may not contain Git history. */ }
    modifiedCache.set(key, /^\d{4}-\d{2}-\d{2}T/.test(value) ? value : "");
  }
  return modifiedCache.get(key);
}

// Read only WebP headers. No image conversion or new image dependency is needed.
function webpSize(file) {
  const fd = fs.openSync(file, "r");
  const bytes = Buffer.alloc(30);
  let count;
  try { count = fs.readSync(fd, bytes, 0, bytes.length, 0); }
  finally { fs.closeSync(fd); }
  if (count < 25 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") return null;
  const kind = bytes.toString("ascii", 12, 16);
  if (kind === "VP8X" && count >= 30) return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  if (kind === "VP8 " && count >= 30 && bytes.toString("hex", 23, 26) === "9d012a") return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  if (kind === "VP8L" && bytes[20] === 0x2f) {
    const value = bytes.readUInt32LE(21);
    return { width: (value & 0x3fff) + 1, height: ((value >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

module.exports = { jsonLd, lastModified, webpSize };
