#!/usr/bin/env node
/**
 * Unpacks the Claude Design export in docs/design/exports/ into plain HTML
 * screens in docs/design/screens/: one script-free file per screen, an
 * index.html and a README.md. Uses Node's built-in modules only.
 *
 *   node scripts/unpack-design.mjs
 *
 * Re-running replaces everything the script wrote before (the .html files,
 * README.md and assets/ in docs/design/screens/). Other files there are kept.
 *
 * Export format
 * -------------
 * Each export file is a bundle with JSON in <script type="__bundler/..."> blocks:
 *   manifest    id -> { mime, compressed, data }; data is base64, gzipped when
 *               compressed is true.
 *   template    the page HTML as a JSON string. Assets are referenced by id.
 *   page_order  the ids of the screens, in canvas order (portal files only).
 * In a portal file every text/html manifest entry is one screen, itself a
 * bundle of the same kind, and the outer template is a board of iframes whose
 * titles label the screens. The "... Screen index.html" file has no screens:
 * its template is a table of every screen that links to files like
 * FeesGroups.dc.html.
 *
 * What the runtime would have done
 * --------------------------------
 * A screen's template is already rendered, but it is stored in the form the
 * design runtime reads, which escapes markup the HTML parser would otherwise
 * rewrite. With the scripts gone, this script undoes those escapes itself:
 *   <sc-raw-table>, <sc-raw-tr>, <sc-raw-select>, ...  ->  <table>, <tr>, <select>
 *   sc-camel-view-box="..."                            ->  viewBox="..."
 *   <helmet>...</helmet> (the screen's CSS)            ->  moved into <head>
 *   <x-dc>                                             ->  <div id="dc-root">
 */

import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const EXPORTS_DIR = join(ROOT, "docs/design/exports");
const SCREENS_DIR = join(ROOT, "docs/design/screens");
const ASSETS_DIR = join(SCREENS_DIR, "assets");
const FONTS_DIR = join(ROOT, "docs/design/system/fonts");
const LOGOS_DIR = join(ROOT, "docs/design/system/assets/Logos");
const FONTS_URL = "../system/fonts/";
const INDEX_SUFFIX = "Screen index.html";
const MAX_LINE = 1000;

// ---------------------------------------------------------------- bundles

function readBlock(html, type, where, { optional = false } = {}) {
  const match = html.match(
    new RegExp(`<script type="__bundler/${type}">([\\s\\S]*?)</script>`),
  );
  if (!match) {
    if (optional) return null;
    throw new Error(`${where}: no <script type="__bundler/${type}"> block`);
  }
  return JSON.parse(match[1]);
}

function decodeEntry(entry) {
  const bytes = Buffer.from(entry.data, "base64");
  return entry.compressed ? gunzipSync(bytes) : bytes;
}

function readBundle(html, where) {
  return {
    manifest: readBlock(html, "manifest", where),
    template: readBlock(html, "template", where),
    pageOrder: readBlock(html, "page_order", where, { optional: true }) ?? [],
  };
}

// ---------------------------------------------------------------- text helpers

function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function textOf(html) {
  return decodeEntities(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function kebabCase(s) {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function attr(tag, name) {
  const match = tag.match(
    new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"),
  );
  return match ? decodeEntities(match[1] ?? match[2]) : null;
}

// ---------------------------------------------------------------- tokenizer

// A start or end tag, aware of quoted attribute values that may hold '>'.
const TAG_RE = /<\/?([a-zA-Z][^\s/>]*)(?:[^>"']|"[^"]*"|'[^']*')*>/y;
// Elements whose content is not markup, or where whitespace is content.
const RAW_TEXT = new Set(["style", "script", "textarea", "title", "pre"]);

function tokenize(html) {
  const lower = html.toLowerCase();
  const tokens = [];
  let i = 0;
  while (i < html.length) {
    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i + 4);
      const j = end === -1 ? html.length : end + 3;
      tokens.push({ type: "comment", value: html.slice(i, j) });
      i = j;
      continue;
    }
    if (html.startsWith("<!", i)) {
      const j = html.indexOf(">", i) + 1 || html.length;
      tokens.push({ type: "doctype", value: html.slice(i, j) });
      i = j;
      continue;
    }
    if (html[i] === "<") {
      TAG_RE.lastIndex = i;
      const match = TAG_RE.exec(html);
      if (match) {
        const name = match[1].toLowerCase();
        const closing = match[0][1] === "/";
        tokens.push({ type: "tag", value: match[0], name, closing });
        i += match[0].length;
        if (!closing && RAW_TEXT.has(name)) {
          let end = lower.indexOf(`</${name}`, i);
          if (end === -1) end = html.length;
          if (end > i)
            tokens.push({ type: "raw", value: html.slice(i, end), name });
          i = end;
        }
        continue;
      }
    }
    let j = html.indexOf("<", i + 1);
    if (j === -1) j = html.length;
    tokens.push({ type: "text", value: html.slice(i, j) });
    i = j;
  }
  return tokens;
}

/** Rewrites each start/end tag with fn, leaving text and raw content alone. */
function mapTags(html, fn) {
  return tokenize(html)
    .map((t) => (t.type === "tag" ? fn(t.value, t) : t.value))
    .join("");
}

// ---------------------------------------------------------------- formatting

/**
 * Puts a line break between tags that touch, and breaks CSS after each
 * '{', ';' and '}', so that no line is very long.
 */
function formatHtml(html) {
  let out = "";
  let prev = null;
  for (const token of tokenize(html)) {
    const isMarkup =
      token.type === "tag" ||
      token.type === "comment" ||
      token.type === "doctype";
    const prevIsMarkup =
      prev &&
      (prev.type === "tag" ||
        prev.type === "comment" ||
        prev.type === "doctype");
    if (isMarkup && prevIsMarkup) out += "\n";
    out +=
      token.type === "raw" && token.name === "style"
        ? formatCss(token.value)
        : token.value;
    prev = token;
  }
  return out.trimEnd() + "\n";
}

function formatCss(css) {
  let out = "";
  let i = 0;
  const atLineStart = () => /(^|\n)[ \t]*$/.test(out.slice(-200));
  while (i < css.length) {
    const c = css[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c && css[j] !== "\n")
        j += css[j] === "\\" ? 2 : 1;
      out += css.slice(i, j + 1);
      i = j + 1;
    } else if (css.startsWith("/*", i)) {
      const end = css.indexOf("*/", i + 2);
      const j = end === -1 ? css.length : end + 2;
      out += css.slice(i, j);
      i = j;
    } else if (/^url\(\s*[^\s"')]/i.test(css.slice(i, i + 6))) {
      // Unquoted url(...) may hold ';' (data: URLs): copy it whole.
      const j = css.indexOf(")", i);
      const end = j === -1 ? css.length : j + 1;
      out += css.slice(i, end);
      i = end;
    } else if (c === "{" || c === ";" || c === "}") {
      if (c === "}" && !atLineStart()) out += "\n";
      out += c;
      if (css[i + 1] !== "\n") out += "\n";
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

// ---------------------------------------------------------------- assets

class AssetStore {
  constructor() {
    this.byHash = new Map(); // sha256 -> { name, bytes }
    this.knownNames = new Map(); // sha256 -> file name of an identical design-system logo
    if (existsSync(LOGOS_DIR)) {
      for (const file of readdirSync(LOGOS_DIR)) {
        this.knownNames.set(sha256(readFileSync(join(LOGOS_DIR, file))), file);
      }
    }
  }

  /** Stores the bytes once, by content, and returns the asset's file name. */
  add(bytes, mime) {
    const hash = sha256(bytes);
    let asset = this.byHash.get(hash);
    if (!asset) {
      const name =
        this.knownNames.get(hash) ??
        `image-${hash.slice(0, 12)}${extensionFor(mime)}`;
      asset = { name, bytes };
      this.byHash.set(hash, asset);
    }
    return asset.name;
  }
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function extensionFor(mime) {
  const known = {
    "image/svg+xml": ".svg",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
    "image/avif": ".avif",
  };
  return (
    known[mime] ??
    `.${mime
      .split("/")
      .pop()
      .replace(/[^a-z0-9]/gi, "")}`
  );
}

// ---------------------------------------------------------------- screens

/** Turns a rendered template into a static page: no scripts, assets by path. */
function toStaticHtml(template, manifest, where, assets, fontsUsed) {
  let html = template.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "");

  html = html.replace(
    /(<\/?)sc-raw-(caption|select|table|tbody|td|tfoot|th|thead|tr)(?=[\s/>])/gi,
    "$1$2",
  );
  html = mapTags(html, (tag) =>
    tag.replace(
      /(\s)sc-camel-([a-z0-9-]+)(?=[\s=/>])/g,
      (_, space, name) =>
        space + name.replace(/-([a-z])/g, (__, ch) => ch.toUpperCase()),
    ),
  );

  const headExtra = [];
  html = html.replace(
    /<helmet\b[^>]*>([\s\S]*?)<\/helmet\s*>/gi,
    (_, inner) => {
      headExtra.push(inner.trim());
      return "";
    },
  );
  if (headExtra.length) {
    if (!/<\/head>/i.test(html))
      throw new Error(`${where}: no </head> to move the <helmet> styles into`);
    html = html.replace(/<\/head>/i, () => `${headExtra.join("\n")}\n</head>`);
  }
  html = html
    .replace(/<x-dc\b[^>]*>/gi, '<div id="dc-root">')
    .replace(/<\/x-dc\s*>/gi, "</div>");

  for (const [id, entry] of Object.entries(manifest)) {
    if (/javascript|ecmascript/.test(entry.mime) || !html.includes(id))
      continue;
    if (entry.mime === "text/html")
      throw new Error(`${where}: unexpected nested page ${id}`);
    const name = assets.add(decodeEntry(entry), entry.mime);
    html = html.split(id).join(`assets/${name}`);
  }

  html = html.replace(/url\((["']?)([^"')]*)\1\)/g, (whole, quote, url) => {
    const font = url.match(/(?:^|\/)fonts\/([^/]+\.(?:woff2?|ttf|otf))$/i);
    if (!font) return whole;
    fontsUsed.add(font[1]);
    return `url(${quote}${FONTS_URL}${font[1]}${quote})`;
  });

  return formatHtml(html);
}

function readPortal(file) {
  const where = file;
  const { manifest, template, pageOrder } = readBundle(
    readFileSync(join(EXPORTS_DIR, file), "utf8"),
    where,
  );

  const boards = new Map(); // screen id -> board label on the canvas
  for (const [iframe] of template.matchAll(/<iframe\b[^>]*>/gi)) {
    const id = (attr(iframe, "src") ?? "").split("#")[1];
    if (id) boards.set(id, attr(iframe, "title"));
  }

  const htmlIds = Object.keys(manifest).filter(
    (id) => manifest[id].mime === "text/html",
  );
  const ids = pageOrder.length ? pageOrder : htmlIds;
  if (
    ids.length !== htmlIds.length ||
    !htmlIds.every((id) => ids.includes(id))
  ) {
    throw new Error(
      `${where}: page_order does not list the same screens as the manifest`,
    );
  }

  return ids.map((id) => {
    const screenWhere = `${file} > ${id}`;
    const bundle = readBundle(
      decodeEntry(manifest[id]).toString("utf8"),
      screenWhere,
    );
    const title = bundle.template.match(/<title>([\s\S]*?)<\/title>/i)?.[1];
    if (!title) throw new Error(`${screenWhere}: no <title>`);
    return {
      exportFile: file,
      id,
      title: decodeEntities(title).trim(),
      board: boards.get(id) ?? null,
      bundle,
    };
  });
}

// ---------------------------------------------------------------- the index

/** Reads every table in the index whose rows link to .dc.html files. */
function readIndexRows(html) {
  const rows = [];
  const legend = [];
  for (const [table] of html.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const head = table.match(/<thead\b[\s\S]*?<\/thead>/i)?.[0] ?? "";
    const columns = [...head.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(
      (m) => textOf(m[1]).toLowerCase(),
    );
    const body = table.match(/<tbody\b[\s\S]*?<\/tbody>/i)?.[0] ?? "";
    for (const [, row] of body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [...row.matchAll(/<(td|th)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(
        (m) => m[2],
      );
      const cell = (name) => {
        const i = columns.indexOf(name);
        return i === -1 || i >= cells.length ? "" : textOf(cells[i]);
      };
      const link = row.match(
        /<a\b[^>]*href="([^"]+\.dc\.html)"[^>]*>([\s\S]*?)<\/a>/i,
      );
      if (link) {
        rows.push({
          href: link[1],
          name: textOf(link[2]),
          portal: cell("portal"),
          route: cell("route"),
          pattern: cell("pattern"),
        });
      } else if (columns.includes("code") && columns.includes("pattern")) {
        legend.push({
          code: cell("code"),
          pattern: cell("pattern"),
          description: cell("what it is"),
        });
      }
    }
  }
  return { rows, legend };
}

const normalize = (s) =>
  decodeEntities(s ?? "")
    .replace(/\s+·\s+/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
const words = (s) => new Set(normalize(s).match(/[a-z0-9]+/g) ?? []);

/**
 * Pairs each index row with its screen. A row's link text is usually the
 * screen's <title>; when it is not, it matches the screen's board label, or
 * failing that, its words are found in exactly one remaining screen's title
 * or board label.
 */
function matchRowsToScreens(rows, screens) {
  const unclaimed = new Set(screens);
  const notes = [];
  const pending = [...rows];

  const pass = (how, find) => {
    for (const row of [...pending]) {
      const found = [...unclaimed].filter((s) => find(row, s));
      if (found.length !== 1) continue;
      row.screen = found[0];
      unclaimed.delete(found[0]);
      pending.splice(pending.indexOf(row), 1);
      if (how) notes.push(`  "${row.name}" -> "${found[0].title}" (${how})`);
    }
  };
  pass(null, (row, s) => normalize(row.name) === normalize(s.title));
  pass("board label", (row, s) => normalize(row.name) === normalize(s.board));
  pass("words in title or board label", (row, s) => {
    const have = new Set([...words(s.title), ...words(s.board)]);
    return [...words(row.name)].every((w) => have.has(w));
  });

  if (pending.length || unclaimed.size) {
    throw new Error(
      [
        "Could not pair every Screen index row with a screen.",
        ...pending.map((r) => `  row with no screen: "${r.name}" (${r.href})`),
        ...[...unclaimed].map(
          (s) => `  screen with no row: "${s.title}" (${s.exportFile})`,
        ),
      ].join("\n"),
    );
  }
  return notes;
}

// ---------------------------------------------------------------- README

function readme(rows, legend) {
  const cell = (s) => s.replace(/\|/g, "\\|");
  const patternName = new Map(legend.map((p) => [p.code, p.pattern]));
  const lines = [
    "# Sunrise School screens",
    "",
    `Static copies of the ${rows.length} screens in the Sunrise School design, one HTML file per screen.`,
    "Open any of them in a browser: they have no scripts. [index.html](index.html) is the Screen index, linking to every screen.",
    "",
    "Fonts load from `../system/fonts/` and images from `assets/`.",
    "",
    "Generated by `node scripts/unpack-design.mjs` from the export in `docs/design/exports/`.",
    "Do not edit these files by hand: export again and re-run the script.",
    "",
    "| Name | File | Portal | Route | Pattern |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map((r) => {
      // "P1" -> "P1 Inline CRUD", but "State" stays "State", not "State State".
      const name = patternName.get(r.pattern) ?? "";
      const pattern = name.toLowerCase().includes(r.pattern.toLowerCase())
        ? r.pattern
        : `${r.pattern} ${name}`.trim();
      return `| ${cell(r.screen.title)} | [${r.screen.file}](${r.screen.file}) | ${cell(r.portal)} | \`${r.route}\` | ${cell(pattern)} |`;
    }),
  ];
  if (legend.length) {
    lines.push(
      "",
      "## Patterns",
      "",
      "| Code | Pattern | What it is |",
      "| --- | --- | --- |",
    );
    lines.push(
      ...legend.map(
        (p) =>
          `| ${cell(p.code)} | ${cell(p.pattern)} | ${cell(p.description)} |`,
      ),
    );
  }
  return lines.join("\n") + "\n";
}

// ---------------------------------------------------------------- checks

function check(written, rows, screens) {
  const problems = [];
  if (screens.length !== rows.length) {
    problems.push(
      `${screens.length} screens unpacked, but the Screen index has ${rows.length} rows`,
    );
  }
  for (const [file, html] of written) {
    if (/<script\b/i.test(html)) problems.push(`${file}: still has a <script>`);
    if (/sc-raw-|sc-camel-|<x-dc\b|<helmet\b/i.test(html))
      problems.push(`${file}: still has runtime-only markup`);
    for (const [, url] of html.matchAll(/\s(?:src|href)="([^"#?]+)"/g)) {
      if (
        /^[a-z]+:|^\/|^\/\//i.test(url) ||
        !/\.(html|svg|png|jpe?g|gif|webp|avif)$/i.test(url)
      )
        continue;
      if (!existsSync(join(SCREENS_DIR, url)))
        problems.push(`${file}: points at missing file ${url}`);
    }
    for (const [, url] of html.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      if (/^(data:|https?:|#)/.test(url)) continue;
      if (!existsSync(join(SCREENS_DIR, url)))
        problems.push(`${file}: points at missing file ${url}`);
    }
    const longest = Math.max(...html.split("\n").map((line) => line.length));
    if (longest > MAX_LINE)
      problems.push(
        `${file}: has a line of ${longest} characters (limit ${MAX_LINE})`,
      );
  }
  const index = written.get("index.html");
  const links = [...index.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(
    (m) => m[1],
  );
  if (links.length !== rows.length)
    problems.push(
      `index.html has ${links.length} links for ${rows.length} rows`,
    );
  return problems;
}

// ---------------------------------------------------------------- main

function main() {
  const files = readdirSync(EXPORTS_DIR)
    .filter((f) => f.endsWith(".html"))
    .sort();
  const indexFile = files.find((f) => f.endsWith(INDEX_SUFFIX));
  if (!indexFile) throw new Error(`No "*${INDEX_SUFFIX}" in ${EXPORTS_DIR}`);
  const portalFiles = files.filter((f) => f !== indexFile);

  const assets = new AssetStore();
  const fontsUsed = new Set();

  const screens = portalFiles.flatMap(readPortal);
  const byFile = new Map();
  for (const screen of screens) {
    screen.file = `${kebabCase(screen.title)}.html`;
    if (screen.file === "index.html" || byFile.has(screen.file)) {
      throw new Error(
        `Two screens would both be saved as ${screen.file}: "${screen.title}"`,
      );
    }
    byFile.set(screen.file, screen);
    screen.html = toStaticHtml(
      screen.bundle.template,
      screen.bundle.manifest,
      `${screen.exportFile} > ${screen.title}`,
      assets,
      fontsUsed,
    );
  }

  const indexBundle = readBundle(
    readFileSync(join(EXPORTS_DIR, indexFile), "utf8"),
    indexFile,
  );
  let indexHtml = toStaticHtml(
    indexBundle.template,
    indexBundle.manifest,
    indexFile,
    assets,
    fontsUsed,
  );
  const { rows, legend } = readIndexRows(indexHtml);
  const notes = matchRowsToScreens(rows, screens);
  const target = new Map(rows.map((r) => [r.href, r.screen.file]));
  indexHtml = indexHtml.replace(
    /(<a\b[^>]*href=")([^"]+\.dc\.html)(")/g,
    (whole, before, href, after) =>
      target.has(href) ? before + target.get(href) + after : whole,
  );

  const missingFonts = [...fontsUsed].filter(
    (font) => !existsSync(join(FONTS_DIR, font)),
  );
  if (missingFonts.length)
    throw new Error(
      `Fonts not found in ${FONTS_DIR}: ${missingFonts.join(", ")}`,
    );

  // Everything is built: replace what an earlier run wrote, then write.
  mkdirSync(SCREENS_DIR, { recursive: true });
  for (const f of readdirSync(SCREENS_DIR)) {
    if (f.endsWith(".html") || f === "README.md") rmSync(join(SCREENS_DIR, f));
  }
  rmSync(ASSETS_DIR, { recursive: true, force: true });
  mkdirSync(ASSETS_DIR);

  const written = new Map();
  for (const { name, bytes } of assets.byHash.values())
    writeFileSync(join(ASSETS_DIR, name), bytes);
  for (const screen of screens) written.set(screen.file, screen.html);
  written.set("index.html", indexHtml);
  for (const [file, html] of written)
    writeFileSync(join(SCREENS_DIR, file), html);
  writeFileSync(join(SCREENS_DIR, "README.md"), readme(rows, legend));

  console.log(
    `Unpacked ${screens.length} screens from ${portalFiles.length} portal files into docs/design/screens/`,
  );
  for (const f of portalFiles)
    console.log(`  ${screens.filter((s) => s.exportFile === f).length}  ${f}`);
  console.log(
    `Saved ${assets.byHash.size} images in assets/: ${[...assets.byHash.values()].map((a) => a.name).join(", ")}`,
  );
  console.log(`Fonts point at ${FONTS_URL}: ${[...fontsUsed].join(", ")}`);
  console.log(`Wrote index.html (${rows.length} rows) and README.md`);
  if (notes.length)
    console.log(
      `Index rows whose link text is not the screen's <title>:\n${notes.join("\n")}`,
    );

  const problems = check(written, rows, screens);
  if (problems.length) {
    console.error(
      `\n${problems.length} problem(s):\n${problems.map((p) => `  ${p}`).join("\n")}`,
    );
    process.exitCode = 1;
  } else {
    console.log(
      `Checks passed: ${screens.length} screens = ${rows.length} index rows, every link and image resolves, no <script> left, longest line within ${MAX_LINE} characters.`,
    );
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
