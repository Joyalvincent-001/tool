/**
 * Fast API Scanner — Serper.dev & SerpApi Google Maps Adapters
 *
 * Returns normalized organic Top-20 Google Maps listings matching the exact
 * shape produced by content/maps-scraper.js so metrics, matcher, and UI work
 * identically in both Free Browser Tab mode and Fast API mode.
 */

import { extractFtidFromUrl } from './matcher.js';

/**
 * Normalize Serper.dev `/maps` response places array.
 * @param {object} data
 * @returns {Array<object>}
 */
export function parseSerperPlaces(data) {
  const places = Array.isArray(data?.places) ? data.places : [];
  const results = [];
  for (let i = 0; i < places.length && results.length < 20; i++) {
    const p = places[i];
    if (!p?.title) continue;
    const url = p.cid
      ? `https://www.google.com/maps?cid=${encodeURIComponent(p.cid)}`
      : p.website || null;
    const ftid = p.fid ? String(p.fid).toLowerCase() : extractFtidFromUrl(url);
    results.push({
      rank: Number(p.position) || results.length + 1,
      name: String(p.title).trim(),
      rating: typeof p.rating === 'number' ? p.rating : null,
      reviews: typeof p.ratingCount === 'number' ? p.ratingCount : null,
      category: p.type || (Array.isArray(p.types) ? p.types[0] : null) || null,
      url,
      ftid,
    });
  }
  return results;
}

/**
 * Normalize SerpApi `engine=google_maps` response local_results array.
 * @param {object} data
 * @returns {Array<object>}
 */
export function parseSerpApiResults(data) {
  const list = Array.isArray(data?.local_results) ? data.local_results : [];
  const results = [];
  for (let i = 0; i < list.length && results.length < 20; i++) {
    const item = list[i];
    if (!item?.title) continue;
    if (item.ad || item.sponsored) continue;

    const url = item.place_id_search || item.link || null;
    const ftid = item.data_id
      ? String(item.data_id).toLowerCase()
      : extractFtidFromUrl(url);

    results.push({
      rank: results.length + 1,
      name: String(item.title).trim(),
      rating: typeof item.rating === 'number' ? item.rating : null,
      reviews: typeof item.reviews === 'number' ? item.reviews : null,
      category: item.type || (Array.isArray(item.types) ? item.types[0] : null) || null,
      url,
      ftid,
    });
  }
  return results;
}

/**
 * Query Serper.dev Google Maps endpoint for a single grid coordinate.
 */
export async function scanPinViaSerper({ apiKey, keyword, lat, lng, zoom }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('Serper.dev API key is required.');
  }

  const resp = await fetch('https://google.serper.dev/maps', {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey.trim(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q: keyword.trim(),
      ll: `@${lat.toFixed(6)},${lng.toFixed(6)},${zoom}z`,
    }),
  });

  if (!resp.ok) {
    let detail = `HTTP ${resp.status}`;
    try {
      const errJson = await resp.json();
      if (errJson?.message) detail = errJson.message;
    } catch {
      // ignore non-JSON body
    }
    if (resp.status === 401 || resp.status === 403) {
      throw new Error(`Serper.dev auth error (${detail}). Check your API key or remaining credits.`);
    }
    throw new Error(`Serper.dev request failed: ${detail}`);
  }

  const data = await resp.json();
  return {
    blocked: false,
    results: parseSerperPlaces(data),
  };
}

/**
 * Query SerpApi Google Maps endpoint for a single grid coordinate.
 */
export async function scanPinViaSerpApi({ apiKey, keyword, lat, lng, zoom }) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('SerpApi API key is required.');
  }

  const params = new URLSearchParams({
    engine: 'google_maps',
    type: 'search',
    q: keyword.trim(),
    ll: `@${lat.toFixed(6)},${lng.toFixed(6)},${zoom}z`,
    hl: 'en',
    api_key: apiKey.trim(),
  });

  const resp = await fetch(`https://serpapi.com/search.json?${params.toString()}`);
  const data = await resp.json().catch(() => ({}));

  if (!resp.ok || data?.error) {
    const msg = data?.error || `HTTP ${resp.status}`;
    if (resp.status === 401 || resp.status === 403 || /invalid api key/i.test(msg)) {
      throw new Error(`SerpApi auth error: ${msg}`);
    }
    throw new Error(`SerpApi request failed: ${msg}`);
  }

  return {
    blocked: false,
    results: parseSerpApiResults(data),
  };
}
