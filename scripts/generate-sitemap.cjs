#!/usr/bin/env node
// Rebuild the public GitHub Pages sitemap from the live forum API.
// Intentionally excludes member-specific inbox, login state, profiles and private routes.
const fs = require("node:fs/promises");

const BASE = "https://yjs-world.net";
const API = "https://api.yjs-world.net/api/threads";
const STATIC = ["/", "/forums.html", "/members.html"];
const ID_RE = /^[a-f0-9]{24}$/i;
const MAX_URLS = 49000;
const escapeXml = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");

async function main() {
    const response = await fetch(API, {headers:{"Accept":"application/json"},signal:AbortSignal.timeout(25000)});
    if (!response.ok) throw new Error("Forum API returned HTTP " + response.status);
    const body = await response.json();
    const threads = Array.isArray(body) ? body : body?.threads;
    if (!Array.isArray(threads)) throw new Error("Unexpected forum listing; keeping old sitemap.");

    const urls = STATIC.map(path => ({loc: BASE + path}));
    const seen = new Set();
    for (const thread of threads) {
        if (!thread || thread.deleted || !ID_RE.test(thread._id || "")) continue;
        const id = thread._id.toLowerCase();
        if (seen.has(id)) continue;
        seen.add(id);
        const item = {loc: BASE + "/thread.html?id=" + id};
        const modified = thread.lastActivity || thread.created;
        if (modified && !Number.isNaN(Date.parse(modified))) {
            item.lastmod = new Date(modified).toISOString();
        }
        urls.push(item);
        if (urls.length >= MAX_URLS) break;
    }

    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls.map(item => '  <url><loc>' + escapeXml(item.loc) + '</loc>' +
            (item.lastmod ? '<lastmod>' + item.lastmod + '</lastmod>' : '') + '</url>').join('\n') +
        '\n</urlset>\n';
    await fs.writeFile("sitemap.xml", xml, "utf8");
    console.log("Wrote sitemap.xml with " + urls.length + " public URLs (" + seen.size + " forum threads).");
}
main().catch(error => {console.error("Sitemap refresh failed:", error.message);process.exitCode = 1;});
