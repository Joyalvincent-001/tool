/**
 * Internet-Wide Brand & Handle Availability Checker
 *
 * Checks a business name across:
 *   - Domains: .com, .io, .co (via RDAP + DNS NS fallback)
 *   - Social / Web Platforms: Instagram, YouTube, TikTok, X (Twitter), GitHub, Reddit
 *
 * Uses only public endpoints & standard protocols (RDAP, DNS, public profile URLs).
 * Never attempts to bypass CAPTCHAs or login walls: if a platform rate-limits or
 * blocks automated checks, it honestly returns `status: "unverified"` with a direct
 * link so the user can verify in one click.
 */

const dns = require('dns').promises;

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const cache = new Map();

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value) {
  cache.set(key, { ts: Date.now(), value });
}

function normalizeHandle(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 30);
}

function normalizeDomainLabel(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 40);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check a domain (.com, .io, .co) via RDAP first (authoritative), then DNS NS fallback.
 */
async function checkDomain(label, tld = 'com') {
  const clean = normalizeDomainLabel(label);
  const domain = `${clean}.${tld}`;
  const url = `https://${domain}`;
  if (!clean || clean.length < 2) {
    return { platform: `.${tld}`, target: domain, status: 'invalid', url };
  }

  const cached = getCached(`dom:${domain}`);
  if (cached) return cached;

  let status = 'unverified';
  let reason = 'Could not verify domain';

  // RDAP servers for TLDs with reliable public RDAP; .co uses DNS NS directly
  const rdapBase =
    tld === 'com'
      ? 'https://rdap.verisign.com/com/v1/domain/'
      : tld === 'io'
      ? 'https://rdap.nic.io/domain/'
      : null;

  if (rdapBase) {
    try {
      const res = await fetchWithTimeout(`${rdapBase}${encodeURIComponent(domain)}`, {
        headers: { Accept: 'application/rdap+json, application/json' }
      });
      if (res.status === 404) {
        status = 'available';
        reason = 'Not registered in RDAP registry';
      } else if (res.status === 200) {
        status = 'taken';
        reason = 'Registered domain (RDAP)';
      }
    } catch {
      // Fallback to DNS below
    }
  }

  if (status === 'unverified') {
    try {
      const records = await dns.resolveNs(domain);
      if (records && records.length > 0) {
        status = 'taken';
        reason = 'Active DNS nameservers found';
      }
    } catch (err) {
      if (err && (err.code === 'ENOTFOUND' || err.code === 'ENODATA')) {
        status = 'available';
        reason = 'No DNS records found';
      }
    }
  }

  const result = { platform: `.${tld}`, target: domain, status, url, reason };
  setCached(`dom:${domain}`, result);
  return result;
}

/**
 * Instagram check via public profile HTML metadata.
 * Existing profiles return <title>Name (&#064;handle) • Instagram photos and videos</title>
 * and og:title meta tags. Non-existent handles return bare <title>Instagram</title> without og:title.
 */
async function checkInstagram(rawHandle) {
  const handle = normalizeHandle(rawHandle).replace(/-/g, '');
  const url = `https://www.instagram.com/${encodeURIComponent(handle)}/`;
  if (!handle) return { platform: 'instagram', label: 'Instagram', target: `@${handle}`, status: 'invalid', url };

  const cached = getCached(`ig:${handle}`);
  if (cached) return cached;

  let status = 'unverified';
  let reason = 'Rate-limited — click to check on Instagram';

  try {
    const res = await fetchWithTimeout(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' }
    });
    if (res.status === 404) {
      status = 'available';
      reason = 'Instagram profile not found';
    } else if (res.status === 200) {
      const html = await res.text();
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const rawTitle = titleMatch ? titleMatch[1].trim() : '';
      const decodedTitle = rawTitle.replace(/&#0*64;|&commat;/gi, '@').toLowerCase();
      const hasOgTitle = /property=["']og:title["']/i.test(html);
      const lowerHtml = html.toLowerCase();

      if (
        decodedTitle.includes(`(@${handle})`) ||
        lowerHtml.includes(`"username":"${handle}"`) ||
        (hasOgTitle && decodedTitle.includes('instagram photos and videos'))
      ) {
        status = 'taken';
        reason = 'Active Instagram profile found';
      } else if (
        (decodedTitle === 'instagram' && !hasOgTitle) ||
        decodedTitle.includes('page not found') ||
        lowerHtml.includes("sorry, this page isn't available")
      ) {
        status = 'available';
        reason = 'Available on Instagram';
      }
    }
  } catch {
    // leave unverified
  }

  const result = { platform: 'instagram', label: 'Instagram', target: `@${handle}`, status, url, reason };
  setCached(`ig:${handle}`, result);
  return result;
}

/**
 * GitHub check (clean HTTP 200 vs 404).
 */
async function checkGitHub(rawHandle) {
  const handle = normalizeHandle(rawHandle).replace(/[._]/g, '');
  const url = `https://github.com/${encodeURIComponent(handle)}`;
  if (!handle) return { platform: 'github', label: 'GitHub', target: handle, status: 'invalid', url };

  const cached = getCached(`gh:${handle}`);
  if (cached) return cached;

  let status = 'unverified';
  let reason = 'Could not check GitHub';
  try {
    const res = await fetchWithTimeout(url, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'User-Agent': UA }
    });
    if (res.status === 404) {
      status = 'available';
      reason = 'Available on GitHub';
    } else if (res.status === 200) {
      status = 'taken';
      reason = 'GitHub account or org exists';
    }
  } catch {
    // leave unverified
  }

  const result = { platform: 'github', label: 'GitHub', target: `@${handle}`, status, url, reason };
  setCached(`gh:${handle}`, result);
  return result;
}

/**
 * YouTube handle check (youtube.com/@handle).
 */
async function checkYouTube(rawHandle) {
  const handle = normalizeHandle(rawHandle);
  const url = `https://www.youtube.com/@${encodeURIComponent(handle)}`;
  if (!handle) return { platform: 'youtube', label: 'YouTube', target: `@${handle}`, status: 'invalid', url };

  const cached = getCached(`yt:${handle}`);
  if (cached) return cached;

  let status = 'unverified';
  let reason = 'Could not check YouTube';
  try {
    const res = await fetchWithTimeout(url, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'User-Agent': UA }
    });
    if (res.status === 404) {
      status = 'available';
      reason = 'Available on YouTube';
    } else if (res.status === 200) {
      status = 'taken';
      reason = 'YouTube channel exists';
    }
  } catch {
    // leave unverified
  }

  const result = { platform: 'youtube', label: 'YouTube', target: `@${handle}`, status, url, reason };
  setCached(`yt:${handle}`, result);
  return result;
}

/**
 * TikTok handle check (tiktok.com/@handle).
 */
async function checkTikTok(rawHandle) {
  const handle = normalizeHandle(rawHandle).replace(/-/g, '');
  const url = `https://www.tiktok.com/@${encodeURIComponent(handle)}`;
  if (!handle) return { platform: 'tiktok', label: 'TikTok', target: `@${handle}`, status: 'invalid', url };

  const cached = getCached(`tt:${handle}`);
  if (cached) return cached;

  let status = 'unverified';
  let reason = 'Rate-limited — click to check on TikTok';
  try {
    const res = await fetchWithTimeout(url, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': UA, Accept: 'text/html' }
    });
    if (res.status === 404) {
      status = 'available';
      reason = 'Available on TikTok';
    } else if (res.status === 200) {
      const html = await res.text();
      const lower = html.toLowerCase();
      if (lower.includes(`"uniqueid":"${handle}"`) || lower.includes(`(@${handle})`)) {
        status = 'taken';
        reason = 'TikTok profile exists';
      } else if (lower.includes("couldn't find this account") || lower.includes('"statuscode":10202')) {
        status = 'available';
        reason = 'Available on TikTok';
      }
    }
  } catch {
    // leave unverified
  }

  const result = { platform: 'tiktok', label: 'TikTok', target: `@${handle}`, status, url, reason };
  setCached(`tt:${handle}`, result);
  return result;
}

/**
 * Reddit username check via public JSON endpoint.
 */
async function checkReddit(rawHandle) {
  const handle = normalizeHandle(rawHandle).replace(/\./g, '');
  const url = `https://www.reddit.com/user/${encodeURIComponent(handle)}`;
  if (!handle) return { platform: 'reddit', label: 'Reddit', target: `u/${handle}`, status: 'invalid', url };

  const cached = getCached(`rd:${handle}`);
  if (cached) return cached;

  let status = 'unverified';
  let reason = 'Could not check Reddit';
  try {
    const res = await fetchWithTimeout(
      `https://www.reddit.com/user/${encodeURIComponent(handle)}/about.json`,
      {
        headers: { 'User-Agent': 'NameGram/1.0 (brand availability checker)' }
      }
    );
    if (res.status === 404) {
      status = 'available';
      reason = 'Available on Reddit';
    } else if (res.status === 200) {
      const json = await res.json();
      if (json?.data?.name) {
        status = 'taken';
        reason = 'Reddit account exists';
      }
    }
  } catch {
    // leave unverified
  }

  const result = { platform: 'reddit', label: 'Reddit', target: `u/${handle}`, status, url, reason };
  setCached(`rd:${handle}`, result);
  return result;
}

/**
 * X / Twitter check (X often requires login for automated requests; returns honest unverified if gated).
 */
async function checkX(rawHandle) {
  const handle = normalizeHandle(rawHandle).replace(/[.-]/g, '').slice(0, 15);
  const url = `https://x.com/${encodeURIComponent(handle)}`;
  if (!handle) return { platform: 'x', label: 'X', target: `@${handle}`, status: 'invalid', url };

  const cached = getCached(`x:${handle}`);
  if (cached) return cached;

  let status = 'unverified';
  let reason = 'Click to verify directly on X';
  try {
    // Public syndication profile check (lightweight, no login bypass)
    const res = await fetchWithTimeout(
      `https://cdn.syndication.twimg.com/widgets/followbutton/info.json?screen_names=${encodeURIComponent(handle)}`,
      { headers: { 'User-Agent': UA } }
    );
    if (res.status === 200) {
      const json = await res.json();
      if (Array.isArray(json)) {
        if (json.length > 0 && json[0].screen_name?.toLowerCase() === handle) {
          status = 'taken';
          reason = `Taken by ${json[0].name || '@' + handle}`;
        } else if (json.length === 0) {
          status = 'available';
          reason = 'Not found on X';
        }
      }
    }
  } catch {
    // leave unverified
  }

  const result = { platform: 'x', label: 'X', target: `@${handle}`, status, url, reason };
  setCached(`x:${handle}`, result);
  return result;
}

/**
 * Run a full internet-wide availability check for a single handle/brand name.
 */
async function checkAllInternet(rawHandle) {
  const handle = normalizeHandle(rawHandle);
  const domainLabel = normalizeDomainLabel(rawHandle);

  const [com, io, co, instagram, youtube, tiktok, x, github, reddit] = await Promise.all([
    checkDomain(domainLabel, 'com'),
    checkDomain(domainLabel, 'io'),
    checkDomain(domainLabel, 'co'),
    checkInstagram(handle),
    checkYouTube(handle),
    checkTikTok(handle),
    checkX(handle),
    checkGitHub(handle),
    checkReddit(handle)
  ]);

  const checks = {
    com,
    io,
    co,
    instagram,
    youtube,
    tiktok,
    x,
    github,
    reddit
  };

  const allList = Object.values(checks);
  const availableCount = allList.filter(c => c.status === 'available').length;
  const takenCount = allList.filter(c => c.status === 'taken').length;
  const unverifiedCount = allList.filter(c => c.status === 'unverified').length;

  // Overall verdict
  let overall = 'unverified';
  if (takenCount === 0 && availableCount > 0) {
    overall = 'available';
  } else if (takenCount > 0 && availableCount > 0) {
    overall = 'partial';
  } else if (takenCount > 0 && availableCount === 0) {
    overall = 'taken';
  }

  // Flag if primary brand anchors (.com or Instagram) are taken
  const needsAlternative = com.status === 'taken' || instagram.status === 'taken' || takenCount >= 3;

  return {
    handle,
    domainLabel,
    overall,
    needsAlternative,
    summary: {
      available: availableCount,
      taken: takenCount,
      unverified: unverifiedCount,
      total: allList.length
    },
    checks,
    checkedAt: new Date().toISOString()
  };
}

/**
 * Concurrency-limited batch checker across the internet for multiple generated names.
 */
async function checkBatchInternet(handles, concurrency = 3) {
  const unique = [...new Set(handles.map(normalizeHandle).filter(Boolean))];
  const results = {};
  let idx = 0;

  async function worker() {
    while (idx < unique.length) {
      const current = unique[idx++];
      results[current] = await checkAllInternet(current);
      await new Promise(r => setTimeout(r, 100));
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, unique.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

/**
 * Check alternative handles across the internet to find the cleanest free options.
 */
async function findAvailableAlternatives(altHandles, maxFound = 3, maxChecks = 5) {
  const found = [];
  const checked = [];
  for (const h of altHandles.slice(0, maxChecks)) {
    const res = await checkAllInternet(h);
    checked.push(res);
    if (!res.needsAlternative && res.summary.available > 0) {
      found.push(res);
      if (found.length >= maxFound) break;
    }
    await new Promise(r => setTimeout(r, 100));
  }
  return { available: found, checked };
}

module.exports = {
  checkAllInternet,
  checkBatchInternet,
  findAvailableAlternatives,
  normalizeHandle
};
