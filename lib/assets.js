'use strict';
// Static assets bundled into the server function (CSS, browser JS, favicon, artwork).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const CLIENT_JS = fs.readFileSync(path.join(__dirname, 'app.client.js'), 'utf8');

// Artwork in lib/art: SVG scenery/textures plus the game images (webp/png/jpg).
const ART_DIR = path.join(__dirname, 'art');
const ART_TYPES = { svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' };
const ART = {};
for (const name of fs.readdirSync(ART_DIR)) {
  const m = /^[a-z0-9-]+\.(svg|webp|png|jpg)$/.exec(name);
  if (m) ART[name] = { type: ART_TYPES[m[1]], data: fs.readFileSync(path.join(ART_DIR, name)) };
}

// Version tag for artwork so browsers fetch new images after an update.
const ART_VERSION = crypto.createHash('sha256').update(Buffer.concat(Object.values(ART).map((a) => a.data))).digest('hex').slice(0, 10);
const artUrl = (name) => `/static/art/${name}?v=${ART_VERSION}`;
const CSS = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8')
  .replace(/\/static\/art\/([a-z0-9-]+\.(?:svg|webp|png|jpg))/g, (_, n) => artUrl(n));

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset="1" stop-color="#b8862f"/></linearGradient></defs>
<circle cx="60" cy="60" r="54" fill="#5a1116" stroke="url(#a)" stroke-width="8"/>
<path d="M60 16 L68 52 L60 102 L52 52 Z" fill="url(#a)"/><path d="M34 48 H86 L81 56 H39 Z" fill="url(#a)"/></svg>`;

const ASSET_VERSION = crypto.createHash('sha256')
  .update(CSS + CLIENT_JS).digest('hex').slice(0, 10);

module.exports = { CSS, CLIENT_JS, FAVICON, ART, ASSET_VERSION, artUrl };
