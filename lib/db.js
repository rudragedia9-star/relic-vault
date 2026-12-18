'use strict';
// Talks to Supabase over its REST API using plain fetch (no packages needed).
// Runs only on the server; the secret key never reaches the browser.

// Accept the URL with or without a trailing /rest/v1 (the Supabase dashboard shows it that way).
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const BUCKET = 'thumbnails';

function configured() {
  return Boolean(SUPABASE_URL && KEY);
}

function headers(extra = {}) {
  // Same key in both headers works for new (sb_secret_…) and legacy (service_role) keys.
  return { apikey: KEY, Authorization: `Bearer ${KEY}`, ...extra };
}

async function call(path, { method = 'GET', body, prefer, raw, contentType } = {}) {
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    method,
    headers: headers({
      ...(body !== undefined ? { 'Content-Type': contentType || 'application/json' } : {}),
      ...(prefer ? { Prefer: prefer } : {}),
    }),
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`Supabase ${method} ${path.split('?')[0]} failed: ${res.status} ${text.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return text ? JSON.parse(text) : null;
}

// Removes characters that have special meaning in PostgREST filters.
const cleanSearch = (q) => q.replace(/[*%,()\\.:"']/g, ' ').trim();

const LIST_COLUMNS = 'id,title,genre,platform,status,version,size,thumbnail_path,uploader_name,downloads,created_at';

async function listGames({ q = '', genre = '', status = '', page = 1, perPage = 24 } = {}) {
  const params = new URLSearchParams({
    select: LIST_COLUMNS,
    hidden: 'is.false',
    order: 'created_at.desc,id.desc',
    limit: String(perPage + 1),
    offset: String((page - 1) * perPage),
  });
  const term = cleanSearch(q);
  if (term) params.set('title', `ilike.*${term}*`);
  if (genre) params.set('genre', `eq.${genre}`);
  if (status) params.set('status', `eq.${status}`);
  const rows = await call(`/rest/v1/games?${params}`);
  return { games: rows.slice(0, perPage), hasNext: rows.length > perPage };
}

async function getGame(id, { includeHidden = false } = {}) {
  const params = new URLSearchParams({ select: '*', id: `eq.${Number(id)}` });
  if (!includeHidden) params.set('hidden', 'is.false');
  const rows = await call(`/rest/v1/games?${params}`);
  return rows[0] || null;
}

async function insertGame(row) {
  const rows = await call('/rest/v1/games?select=*', { method: 'POST', body: row, prefer: 'return=representation' });
  return rows[0];
}

async function updateGame(id, patch) {
  await call(`/rest/v1/games?id=eq.${Number(id)}`, { method: 'PATCH', body: patch, prefer: 'return=minimal' });
}

async function deleteGame(id) {
  await call(`/rest/v1/games?id=eq.${Number(id)}`, { method: 'DELETE', prefer: 'return=minimal' });
}

async function adminList({ page = 1, perPage = 50 } = {}) {
  const params = new URLSearchParams({
    select: `${LIST_COLUMNS},hidden,download_url,reports(count)`,
    order: 'created_at.desc,id.desc',
    limit: String(perPage + 1),
    offset: String((page - 1) * perPage),
  });
  const rows = await call(`/rest/v1/games?${params}`);
  return {
    games: rows.slice(0, perPage).map((g) => ({ ...g, report_count: g.reports?.[0]?.count || 0 })),
    hasNext: rows.length > perPage,
  };
}

async function reportsFor(gameId) {
  const params = new URLSearchParams({ select: 'reason,created_at', game_id: `eq.${Number(gameId)}`, order: 'created_at.desc', limit: '50' });
  return call(`/rest/v1/reports?${params}`);
}

async function clearReports(gameId) {
  await call(`/rest/v1/reports?game_id=eq.${Number(gameId)}`, { method: 'DELETE', prefer: 'return=minimal' });
}

const rpc = (fn, args = {}) => call(`/rest/v1/rpc/${fn}`, { method: 'POST', body: args });

const incrementDownloads = (id) => rpc('increment_downloads', { p_id: Number(id) });
const stats = () => rpc('site_stats');
const rateLimit = (key, limit, windowSeconds) =>
  rpc('rate_limit_hit', { p_key: key, p_limit: limit, p_window_seconds: windowSeconds });

async function addReport(gameId, reason) {
  await call('/rest/v1/reports', { method: 'POST', body: { game_id: Number(gameId), reason }, prefer: 'return=minimal' });
}

async function uploadThumbnail(path, buffer, contentType) {
  await call(`/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST', body: buffer, raw: true, contentType,
  });
}

async function deleteThumbnails(paths) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  try {
    await call(`/storage/v1/object/${BUCKET}`, { method: 'DELETE', body: { prefixes: list } });
  } catch (e) {
    console.error('Could not delete thumbnail(s):', e.message);
  }
}

const publicUrl = (path) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;

module.exports = {
  SUPABASE_URL, configured, listGames, getGame, insertGame, updateGame, deleteGame, adminList,
  reportsFor, clearReports, incrementDownloads, stats, rateLimit, addReport,
  uploadThumbnail, deleteThumbnails, publicUrl,
};
