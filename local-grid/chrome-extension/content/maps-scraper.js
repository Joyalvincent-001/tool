/**
 * Google Maps DOM Scraper (executed via chrome.scripting.executeScript)
 *
 * Self-contained functions that run inside a Google Maps tab to:
 * 1) Auto-detect the currently viewed Google Business Profile (name, coords, FTID)
 * 2) Scrape up to 20 organic search results at the current map coordinate,
 *    filtering out Sponsored/Ad listings and detecting consent/CAPTCHA gates.
 */

export function detectCurrentMapsPlace() {
  const url = window.location.href;
  const h1 =
    document.querySelector('h1.DUwDvf') ||
    document.querySelector('div[role="main"] h1') ||
    document.querySelector('h1');

  const rawName = h1 ? h1.textContent.trim() : '';
  const name =
    rawName && !/^results$/i.test(rawName) && !/^google maps$/i.test(rawName)
      ? rawName
      : '';

  let lat = null;
  let lng = null;
  const pinMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch) {
    lat = Number(Number(pinMatch[1]).toFixed(6));
    lng = Number(Number(pinMatch[2]).toFixed(6));
  } else {
    const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) {
      lat = Number(Number(atMatch[1]).toFixed(6));
      lng = Number(Number(atMatch[2]).toFixed(6));
    }
  }

  const ftidMatch = url.match(/!1s(0x[0-9a-fA-F]+:0x[0-9a-fA-F]+)/);
  const ftid = ftidMatch ? ftidMatch[1].toLowerCase() : null;

  return {
    isMaps: /google\.[^/]+\/maps/i.test(url),
    url,
    name,
    lat,
    lng,
    ftid,
  };
}

/**
 * Scrape up to 20 organic Google Maps listings from the current search page.
 * Must be self-contained because chrome.scripting.executeScript serializes it.
 *
 * @param {{ maxResults?: number, waitTimeoutMs?: number }} config
 */
export async function scrapeMapsResultsAtPin(config = {}) {
  const maxResults = config.maxResults || 20;
  const waitTimeoutMs = config.waitTimeoutMs || 14000;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function checkBlocked() {
    const href = window.location.href.toLowerCase();
    const title = (document.title || '').toLowerCase();
    const bodyText = (document.body?.innerText || '').slice(0, 1500).toLowerCase();

    if (href.includes('consent.google.')) {
      return 'Google cookie consent screen appeared. Please accept it in the scanner tab, then resume.';
    }
    if (
      href.includes('/sorry/') ||
      title.includes('unusual traffic') ||
      bodyText.includes('unusual traffic from your computer network') ||
      document.querySelector('iframe[src*="recaptcha"], #captcha-form')
    ) {
      return 'Google asked for verification (CAPTCHA / unusual traffic). Please complete it in the scanner tab, then resume.';
    }
    return null;
  }

  function isSponsoredCard(card) {
    // Check explicit Sponsored / Ad badges inside the listing card
    const spans = card.querySelectorAll('span, div, h1, h2');
    for (const el of spans) {
      if (el.children.length > 0) continue;
      const txt = (el.textContent || '').trim();
      if (
        txt === 'Sponsored' ||
        txt === 'Ad' ||
        txt === 'Anuncio' ||
        txt === 'Annonce' ||
        txt === 'Anzeige' ||
        txt === 'Sponsorizzato'
      ) {
        return true;
      }
    }
    // Sponsored info button aria-label
    if (
      card.querySelector(
        'button[aria-label*="Sponsored" i], button[aria-label*="Why this ad" i]'
      )
    ) {
      return true;
    }
    return false;
  }

  function extractListingFromCard(card) {
    const link = card.querySelector('a.hfpxzc') || card.querySelector('a[href*="/maps/place/"]');
    const url = link ? link.href : null;

    // Business name
    const nameEl =
      card.querySelector('.qBF1Pd') ||
      card.querySelector('.fontHeadlineSmall') ||
      card.querySelector('[role="heading"]');
    let name = nameEl ? nameEl.textContent.trim() : '';
    if (!name && link) {
      name = (link.getAttribute('aria-label') || '').trim();
    }
    if (!name) return null;

    // Rating & review count
    let rating = null;
    let reviews = null;
    const ratingSpan = card.querySelector('span[role="img"][aria-label*="star" i]');
    if (ratingSpan) {
      const aria = ratingSpan.getAttribute('aria-label') || '';
      const rMatch = aria.match(/(\d+(?:\.\d+)?)\s*star/i);
      if (rMatch) rating = Number(rMatch[1]);
      const revMatch = aria.match(/([\d,]+)\s*review/i);
      if (revMatch) reviews = Number(revMatch[1].replace(/,/g, ''));
    }
    if (rating === null) {
      const numEl = card.querySelector('.MW4etd');
      if (numEl) {
        const parsed = Number(numEl.textContent.trim());
        if (Number.isFinite(parsed)) rating = parsed;
      }
    }
    if (reviews === null) {
      const revEl = card.querySelector('.UY7F9');
      if (revEl) {
        const cleaned = revEl.textContent.replace(/[^0-9]/g, '');
        if (cleaned) reviews = Number(cleaned);
      }
    }

    // Category / address snippet from secondary metadata rows
    let category = null;
    const infoRows = card.querySelectorAll('.W4Efsd');
    for (const row of infoRows) {
      const text = (row.textContent || '').trim();
      if (!text || /^\d\.\d/.test(text)) continue;
      const firstPart = text.split('·')[0].trim();
      if (firstPart && firstPart.length > 1 && firstPart.length < 50 && !/^\$+/.test(firstPart)) {
        category = firstPart;
        break;
      }
    }

    const ftidMatch = url ? url.match(/!1s(0x[0-9a-fA-F]+:0x[0-9a-fA-F]+)/) : null;
    const ftid = ftidMatch ? ftidMatch[1].toLowerCase() : null;

    return {
      name,
      rating,
      reviews,
      category,
      url,
      ftid,
    };
  }

  function extractSinglePlaceResult() {
    const h1 = document.querySelector('h1.DUwDvf');
    if (!h1) return null;
    const name = h1.textContent.trim();
    if (!name || /^results$/i.test(name)) return null;

    const url = window.location.href;
    const ftidMatch = url.match(/!1s(0x[0-9a-fA-F]+:0x[0-9a-fA-F]+)/);
    const ftid = ftidMatch ? ftidMatch[1].toLowerCase() : null;

    let rating = null;
    const ratingEl = document.querySelector('div.F7nice span[aria-hidden="true"]');
    if (ratingEl) {
      const parsed = Number(ratingEl.textContent.trim());
      if (Number.isFinite(parsed)) rating = parsed;
    }

    let reviews = null;
    const revEl = document.querySelector('div.F7nice span[aria-label*="review" i]');
    if (revEl) {
      const m = (revEl.getAttribute('aria-label') || '').match(/([\d,]+)/);
      if (m) reviews = Number(m[1].replace(/,/g, ''));
    }

    const catBtn = document.querySelector('button.DkEaL');
    const category = catBtn ? catBtn.textContent.trim() : null;

    return {
      rank: 1,
      name,
      rating,
      reviews,
      category,
      url,
      ftid,
    };
  }

  function collectOrganicResults(feed) {
    const cards = feed.querySelectorAll('div.Nv2PK, div[role="article"]');
    const seen = new Set();
    const results = [];

    for (const card of cards) {
      if (isSponsoredCard(card)) continue;
      const item = extractListingFromCard(card);
      if (!item) continue;

      const dedupeKey = item.ftid || item.url || item.name.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        rank: results.length + 1,
        ...item,
      });

      if (results.length >= maxResults) break;
    }
    return results;
  }

  // 1. Wait for feed, single place redirect, empty state, or block
  const start = Date.now();
  let feed = null;

  while (Date.now() - start < waitTimeoutMs) {
    const blockedReason = checkBlocked();
    if (blockedReason) {
      return { blocked: true, reason: blockedReason, results: [] };
    }

    feed = document.querySelector('div[role="feed"]');
    if (feed) {
      const cards = feed.querySelectorAll('div.Nv2PK, div[role="article"]');
      if (cards.length > 0) break;
    }

    // Check if Google Maps redirected straight to a single place page
    const single = extractSinglePlaceResult();
    if (single && !document.querySelector('div[role="feed"]')) {
      // Wait briefly to be sure a feed isn't still mounting
      await sleep(700);
      if (!document.querySelector('div[role="feed"]')) {
        return { blocked: false, results: [single] };
      }
    }

    // Check for explicit no-results state
    const bodyText = document.body?.innerText || '';
    if (
      bodyText.includes("Google Maps can't find") ||
      bodyText.includes('No results found')
    ) {
      return { blocked: false, results: [] };
    }

    await sleep(350);
  }

  const finalBlocked = checkBlocked();
  if (finalBlocked) {
    return { blocked: true, reason: finalBlocked, results: [] };
  }

  if (!feed) {
    const single = extractSinglePlaceResult();
    if (single) {
      return { blocked: false, results: [single] };
    }
    return {
      blocked: false,
      results: [],
      warning: 'Search results feed did not load within timeout.',
    };
  }

  // 2. Scroll feed to load up to 20 organic results
  let results = collectOrganicResults(feed);
  let stagnantRounds = 0;

  for (let attempt = 0; attempt < 10 && results.length < maxResults; attempt++) {
    const prevCount = results.length;
    feed.scrollTop = feed.scrollHeight;
    await sleep(650);

    const endReached =
      (feed.innerText || '').includes("You've reached the end of the list");

    results = collectOrganicResults(feed);
    if (results.length >= maxResults || endReached) break;

    if (results.length === prevCount) {
      stagnantRounds++;
      if (stagnantRounds >= 2) break;
    } else {
      stagnantRounds = 0;
    }
  }

  return {
    blocked: false,
    results: results.slice(0, maxResults),
  };
}
