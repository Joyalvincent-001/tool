/**
 * Business Matching & Normalization Engine
 *
 * Matches a target Google Business Profile against organic listings scraped
 * from Google Maps search results using Place ID / FTID / CID when available,
 * falling back to normalized and token-based fuzzy name matching.
 */

const LEGAL_SUFFIXES = new Set([
  'llc',
  'inc',
  'ltd',
  'corp',
  'co',
  'company',
  'plc',
  'llp',
  'pc',
  'pa',
  'the',
]);

/**
 * Normalize a business name for comparison.
 * @param {string} name
 * @returns {string}
 */
export function normalizeBusinessName(name) {
  if (!name || typeof name !== 'string') return '';
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract significant tokens from a business name.
 * @param {string} name
 * @returns {string[]}
 */
export function tokenizeName(name) {
  return normalizeBusinessName(name)
    .split(' ')
    .filter((t) => t.length > 0 && !LEGAL_SUFFIXES.has(t));
}

/**
 * Extract Google Maps Place FTID (e.g. 0x89c259a9b3117469:0xd134e199a405a163)
 * from a Google Maps place URL.
 * @param {string} url
 * @returns {string|null}
 */
export function extractFtidFromUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const match = url.match(/!1s(0x[0-9a-fA-F]+:0x[0-9a-fA-F]+)/);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Extract @lat,lng from a Google Maps URL.
 * @param {string} url
 * @returns {{ lat: number, lng: number }|null}
 */
export function extractCoordsFromMapsUrl(url) {
  if (!url || typeof url !== 'string') return null;
  // Prefer exact place pin coordinates (!3dLAT!4dLNG) over viewport center (@LAT,LNG)
  const pinMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch) {
    return {
      lat: Number(Number(pinMatch[1]).toFixed(6)),
      lng: Number(Number(pinMatch[2]).toFixed(6)),
    };
  }
  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) {
    return {
      lat: Number(Number(atMatch[1]).toFixed(6)),
      lng: Number(Number(atMatch[2]).toFixed(6)),
    };
  }
  return null;
}

/**
 * Determine whether a scraped Google Maps listing matches the target business.
 *
 * @param {object} target
 * @param {string} target.name
 * @param {string|null} [target.ftid]
 * @param {object} listing
 * @param {string} listing.name
 * @param {string|null} [listing.ftid]
 * @param {string|null} [listing.url]
 * @returns {boolean}
 */
export function isTargetBusinessMatch(target, listing) {
  if (!target || !listing) return false;

  // 1. Exact FTID / Place identifier match (highest confidence)
  const targetFtid = target.ftid ? target.ftid.toLowerCase() : null;
  const listingFtid =
    (listing.ftid ? listing.ftid.toLowerCase() : null) ||
    extractFtidFromUrl(listing.url);

  if (targetFtid && listingFtid && targetFtid === listingFtid) {
    return true;
  }

  // 2. Normalized exact name match
  const normTarget = normalizeBusinessName(target.name);
  const normListing = normalizeBusinessName(listing.name);
  if (!normTarget || !normListing) return false;
  if (normTarget === normListing) return true;

  // 3. Prefix/substring match when target is substantial (>= 5 chars)
  // Handles Google Maps appending branch/city names like "Joe's Pizza - Midtown"
  if (normTarget.length >= 5) {
    if (
      normListing.startsWith(normTarget + ' ') ||
      normTarget.startsWith(normListing + ' ')
    ) {
      return true;
    }
  }

  // 4. Token overlap (Jaccard / containment)
  const targetTokens = tokenizeName(target.name);
  const listingTokens = tokenizeName(listing.name);
  if (targetTokens.length === 0 || listingTokens.length === 0) return false;

  const listingSet = new Set(listingTokens);
  let overlap = 0;
  for (const t of targetTokens) {
    if (listingSet.has(t)) overlap++;
  }

  const targetCoverage = overlap / targetTokens.length;
  const listingCoverage = overlap / listingTokens.length;

  // All target tokens present in listing and reasonable overlap overall
  if (targetTokens.length >= 2 && targetCoverage === 1 && listingCoverage >= 0.6) {
    return true;
  }
  if (targetTokens.length >= 3 && targetCoverage >= 0.8 && listingCoverage >= 0.75) {
    return true;
  }

  return false;
}

/**
 * Find the target business's rank (1-20) within a pin's organic results list.
 * Returns null if not found in the Top 20.
 *
 * @param {object} target
 * @param {Array<object>} results
 * @returns {number|null}
 */
export function findRankInResults(target, results) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const top20 = results.slice(0, 20);
  for (let i = 0; i < top20.length; i++) {
    if (isTargetBusinessMatch(target, top20[i])) {
      return top20[i].rank ?? i + 1;
    }
  }
  return null;
}

/**
 * Build a stable deduplication key for a business across pins.
 * @param {object} listing
 * @returns {string}
 */
export function getCompetitorKey(listing) {
  const ftid =
    (listing.ftid ? listing.ftid.toLowerCase() : null) ||
    extractFtidFromUrl(listing.url);
  if (ftid) return `ftid:${ftid}`;
  return `name:${normalizeBusinessName(listing.name)}`;
}
