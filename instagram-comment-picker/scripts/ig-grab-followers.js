/**
 * Instagram Followers List Grabber
 * --------------------------------
 * How to use:
 * 1. Go to the Instagram profile of one of the people in the video (instagram.com/<username>/).
 * 2. Click "Followers" to open the Followers popup dialog.
 * 3. Open DevTools Console (Cmd + Option + J on Mac, Ctrl + Shift + J on Windows).
 * 4. Paste this entire script and press Enter.
 * 5. To stop early at any time, type:  window.STOP_IG_GRAB = true
 *
 * Output:
 * - Downloads `ig-followers-<username>.json`
 * - Copies the JSON to your clipboard (if permitted)
 * - Drop this file into the matching account card in the Comment Picker web app.
 */
(async function grabInstagramFollowers() {
  window.STOP_IG_GRAB = false;

  const CONFIG = {
    maxScrollRounds: 200,     // Safety cap
    delayMs: 1300,            // Polite delay so Instagram does not rate-limit you
    maxStaleRounds: 6,        // Stop after N rounds with no new usernames
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const RESERVED_PATHS = new Set([
    'p', 'reel', 'reels', 'tv', 'explore', 'accounts', 'direct',
    'stories', 'audio', 'tags', 'locations', 'about', 'legal',
  ]);

  function getProfileUsername() {
    const parts = location.pathname.split('/').filter(Boolean);
    return (parts[0] || 'account').toLowerCase();
  }

  function extractHandle(href) {
    if (!href) return null;
    try {
      const url = new URL(href, location.origin);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length !== 1) return null;
      const h = parts[0].toLowerCase();
      if (RESERVED_PATHS.has(h)) return null;
      if (!/^[a-z0-9._]{1,30}$/.test(h)) return null;
      return h;
    } catch {
      return null;
    }
  }

  // Locate the Followers modal dialog and its scrollable list
  const dialog = document.querySelector('div[role="dialog"]');
  if (!dialog) {
    console.error('[IG Followers Grabber] Could not find an open Followers popup dialog. Click "Followers" on the profile first, then run this script again.');
    return;
  }

  function findScrollableBox(root) {
    const divs = Array.from(root.querySelectorAll('div'));
    const scrollables = divs.filter((el) => {
      const s = getComputedStyle(el);
      return (
        (s.overflowY === 'auto' || s.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 20
      );
    });
    scrollables.sort((a, b) => b.scrollHeight - a.scrollHeight);
    return scrollables[0] || root;
  }

  const account = getProfileUsername();
  const scrollBox = findScrollableBox(dialog);
  const followers = new Set();

  console.log(`%c[IG Followers Grabber] Grabbing followers for @${account}...`, 'color:#38bdf8;font-weight:bold;font-size:13px');
  console.log('Tip: Run `window.STOP_IG_GRAB = true` at any time to stop and export.');

  let staleRounds = 0;
  for (let round = 1; round <= CONFIG.maxScrollRounds; round++) {
    if (window.STOP_IG_GRAB) {
      console.log('[IG Followers Grabber] Stopped by user.');
      break;
    }

    const before = followers.size;
    dialog.querySelectorAll('a[href^="/"]').forEach((a) => {
      const h = extractHandle(a.getAttribute('href'));
      if (h && h !== account) {
        followers.add(h);
      }
    });

    const added = followers.size - before;
    console.log(`[Round ${round}] Collected ${followers.size} followers (+${added} new)`);

    if (added === 0) {
      staleRounds++;
    } else {
      staleRounds = 0;
    }

    if (staleRounds >= CONFIG.maxStaleRounds) {
      console.log('[IG Followers Grabber] Reached end of list (or Instagram paused loading). Finishing...');
      break;
    }

    scrollBox.scrollTop = scrollBox.scrollHeight;
    await sleep(CONFIG.delayMs);
  }

  const list = Array.from(followers).sort();
  const payload = {
    source: 'ig-followers-grabber',
    account,
    exportedAt: new Date().toISOString(),
    totalFollowers: list.length,
    followers: list,
  };

  const json = JSON.stringify(payload, null, 2);

  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ig-followers-${account}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);

  try {
    await navigator.clipboard.writeText(json);
    console.log(`%c[IG Followers Grabber] Done! Copied & downloaded ${list.length} followers for @${account}.`, 'color:#22c55e;font-weight:bold');
  } catch {
    console.log(`%c[IG Followers Grabber] Done! Downloaded ${list.length} followers for @${account}.`, 'color:#22c55e;font-weight:bold');
  }

  return payload;
})();
