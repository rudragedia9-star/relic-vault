'use strict';
const crypto = require('node:crypto');
const db = require('./db');
const views = require('./views');
const assets = require('./assets');
const { parseMultipart, sniffImage } = require('./multipart');

const PER_PAGE = 24;
const MAX_BODY = 4 * 1024 * 1024;  // Vercel allows ~4.5 MB per request; images are shrunk in the browser first
const MAX_THUMB = 4 * 1024 * 1024;
const UPLOADS_PER_HOUR = Number(process.env.UPLOADS_PER_HOUR || 5);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ADMIN_COOKIE = 'rv_admin';
const ADMIN_HOURS = 12;

// ---------- response helpers ----------

function csp() {
  return [
    "default-src 'self'",
    `img-src 'self' data: ${db.SUPABASE_URL}`,
    "style-src 'self' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    "script-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

const CACHE_PUBLIC = 'public, max-age=0, s-maxage=15, stale-while-revalidate=60';
const CACHE_NONE = 'private, no-store';

function send(res, status, body, { type = 'text/html; charset=utf-8', cache = CACHE_NONE, headers = {} } = {}) {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Security-Policy': csp(),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cache-Control': cache,
    ...headers,
  });
  res.end(body);
}

function redirect(res, to, headers = {}) {
  res.writeHead(303, { Location: to, 'Cache-Control': CACHE_NONE, ...headers });
  res.end();
}

class HttpError extends Error { constructor(status, msg) { super(msg || String(status)); this.status = status; } }

// ---------- request helpers ----------

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length'] || 0) > limit) { reject(new HttpError(413)); req.resume(); return; }
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413)); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readForm(req) {
  const type = req.headers['content-type'] || '';
  if (type.startsWith('multipart/form-data')) {
    return parseMultipart(await readBody(req, MAX_BODY), type);
  }
  const body = await readBody(req, 64 * 1024);
  return { fields: Object.fromEntries(new URLSearchParams(body.toString('utf8'))), files: {} };
}

const str = (v, max) => String(v ?? '').trim().slice(0, max);

function sameOrigin(req) {
  const src = req.headers.origin || req.headers.referer;
  if (!src) return true;
  try { return new URL(src).host === req.headers.host; } catch { return false; }
}

function clientKey(req) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '')
    .split(',')[0].trim();
  return crypto.createHash('sha256').update(`${ip}|${process.env.SUPABASE_URL}`).digest('hex').slice(0, 32);
}

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function isHttpUrl(s) {
  try { const u = new URL(s); return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname); } catch { return false; }
}

// ---------- game form ----------

function validateGame(fields) {
  const v = {
    title: str(fields.title, 80),
    genre: str(fields.genre, 30),
    platform: str(fields.platform, 30),
    status: str(fields.status, 20),
    version: str(fields.version, 30),
    size: str(fields.size, 30),
    download_url: str(fields.download_url, 500),
    description: str(fields.description, 5000).replace(/\r\n/g, '\n'),
    uploader_name: str(fields.uploader_name, 40),
  };
  let error = null;
  if (!v.title) error = 'Please enter the game title.';
  else if (!views.GENRES.includes(v.genre)) error = 'Please choose a genre.';
  else if (!views.PLATFORMS.includes(v.platform)) error = 'Please choose a platform.';
  else if (!views.STATUSES[v.status]) error = 'Please choose the game status (Live, Maintenance or Coming Soon).';
  else if (!isHttpUrl(v.download_url)) error = 'The download link must be a full web address starting with https:// (or http://).';
  else if (v.description.length < 10) error = 'Please write a short description (at least a sentence).';
  return { v, error };
}

function checkThumbnail(file) {
  if (!file) return { error: null, img: null };
  if (file.data.length > MAX_THUMB) return { error: 'That image is too large. Please use one under 4 MB.' };
  const img = sniffImage(file.data);
  if (!img) return { error: 'The thumbnail must be a JPG, PNG or WEBP image.' };
  return { error: null, img };
}

async function storeThumbnail(file, img) {
  const d = new Date();
  const path = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${crypto.randomBytes(16).toString('hex')}.${img.ext}`;
  await db.uploadThumbnail(path, file.data, img.mime);
  return path;
}

const gameRow = (v) => ({
  title: v.title, genre: v.genre, platform: v.platform, status: v.status,
  version: v.version || null, size: v.size || null, download_url: v.download_url,
  description: v.description, uploader_name: v.uploader_name || null,
});

// ---------- admin session ----------

const adminEnabled = () => ADMIN_PASSWORD.length >= 10;
const adminKey = () => crypto.createHash('sha256').update(`admin|${ADMIN_PASSWORD}|${process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY}`).digest();
const sign = (s) => crypto.createHmac('sha256', adminKey()).update(s).digest('hex');

function isAdmin(req) {
  if (!adminEnabled()) return false;
  const c = parseCookies(req)[ADMIN_COOKIE];
  if (!c) return false;
  const [exp, sig] = c.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = Buffer.from(sign(exp));
  const got = Buffer.from(sig);
  return got.length === good.length && crypto.timingSafeEqual(got, good);
}

function adminCookie(req, value, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `${ADMIN_COOKIE}=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function passwordMatches(input) {
  const a = crypto.createHash('sha256').update(String(input)).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

// ---------- router ----------

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method === 'HEAD' ? 'GET' : req.method; // Node drops the body for HEAD itself

  // Static files (no database needed)
  if (method === 'GET') {
    const IMMUTABLE = 'public, max-age=31536000, immutable';
    if (p === '/static/style.css') return send(res, 200, assets.CSS, { type: 'text/css; charset=utf-8', cache: IMMUTABLE });
    if (p === '/static/app.js') return send(res, 200, assets.CLIENT_JS, { type: 'text/javascript; charset=utf-8', cache: IMMUTABLE });
    if (p.startsWith('/static/art/') && Object.hasOwn(assets.ART, p.slice('/static/art/'.length))) {
      const art = assets.ART[p.slice('/static/art/'.length)];
      return send(res, 200, art.data, { type: art.type, cache: url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600' });
    }
    if (p === '/favicon.svg' || p === '/favicon.ico') return send(res, 200, assets.FAVICON, { type: 'image/svg+xml', cache: 'public, max-age=86400' });
    if (p === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /admin\nDisallow: /upload\n', { type: 'text/plain', cache: 'public, max-age=86400' });
  }

  if (!db.configured()) return send(res, 503, views.setupNeeded());
  if (method === 'POST' && !sameOrigin(req)) throw new HttpError(403);

  const msg = url.searchParams.get('msg');
  const pageCache = msg ? CACHE_NONE : CACHE_PUBLIC;
  const ctx = { msg, stats: null };
  const loadStats = async () => { ctx.stats = await db.stats().catch(() => null); };
  let m;

  // ----- home: all games -----
  if (method === 'GET' && p === '/') {
    const q = str(url.searchParams.get('q'), 60);
    const genre = views.GENRES.includes(url.searchParams.get('genre')) ? url.searchParams.get('genre') : '';
    const status = views.STATUSES[url.searchParams.get('status')] ? url.searchParams.get('status') : '';
    const page = Math.min(500, Math.max(1, parseInt(url.searchParams.get('page'), 10) || 1));
    const [list] = await Promise.all([db.listGames({ q, genre, status, page, perPage: PER_PAGE }), loadStats()]);
    return send(res, 200, views.home(ctx, { ...list, q, genre, status, page }), { cache: pageCache });
  }

  // ----- game page -----
  if (method === 'GET' && (m = /^\/games\/(\d{1,12})$/.exec(p))) {
    const [game] = await Promise.all([db.getGame(m[1]), loadStats()]);
    if (!game) throw new HttpError(404);
    return send(res, 200, views.gameDetail(ctx, { game }), { cache: pageCache });
  }

  // ----- download: count it, then send the player to the uploader's link -----
  if ((m = /^\/games\/(\d{1,12})\/download$/.exec(p))) {
    if (method === 'GET') return redirect(res, `/games/${m[1]}`);
    if (method !== 'POST') throw new HttpError(405);
    const game = await db.getGame(m[1]);
    if (!game) throw new HttpError(404);
    await db.incrementDownloads(game.id).catch((e) => console.error(e.message));
    return redirect(res, game.download_url);
  }

  // ----- report a game -----
  if (method === 'POST' && (m = /^\/games\/(\d{1,12})\/report$/.exec(p))) {
    const { fields } = await readForm(req);
    const reason = str(fields.reason, 100);
    if (!views.REPORT_REASONS.includes(reason)) return redirect(res, `/games/${m[1]}`);
    const game = await db.getGame(m[1]);
    if (!game) throw new HttpError(404);
    if (await db.rateLimit(`report:${clientKey(req)}`, 10, 3600)) await db.addReport(game.id, reason);
    return redirect(res, `/games/${game.id}?msg=reported`);
  }

  // ----- upload -----
  if (p === '/upload') {
    if (method === 'GET') {
      await loadStats();
      return send(res, 200, views.gameForm(ctx, {}), { cache: CACHE_PUBLIC });
    }
    if (method === 'POST') {
      const { fields, files } = await readForm(req);
      await loadStats();
      const { v, error } = validateGame(fields);
      const fail = (e) => send(res, 400, views.gameForm(ctx, { values: v, error: e + (files.thumbnail ? ' (Please choose the image again.)' : '') }));

      if (str(fields.website, 200)) return redirect(res, '/'); // bot filled the hidden field
      if (error) return fail(error);
      if (fields.confirm !== '1') return fail('Please tick the box to confirm you have the right to share this game.');
      const file = files.thumbnail?.[0];
      if (!file) return fail('Please add a thumbnail image for your game.');
      const t = checkThumbnail(file);
      if (t.error) return fail(t.error);
      if (!(await db.rateLimit(`upload:${clientKey(req)}`, UPLOADS_PER_HOUR, 3600))) {
        return fail(`You've uploaded a lot of games in the last hour. Please wait a while and try again.`);
      }

      const path = await storeThumbnail(file, t.img);
      let game;
      try {
        game = await db.insertGame({ ...gameRow(v), thumbnail_path: path });
      } catch (e) {
        await db.deleteThumbnails([path]);
        throw e;
      }
      return redirect(res, `/games/${game.id}?msg=uploaded`);
    }
    throw new HttpError(405);
  }

  // ----- admin (site owner only) -----
  if (p === '/admin' || p.startsWith('/admin/')) {
    if (!adminEnabled()) throw new HttpError(404);
    const admin = isAdmin(req);

    if (p === '/admin/login' && method === 'POST') {
      const { fields } = await readForm(req);
      if (!(await db.rateLimit(`adminlogin:${clientKey(req)}`, 8, 900))) {
        return send(res, 429, views.adminLogin(ctx, { error: 'Too many attempts. Wait 15 minutes.' }));
      }
      if (!passwordMatches(fields.password || '')) {
        return send(res, 401, views.adminLogin(ctx, { error: 'Wrong password.' }));
      }
      const exp = String(Date.now() + ADMIN_HOURS * 3600 * 1000);
      return redirect(res, '/admin', { 'Set-Cookie': adminCookie(req, `${exp}.${sign(exp)}`, ADMIN_HOURS * 3600) });
    }
    if (p === '/admin/logout' && method === 'POST') {
      return redirect(res, '/?msg=admin_out', { 'Set-Cookie': adminCookie(req, '', 0) });
    }
    if (!admin) {
      if (method === 'GET') return send(res, 200, views.adminLogin(ctx));
      throw new HttpError(401);
    }

    if (p === '/admin' && method === 'GET') {
      const page = Math.max(1, parseInt(url.searchParams.get('page'), 10) || 1);
      const [list] = await Promise.all([db.adminList({ page }), loadStats()]);
      return send(res, 200, views.adminDashboard(ctx, { ...list, page }));
    }

    if ((m = /^\/admin\/games\/(\d{1,12})\/(status|visibility|edit|delete|clear-reports)$/.exec(p))) {
      const game = await db.getGame(m[1], { includeHidden: true });
      if (!game) throw new HttpError(404);
      const action = m[2];

      if (action === 'status' && method === 'POST') {
        const { fields } = await readForm(req);
        if (views.STATUSES[fields.status]) await db.updateGame(game.id, { status: fields.status });
        return redirect(res, '/admin?msg=admin_saved');
      }
      if (action === 'visibility' && method === 'POST') {
        const { fields } = await readForm(req);
        await db.updateGame(game.id, { hidden: fields.hidden === '1' });
        return redirect(res, '/admin?msg=admin_saved');
      }
      if (action === 'clear-reports' && method === 'POST') {
        await db.clearReports(game.id);
        return redirect(res, `/admin/games/${game.id}/edit?msg=admin_saved`);
      }
      if (action === 'delete') {
        if (method === 'GET') { await loadStats(); return send(res, 200, views.adminDelete(ctx, { game })); }
        if (method === 'POST') {
          await db.deleteGame(game.id);
          await db.deleteThumbnails([game.thumbnail_path]);
          return redirect(res, '/admin?msg=admin_deleted');
        }
      }
      if (action === 'edit') {
        await loadStats();
        if (method === 'GET') {
          const reports = await db.reportsFor(game.id);
          return send(res, 200, views.adminEdit(ctx, { game, reports }));
        }
        if (method === 'POST') {
          const { fields, files } = await readForm(req);
          const { v, error } = validateGame(fields);
          const hidden = fields.hidden === '1';
          const file = files.thumbnail?.[0];
          const t = checkThumbnail(file);
          if (error || t.error) {
            const reports = await db.reportsFor(game.id);
            return send(res, 400, views.adminEdit(ctx, { game, reports, values: { ...v, hidden }, error: error || t.error }));
          }
          const patch = { ...gameRow(v), hidden };
          if (file) patch.thumbnail_path = await storeThumbnail(file, t.img);
          await db.updateGame(game.id, patch);
          if (file) await db.deleteThumbnails([game.thumbnail_path]);
          return redirect(res, '/admin?msg=admin_saved');
        }
      }
    }
    throw new HttpError(404);
  }

  throw new HttpError(404);
}

async function handler(req, res) {
  try {
    await handle(req, res);
  } catch (err) {
    if (res.headersSent) { res.destroy(); return; }
    const status = err instanceof HttpError ? err.status : 500;
    const ctx = { stats: null };
    if (status === 404) return send(res, 404, views.notFound(ctx));
    if (status === 413) return send(res, 413, views.message(ctx, { title: 'Image too large', text: 'Please choose an image under 4 MB and try again.', status: '413' }));
    if (status === 500) { console.error(err); return send(res, 500, views.serverError(ctx)); }
    send(res, status, { 401: 'Not allowed', 403: 'Forbidden', 405: 'Method not allowed' }[status] || 'Error', { type: 'text/plain; charset=utf-8' });
  }
}

module.exports = handler;
