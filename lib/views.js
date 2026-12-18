'use strict';
// HTML templates. Values inside html`` are escaped automatically, so user text
// can never inject HTML. Nested html`` results are inserted as-is.

const db = require('./db');
const { ASSET_VERSION, artUrl } = require('./assets');

const SITE_NAME = process.env.SITE_NAME || 'Talishman Private Server Vault';
const SITE_TAGLINE = process.env.SITE_TAGLINE || 'Discover private servers. Download free. Share your own.';
// Big hero title: first word on its own line, the rest underneath (e.g. "Talishman" / "Private Server Vault").
const NAME_MAIN = SITE_NAME.split(/\s+/)[0];
const NAME_REST = SITE_NAME.split(/\s+/).slice(1).join(' ');

class Raw { constructor(s) { this.s = s; } }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function render(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(render).join('');
  return esc(v);
}
function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += render(v) + strings[i + 1]; });
  return new Raw(out);
}

const GENRES = ['Action', 'Adventure', 'RPG', 'MMORPG', 'Strategy', 'Shooter', 'Racing', 'Sports', 'Puzzle', 'Simulation', 'Horror', 'Casual', 'Other'];
const PLATFORMS = ['Windows', 'macOS', 'Linux', 'Android', 'iOS', 'Web', 'Multi-platform'];
const STATUSES = {
  live: { label: 'Live', hint: 'The game is up and playable.' },
  maintenance: { label: 'Maintenance', hint: 'Temporarily down for updates or fixes.' },
  coming_soon: { label: 'Coming Soon', hint: 'Not released yet.' },
};
const REPORT_REASONS = ['Download link is broken', 'Virus or harmful file', 'Not the owner / copyright', 'Wrong or misleading info', 'Inappropriate content', 'Spam'];

const MESSAGES = {
  uploaded: 'Your game is now on the site. Share this page with your players!',
  reported: "Thanks. We'll review this game.",
  admin_saved: 'Saved.',
  admin_deleted: 'Game deleted.',
  admin_out: 'Logged out of admin.',
};

const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const dateOnly = (s) => {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

function statusBadge(status, cls = '') {
  const s = STATUSES[status] || STATUSES.live;
  return html`<span class="status status-${status} ${cls}"><i></i>${s.label}</span>`;
}

function emblem(size = 96) {
  return html`<svg class="emblem" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <linearGradient id="eg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".55" stop-color="#e8ba62"/><stop offset="1" stop-color="#8a6428"/></linearGradient>
      <radialGradient id="eg2" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#b3202a"/><stop offset="1" stop-color="#3b0a0e"/></radialGradient>
    </defs>
    <circle cx="60" cy="60" r="54" fill="url(#eg2)" stroke="url(#eg1)" stroke-width="4"/>
    <circle cx="60" cy="60" r="45" fill="none" stroke="url(#eg1)" stroke-width="1.2" stroke-dasharray="3 4"/>
    <path d="M60 18 L66 52 L60 98 L54 52 Z" fill="url(#eg1)"/>
    <path d="M38 50 H82 L78 56 H42 Z" fill="url(#eg1)"/>
    <circle cx="60" cy="40" r="5" fill="#16090b" stroke="url(#eg1)" stroke-width="2"/>
    <path d="M30 70 Q60 96 90 70" fill="none" stroke="url(#eg1)" stroke-width="2.5"/>
  </svg>`;
}

function thumb(game, cls = '') {
  if (game.thumbnail_path) {
    return html`<img class="thumb-img ${cls}" src="${db.publicUrl(game.thumbnail_path)}" alt="${game.title}" loading="lazy" decoding="async">`;
  }
  const initials = String(game.title).split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
  return html`<div class="thumb-img thumb-ph thumb-ph-${Number(game.id) % 6} ${cls}" role="img" aria-label="${game.title}"><span>${initials}</span></div>`;
}

function layout(ctx, { title, body, active = '', description, image, noindex = false }) {
  const s = ctx.stats;
  const flash = MESSAGES[ctx.msg];
  const pageTitle = title ? `${title} · ${SITE_NAME}` : `${SITE_NAME}: ${SITE_TAGLINE}`;
  const desc = description || `${SITE_NAME}: ${SITE_TAGLINE} Browse free games with live status and download in one click.`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#16090b">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(desc.slice(0, 300))}">
<meta property="og:site_name" content="${esc(SITE_NAME)}">
<meta property="og:title" content="${esc(title || SITE_NAME)}">
<meta property="og:description" content="${esc(desc.slice(0, 300))}">
<meta property="og:type" content="website">
${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ''}
${noindex ? '<meta name="robots" content="noindex, nofollow">' : ''}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700;900&family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/static/style.css?v=${ASSET_VERSION}">
<script src="/static/app.js?v=${ASSET_VERSION}" defer></script>
</head>
<body>
${render(html`
<header class="site-header">
  <div class="statbar">
    <a class="brand" href="/">${emblem(38)}<span><b>${NAME_MAIN}</b>${NAME_REST ? html`<small>${NAME_REST}</small>` : ''}</span></a>
    <div class="stats">${s ? html`
      <div class="stat"><span class="stat-ico">◆</span><div><small>Games</small><b>${fmt(s.games)}</b></div></div>
      <div class="stat"><span class="stat-ico stat-live">●</span><div><small>Live now</small><b>${fmt(s.live)}</b></div></div>
      <div class="stat"><span class="stat-ico">⬇</span><div><small>Downloads</small><b>${fmt(s.downloads)}</b></div></div>` : ''}
    </div>
    <a class="btn btn-gold btn-upload" href="/upload">⇪ Upload Game</a>
  </div>
  <nav class="mainnav">
    <a href="/" class="${active === 'home' ? 'on' : ''}">⌂ All Games</a>
    <a href="/?status=live" class="${active === 'live' ? 'on' : ''}">● Live Now</a>
    <a href="/upload" class="${active === 'upload' ? 'on' : ''}">⇪ Upload Game</a>
  </nav>
</header>
${flash ? html`<div class="flash" role="status">${flash}</div>` : ''}
<main>${body}</main>
<footer class="site-footer">
  <div class="footer-art" aria-hidden="true"></div>
  <div class="footer-inner">
    <div class="footer-col footer-about">
      <a class="brand" href="/">${emblem(44)}<span><b>${NAME_MAIN}</b>${NAME_REST ? html`<small>${NAME_REST}</small>` : ''}</span></a>
      <p>${SITE_TAGLINE}</p>
    </div>
    <div class="footer-col">
      <h4>Explore</h4>
      <a href="/">All games</a>
      <a href="/?status=live">Live servers</a>
      <a href="/?status=coming_soon">Coming soon</a>
      <a href="/upload">Upload your game</a>
    </div>
    <div class="footer-col">
      <h4>Stay safe</h4>
      <p>Games are shared by their own creators. Download links lead to the uploader's site, so only download from sources you trust. See a problem? Use “Report this game” on its page.</p>
    </div>
  </div>
  <div class="footer-bottom">© ${new Date().getFullYear()} ${SITE_NAME}</div>
</footer>`)}
</body>
</html>`;
}

function gameCard(g) {
  const sub = [g.version ? `v${g.version}` : '', g.size || ''].filter(Boolean).join(' · ');
  return html`<article class="game-card">
    <a class="game-card-cover" href="/games/${g.id}" tabindex="-1" aria-hidden="true">${thumb(g)}${statusBadge(g.status, 'on-cover')}</a>
    <div class="game-card-body">
      <div class="card-tags"><span class="chip">${g.genre}</span><span class="platform">${g.platform}</span></div>
      <h3><a href="/games/${g.id}">${g.title}</a></h3>
      <div class="meta"><span>${sub || (g.uploader_name ? `by ${g.uploader_name}` : '')}</span><span title="Downloads">⬇ ${fmt(g.downloads)}</span></div>
      <div class="card-actions">
        <a class="btn btn-ghost btn-sm" href="/games/${g.id}">Details</a>
        <form method="post" action="/games/${g.id}/download" target="_blank" rel="noopener">
          <button class="btn btn-crimson btn-sm">⬇ Download</button>
        </form>
      </div>
    </div>
  </article>`;
}

function home(ctx, { games, q, genre, status, page, hasNext }) {
  const qs = (over) => {
    const p = new URLSearchParams();
    const v = { q, genre, status, page: 1, ...over };
    if (v.q) p.set('q', v.q);
    if (v.genre) p.set('genre', v.genre);
    if (v.status) p.set('status', v.status);
    if (v.page > 1) p.set('page', v.page);
    const s = p.toString();
    return s ? `/?${s}` : '/';
  };
  const filtered = Boolean(q || genre || status);
  const heading = status ? `${STATUSES[status].label} Games` : q ? `Results for “${q}”` : genre ? `${genre} Games` : 'All Games';
  const s = ctx.stats;
  const intro = !filtered && page === 1;
  const body = html`
  <section class="hero ${intro ? 'hero-full' : ''}">
    <div class="hero-art" aria-hidden="true"></div>
    <div class="embers" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => html`<i class="e${i}"></i>`)}</div>
    <div class="wrap hero-grid">
      <div class="hero-inner">
        <div class="hero-kicker">✦ Welcome, adventurer ✦</div>
        <h1><span class="h1-main">${NAME_MAIN}</span>${NAME_REST ? html` <span class="h1-rest">${NAME_REST}</span>` : ''}</h1>
        <p class="tagline">${SITE_TAGLINE}</p>
        <form class="hero-search" method="get" action="/" role="search">
          <input type="search" name="q" value="${q}" placeholder="Search games and servers…" maxlength="60" aria-label="Search games">
          ${status ? html`<input type="hidden" name="status" value="${status}">` : ''}
          <button class="btn btn-gold">Search</button>
        </form>
        ${intro ? html`
        <div class="hero-cta">
          <a class="btn btn-ghost btn-lg" href="#games">◆ Browse the Vault</a>
          <a class="btn btn-crimson btn-lg" href="/upload">⇪ Upload your Game</a>
        </div>
        ${s ? html`<div class="hero-stats">
          <div><b>${fmt(s.games)}</b><small>Games</small></div>
          <div><b class="live-num">${fmt(s.live)}</b><small>Live now</small></div>
          <div><b>${fmt(s.downloads)}</b><small>Downloads</small></div>
        </div>` : ''}` : ''}
      </div>
      ${intro ? html`<div class="hero-hero" aria-hidden="true"><img src="${artUrl('hero-monk.webp')}" alt="" width="697" height="439" fetchpriority="high"></div>` : ''}
    </div>
  </section>

  ${intro ? featureStrip() : ''}

  <section class="parchment" id="games">
    <div class="wrap">
      <div class="section-head">
        <div><div class="eyebrow">The Vault</div><h2>${heading}</h2></div>
        <a class="btn btn-crimson" href="/upload">⇪ Upload your game</a>
      </div>

      <div class="filterbar">
        <div class="tabs" role="tablist">
          <a class="tab ${!status ? 'on' : ''}" href="${qs({ status: '' })}">All</a>
          ${Object.entries(STATUSES).map(([k, st]) => html`<a class="tab tab-${k} ${status === k ? 'on' : ''}" href="${qs({ status: k })}"><i></i>${st.label}</a>`)}
        </div>
        <form class="genre-form" method="get" action="/">
          ${q ? html`<input type="hidden" name="q" value="${q}">` : ''}
          ${status ? html`<input type="hidden" name="status" value="${status}">` : ''}
          <select name="genre" aria-label="Genre" data-autosubmit>
            <option value="">All genres</option>
            ${GENRES.map((g) => html`<option ${g === genre ? 'selected' : ''}>${g}</option>`)}
          </select>
          <noscript><button class="btn btn-ghost btn-sm">Filter</button></noscript>
        </form>
      </div>

      ${games.length ? html`<div class="grid">${games.map(gameCard)}</div>`
        : filtered ? html`<div class="empty">No games match. <a href="/">Show all games</a>.</div>`
        : html`<div class="empty empty-chest">
            <img src="${artUrl('chest.svg')}" alt="" width="200" height="167">
            <h3>The vault is waiting for its first treasure</h3>
            <p>No games have been shared yet. Upload your game or private server and it will appear here for every adventurer.</p>
            <a class="btn btn-crimson" href="/upload">⇪ Be the first to upload</a>
          </div>`}

      ${page > 1 || hasNext ? html`<div class="pager">
        ${page > 1 ? html`<a class="btn btn-ghost btn-sm" href="${qs({ page: page - 1 })}#games">← Previous</a>` : ''}
        <span class="muted small">Page ${page}</span>
        ${hasNext ? html`<a class="btn btn-ghost btn-sm" href="${qs({ page: page + 1 })}#games">Next →</a>` : ''}
      </div>` : ''}
    </div>
  </section>

  ${intro ? html`
  <section class="showcase">
    <div class="showcase-bg" aria-hidden="true"></div>
    <div class="wrap showcase-grid">
      <div class="showcase-text">
        <div class="eyebrow">Choose your path</div>
        <h2>Legends are forged in every realm</h2>
        <p>Warriors, monks, assassins, wizards and fairies: every server has its own heroes, drop rates and adventures. Find the one that fits your style, check its live status, and download in one click.</p>
        <ul class="checks">
          <li>Live, Maintenance and Coming Soon status on every game</li>
          <li>Direct download links: Google Drive, MEGA, MediaFire and more</li>
          <li>Report broken or unsafe links with one click</li>
        </ul>
        <a class="btn btn-gold" href="/?status=live">● See live servers</a>
      </div>
      <div class="showcase-cards" aria-hidden="true">
        <figure class="art-card art-card-1"><img src="${artUrl('class-1.webp')}" alt="" width="329" height="206" loading="lazy"></figure>
        <figure class="art-card art-card-2"><img src="${artUrl('class-2.webp')}" alt="" width="329" height="206" loading="lazy"></figure>
      </div>
    </div>
  </section>

  <section class="steps-band">
    <div class="steps-bg" aria-hidden="true"></div>
    <div class="wrap">
      <div class="steps-head">
        <div class="eyebrow">For server owners &amp; creators</div>
        <h2>Share your game in 3 steps</h2>
        <p>No account needed. Your game file stays on your own drive; the vault just shows players where to get it.</p>
      </div>
      <div class="steps">
        <div class="step"><span class="step-n">1</span><h3>Upload the file</h3><p>Put your game or client on Google Drive, MEGA, MediaFire, Dropbox or your own site.</p></div>
        <div class="step"><span class="step-n">2</span><h3>Copy the link</h3><p>Set sharing to “Anyone with the link” and copy the download link.</p></div>
        <div class="step"><span class="step-n">3</span><h3>Publish here</h3><p>Add a title, status, description and a thumbnail. Your game goes live instantly.</p></div>
      </div>
      <div class="host-badges">${['Google Drive', 'MEGA', 'MediaFire', 'Dropbox', 'OneDrive', 'itch.io', 'Any link'].map((h) => html`<span>${h}</span>`)}</div>
      <div class="steps-cta"><a class="btn btn-crimson btn-lg" href="/upload">⇪ Upload your Game</a></div>
    </div>
  </section>` : ''}`;
  return layout(ctx, { title: page > 1 || filtered ? heading : '', body, active: status === 'live' ? 'live' : 'home' });
}

const ICONS = {
  chest: html`<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 20 Q24 6 40 20 V40 H8 Z" /><path d="M8 24 H40 M20 24 v8 h8 v-8" /></svg>`,
  live: html`<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="5"/><path d="M14 14 a14 14 0 0 0 0 20 M34 14 a14 14 0 0 1 0 20 M8 8 a22 22 0 0 0 0 32 M40 8 a22 22 0 0 1 0 32"/></svg>`,
  link: html`<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M20 28 L28 20 M18 22 l-6 6 a6 6 0 0 0 8 8 l6 -6 M30 26 l6 -6 a6 6 0 0 0 -8 -8 l-6 6"/></svg>`,
  shield: html`<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5 L40 11 V23 C40 33 33 40 24 43 C15 40 8 33 8 23 V11 Z"/><path d="M17 24 l5 5 l9 -10"/></svg>`,
};

function featureStrip() {
  const items = [
    ['chest', 'Free downloads', 'Every game and private server in the vault is free to download.'],
    ['live', 'Live server status', 'See at a glance which servers are Live, in Maintenance or Coming Soon.'],
    ['link', 'Share any link', 'Drive, MEGA, MediaFire, Dropbox or your own site: paste the link and go.'],
    ['shield', 'Safe & moderated', 'Players can report bad links, and the admin removes them fast.'],
  ];
  return html`<section class="features"><div class="wrap features-grid">
    ${items.map(([icon, t, d]) => html`<div class="feature"><div class="feature-ico">${ICONS[icon]}</div><h3>${t}</h3><p>${d}</p></div>`)}
  </div></section>`;
}

function gameDetail(ctx, { game }) {
  const st = STATUSES[game.status] || STATUSES.live;
  const body = html`
  <section class="detail-hero">
    ${game.thumbnail_path ? html`<img class="detail-backdrop" src="${db.publicUrl(game.thumbnail_path)}" alt="" aria-hidden="true">` : html`<div class="detail-backdrop detail-backdrop-art" aria-hidden="true"></div>`}
    <div class="wrap">
      <a class="back" href="/">← All games</a>
      <div class="detail-grid">
        <div class="detail-cover">${thumb(game, 'thumb-lg')}</div>
        <div class="detail-info">
          <div class="card-tags"><span class="chip">${game.genre}</span>${statusBadge(game.status)}</div>
          <h1>${game.title}</h1>
          ${game.uploader_name ? html`<div class="by">Uploaded by <b>${game.uploader_name}</b></div>` : ''}
          <dl class="specs">
            <div><dt>Status</dt><dd>${st.label}</dd></div>
            <div><dt>Platform</dt><dd>${game.platform}</dd></div>
            <div><dt>Version</dt><dd>${game.version || '—'}</dd></div>
            <div><dt>Size</dt><dd>${game.size || '—'}</dd></div>
            <div><dt>Downloads</dt><dd>${fmt(game.downloads)}</dd></div>
            <div><dt>Added</dt><dd>${dateOnly(game.created_at)}</dd></div>
          </dl>
          <div class="download-box">
            <p class="status-note status-note-${game.status}">${statusBadge(game.status)} ${st.hint}</p>
            <form method="post" action="/games/${game.id}/download" target="_blank" rel="noopener">
              <button class="btn btn-gold btn-lg">⬇ Download</button>
            </form>
            <p class="fine">Opens the uploader's download page (${hostOf(game.download_url)}) in a new tab.</p>
          </div>
        </div>
      </div>
    </div>
  </section>
  <section class="parchment">
    <div class="wrap detail-body">
      <h2 class="sub">About this game</h2>
      <div class="description">${game.description}</div>

      <details class="report">
        <summary>⚑ Report this game</summary>
        <form method="post" action="/games/${game.id}/report" class="form">
          <label><span>What's wrong?</span>
            <select name="reason" required>
              <option value="">Choose a reason…</option>
              ${REPORT_REASONS.map((r) => html`<option>${r}</option>`)}
            </select>
          </label>
          <div><button class="btn btn-ghost btn-sm">Send report</button></div>
        </form>
      </details>
    </div>
  </section>`;
  return layout(ctx, {
    title: game.title, body, active: 'home',
    description: `${game.title}: ${st.label}. ${game.genre} game for ${game.platform}. ${String(game.description).slice(0, 180)}`,
    image: game.thumbnail_path ? db.publicUrl(game.thumbnail_path) : null,
  });
}

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'external site'; }
}

// Upload form (public) and edit form (admin) share this.
function gameForm(ctx, { values = {}, error, mode = 'upload', game }) {
  const v = values;
  const isAdmin = mode === 'admin';
  const action = isAdmin ? `/admin/games/${game.id}/edit` : '/upload';
  const status = v.status || 'live';
  const body = html`
  ${!isAdmin ? html`<section class="page-banner">
    <div class="page-banner-art" aria-hidden="true"></div>
    <div class="wrap">
      <div class="eyebrow">Share your game</div>
      <h1>Upload a Game</h1>
      <p>Add your game or private server to the vault. Players see it on the home page instantly.</p>
    </div>
  </section>` : ''}
  <section class="parchment page-top ${isAdmin ? '' : 'after-banner'}">
    <div class="wrap narrow">
      ${isAdmin ? html`<a class="back back-dark" href="/admin">← Admin</a>` : ''}
      ${isAdmin ? html`<div class="eyebrow">Admin · Edit game</div><h2>Edit “${game.title}”</h2>`
        : html`<p class="muted lead">Fill in the details, add a thumbnail, and your game appears on the home page right away. No account needed.</p>`}
      ${error ? html`<div class="error" role="alert">${error}</div>` : ''}
      <form class="form form-panel" method="post" action="${action}" enctype="multipart/form-data" data-upload-form>
        <fieldset>
          <legend>Game</legend>
          <label><span>Game title</span><input name="title" required maxlength="80" value="${v.title || ''}" placeholder="Your game or server name"></label>
          <div class="row">
            <label><span>Genre</span><select name="genre" required>
              <option value="">Choose…</option>
              ${GENRES.map((g) => html`<option ${g === v.genre ? 'selected' : ''}>${g}</option>`)}
            </select></label>
            <label><span>Platform</span><select name="platform" required>
              <option value="">Choose…</option>
              ${PLATFORMS.map((p) => html`<option ${p === v.platform ? 'selected' : ''}>${p}</option>`)}
            </select></label>
          </div>

          <div class="field">
            <span class="field-label">Status</span>
            <div class="status-pick">
              ${Object.entries(STATUSES).map(([k, s]) => html`
                <label class="status-opt status-opt-${k}">
                  <input type="radio" name="status" value="${k}" ${status === k ? 'checked' : ''} required>
                  <span><b><i></i>${s.label}</b><small>${s.hint}</small></span>
                </label>`)}
            </div>
            ${!isAdmin ? html`<small class="muted">Choose carefully. After uploading, only the site admin can change this.</small>` : ''}
          </div>

          <div class="row">
            <label><span>Version <span class="opt">(optional)</span></span><input name="version" maxlength="30" value="${v.version || ''}" placeholder="1.0.2"></label>
            <label><span>Download size <span class="opt">(optional)</span></span><input name="size" maxlength="30" value="${v.size || ''}" placeholder="2.4 GB"></label>
          </div>
          <label><span>Download link</span>
            <input name="download_url" type="url" required maxlength="500" value="${v.download_url || ''}" placeholder="https://…">
            <small class="muted">Where players get the game: your website, Google Drive, Mega, MediaFire, itch.io, etc.</small>
          </label>
          <label><span>Description</span>
            <textarea name="description" required maxlength="5000" rows="7" placeholder="What is the game about? Features, requirements, how to install…">${v.description || ''}</textarea>
          </label>
          <label><span>Your name or studio <span class="opt">(optional)</span></span><input name="uploader_name" maxlength="40" value="${v.uploader_name || ''}"></label>
        </fieldset>

        <fieldset>
          <legend>Thumbnail</legend>
          <div class="thumb-field">
            <div class="thumb-preview" data-thumb-preview>
              ${game && game.thumbnail_path ? html`<img src="${db.publicUrl(game.thumbnail_path)}" alt="Current thumbnail">` : html`<span>16:9 image looks best</span>`}
            </div>
            <label><span>${isAdmin ? 'Replace thumbnail' : 'Game image'} <span class="opt">(JPG, PNG or WEBP)</span></span>
              <input type="file" name="thumbnail" accept="image/jpeg,image/png,image/webp" ${isAdmin ? '' : 'required'} data-thumb-input>
              <small class="muted" data-thumb-info>Big images are shrunk automatically before uploading.</small>
            </label>
          </div>
        </fieldset>

        ${isAdmin ? html`
        <fieldset>
          <legend>Visibility</legend>
          <label class="check"><input type="checkbox" name="hidden" value="1" ${v.hidden ? 'checked' : ''}> Hide this game from the site</label>
        </fieldset>` : html`
        <div class="hp" aria-hidden="true"><label>Leave empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
        <label class="check confirm"><input type="checkbox" name="confirm" value="1" required>
          I have the right to share this game, and the download link is safe (no viruses or malware).</label>`}

        <div class="form-actions">
          <a class="btn btn-ghost" href="${isAdmin ? '/admin' : '/'}">Cancel</a>
          <button class="btn btn-crimson" data-submit>${isAdmin ? 'Save changes' : '⇪ Publish game'}</button>
        </div>
      </form>
    </div>
  </section>`;
  return layout(ctx, { title: isAdmin ? 'Edit game' : 'Upload a Game', body, active: isAdmin ? '' : 'upload', noindex: isAdmin });
}

function message(ctx, { title, text, status = '' }) {
  const body = html`<section class="center-wrap"><div class="center-card">
    ${emblem(72)}<h1>${title}</h1><p class="muted">${text}</p>
    <a class="btn btn-gold" href="/">Back to games</a></div></section>`;
  return layout(ctx, { title, body, noindex: status !== '' });
}

const notFound = (ctx) => message(ctx, { title: 'Lost in the mist', text: "That page or game doesn't exist (or was removed).", status: '404' });
const serverError = (ctx) => message(ctx, { title: 'Something went wrong', text: 'Please try again in a moment.', status: '500' });

// ---------- admin ----------

function adminLogin(ctx, { error } = {}) {
  const body = html`<section class="center-wrap"><div class="center-card">
    ${emblem(72)}<div class="eyebrow">Site owner only</div><h1>Admin</h1>
    ${error ? html`<div class="error">${error}</div>` : ''}
    <form method="post" action="/admin/login" class="form">
      <label><span>Admin password</span><input type="password" name="password" required autocomplete="current-password"></label>
      <button class="btn btn-gold btn-block">Enter</button>
    </form></div></section>`;
  return layout(ctx, { title: 'Admin', body, noindex: true });
}

function adminDashboard(ctx, { games, page, hasNext }) {
  const body = html`
  <section class="parchment page-top">
    <div class="wrap">
      <div class="section-head">
        <div><div class="eyebrow">Admin</div><h2>Manage games</h2></div>
        <form method="post" action="/admin/logout"><button class="btn btn-ghost btn-sm">Log out</button></form>
      </div>
      <p class="muted">Change a game's status, hide it, edit it or delete it. Games with reports are flagged in red.</p>
      ${games.length ? html`
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th></th><th>Game</th><th>Status</th><th>Reports</th><th>Downloads</th><th>Added</th><th></th></tr></thead>
          <tbody>
          ${games.map((g) => html`<tr class="${g.report_count ? 'flagged' : ''} ${g.hidden ? 'is-hidden' : ''}">
            <td class="thumb-cell">${thumb(g, 'thumb-xs')}</td>
            <td><a href="/games/${g.id}" target="_blank"><b>${g.title}</b></a>${g.hidden ? html` <span class="tag-hidden">Hidden</span>` : ''}
              <div class="muted small">${g.uploader_name || 'anonymous'} · ${hostOf(g.download_url)}</div></td>
            <td>
              <form method="post" action="/admin/games/${g.id}/status" class="inline-form">
                <select name="status" aria-label="Status">
                  ${Object.entries(STATUSES).map(([k, s]) => html`<option value="${k}" ${g.status === k ? 'selected' : ''}>${s.label}</option>`)}
                </select>
                <button class="btn btn-ghost btn-xs">Set</button>
              </form>
            </td>
            <td>${g.report_count ? html`<a class="reports-link" href="/admin/games/${g.id}/edit">⚑ ${g.report_count}</a>` : html`<span class="muted">0</span>`}</td>
            <td>${fmt(g.downloads)}</td>
            <td class="small">${dateOnly(g.created_at)}</td>
            <td class="actions">
              <a class="btn btn-ghost btn-xs" href="/admin/games/${g.id}/edit">Edit</a>
              <form method="post" action="/admin/games/${g.id}/visibility" class="inline-form">
                <input type="hidden" name="hidden" value="${g.hidden ? '0' : '1'}">
                <button class="btn btn-ghost btn-xs">${g.hidden ? 'Unhide' : 'Hide'}</button>
              </form>
              <a class="btn btn-danger btn-xs" href="/admin/games/${g.id}/delete">Delete</a>
            </td>
          </tr>`)}
          </tbody>
        </table>
      </div>` : html`<div class="empty">No games uploaded yet.</div>`}
      <div class="pager">
        ${page > 1 ? html`<a class="btn btn-ghost btn-sm" href="/admin?page=${page - 1}">← Previous</a>` : ''}
        ${hasNext ? html`<a class="btn btn-ghost btn-sm" href="/admin?page=${page + 1}">Next →</a>` : ''}
      </div>
    </div>
  </section>`;
  return layout(ctx, { title: 'Admin', body, noindex: true });
}

function adminEdit(ctx, { game, reports, values, error }) {
  const form = gameForm(ctx, { values: values || game, error, mode: 'admin', game });
  if (!reports.length) return form;
  const panel = render(html`<section class="parchment reports-panel"><div class="wrap narrow">
    <h3 class="sub">Reports (${reports.length})</h3>
    <ul class="report-list">${reports.map((r) => html`<li><b>${r.reason}</b> <span class="muted small">· ${dateOnly(r.created_at)}</span></li>`)}</ul>
    <form method="post" action="/admin/games/${game.id}/clear-reports"><button class="btn btn-ghost btn-sm">Clear reports</button></form>
  </div></section>`);
  return form.replace('</main>', `${panel}</main>`);
}

function adminDelete(ctx, { game }) {
  const body = html`<section class="center-wrap"><div class="center-card">
    <div class="eyebrow">Delete game</div><h1>Delete “${game.title}”?</h1>
    <p class="muted">This removes the game and its thumbnail for good. To take it down temporarily, use Hide instead.</p>
    <form method="post" action="/admin/games/${game.id}/delete" class="form-actions center">
      <a class="btn btn-ghost" href="/admin">Cancel</a>
      <button class="btn btn-danger">Yes, delete</button>
    </form></div></section>`;
  return layout(ctx, { title: 'Delete game', body, noindex: true });
}

function setupNeeded() {
  return `<!doctype html><meta charset="utf-8"><title>Setup needed</title>
  <body style="font-family:system-ui;background:#16090b;color:#efe2c1;padding:3rem;line-height:1.6">
  <h1>Almost there</h1>
  <p>The site can't reach its database yet. In Vercel → Project → Settings → Environment Variables, add
  <code>SUPABASE_URL</code> and <code>SUPABASE_SECRET_KEY</code>, then redeploy. See README.md.</p></body>`;
}

module.exports = {
  GENRES, PLATFORMS, STATUSES, REPORT_REASONS,
  home, gameDetail, gameForm, notFound, serverError, message,
  adminLogin, adminDashboard, adminEdit, adminDelete, setupNeeded,
};
