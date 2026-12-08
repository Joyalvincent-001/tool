/**
 * Instagram Reel / Post Comment Grabber (v2 — resilient DOM parser)
 * -----------------------------------------------------------------
 * How to use:
 * 1. Open the Instagram Reel or Post in Chrome/Safari on desktop.
 * 2. Open DevTools Console (Right-click -> Inspect -> Console).
 * 3. Paste this entire script and press Enter.
 * 4. To stop early at any time, type:  window.STOP_IG_GRAB = true
 */
(async function grabInstagramComments() {
  window.STOP_IG_GRAB = false;

  const CONFIG = {
    maxScrollRounds: 100,
    delayMs: 1200,
    maxStaleRounds: 5,
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cleanHandle = (h) =>
    (h || '').trim().replace(/^@+/, '').replace(/\/+$/, '').toLowerCase();

  const RESERVED = new Set([
    'p', 'reel', 'reels', 'tv', 'explore', 'accounts', 'direct',
    'stories', 'audio', 'tags', 'locations', 'about', 'legal',
    'developer', 'privacy', 'terms', 'session', 'challenge', 'api',
    'reels_tab', 'tagged', 'followers', 'following',
  ]);

  function extractHandle(href) {
    if (!href) return null;
    try {
      const url = new URL(href, location.origin);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length !== 1) return null;
      const c = parts[0].toLowerCase();
      if (RESERVED.has(c) || !/^[a-z0-9._]{1,30}$/.test(c)) return null;
      return c;
    } catch {
      return null;
    }
  }

  function getPostRoot() {
    return (
      document.querySelector('div[role="dialog"] article') ||
      document.querySelector('div[role="dialog"]') ||
      document.querySelector('article') ||
      document.querySelector('main') ||
      document.body
    );
  }

  function detectVideoAccounts(root) {
    const accounts = new Set();
    const header = root.querySelector('header') || document.querySelector('article header');
    if (header) {
      header.querySelectorAll('a[href^="/"]').forEach((a) => {
        const h = extractHandle(a.getAttribute('href'));
        if (h) accounts.add(h);
      });
    }
    return Array.from(accounts);
  }

  function findScrollContainer(root) {
    const candidates = Array.from(root.querySelectorAll('div, ul')).filter((el) => {
      const s = getComputedStyle(el);
      const scrollable =
        (s.overflowY === 'auto' || s.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 30;
      if (!scrollable) return false;
      return el.querySelectorAll('a[href^="/"]').length >= 2;
    });
    candidates.sort((a, b) => {
      const scoreA = a.querySelectorAll('time').length * 10 + a.querySelectorAll('a[href^="/"]').length;
      const scoreB = b.querySelectorAll('time').length * 10 + b.querySelectorAll('a[href^="/"]').length;
      return scoreB - scoreA;
    });
    return candidates[0] || document.scrollingElement || document.documentElement;
  }

  function clickLoadMore(root) {
    let clicked = 0;
    root.querySelectorAll('button, div[role="button"], span[role="button"]').forEach((btn) => {
      const label = (btn.getAttribute('aria-label') || btn.textContent || '').trim().toLowerCase();
      if (
        (label.includes('load more comments') ||
          label.includes('view more comments') ||
          label.includes('more comments') ||
          label === 'load more') &&
        btn.offsetParent !== null
      ) {
        try {
          btn.click();
          clicked++;
        } catch {}
      }
    });
    return clicked;
  }

  function cleanCommentLines(rawText, username) {
    const UI_LINE = /^(reply|like|likes|verified|edited|see translation|see original|hide replies|view replies|view all \d+ replies|\d+\s*(like|likes|reply|replies|w|d|h|m|s|wk|hr|min|sec)s?|\d+[wdhms])$/i;
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const kept = [];
    let skippedFirstUser = false;
    for (const line of lines) {
      const lower = line.toLowerCase();
      if (!skippedFirstUser && (lower === username || lower === `@${username}`)) {
        skippedFirstUser = true;
        continue;
      }
      if (UI_LINE.test(lower)) continue;
      if (/^view\s+(all\s+)?\d*\s*repl/i.test(lower)) continue;
      if (/^liked by /i.test(lower)) continue;
      if (/^\d+\s+other/i.test(lower)) continue;
      kept.push(line);
    }
    return kept.join(' ').replace(/\s+/g, ' ').trim();
  }

  function parseVisibleComments(root) {
    const out = [];
    const seenInPass = new Set();

    // Strategy 1: Anchor on <time> elements inside the post/dialog
    const timeEls = Array.from(root.querySelectorAll('time'));
    for (const timeEl of timeEls) {
      if (timeEl.closest('header')) continue;
      // Walk up until we find a container that includes a profile link
      let row = timeEl.parentElement;
      for (let i = 0; i < 8 && row && row !== root; i++) {
        const hasProfile = Array.from(row.querySelectorAll('a[href^="/"]')).some((a) =>
          extractHandle(a.getAttribute('href'))
        );
        // Stop before we climb into a container holding multiple <time> elements (a list of comments)
        if (hasProfile) {
          if (row.querySelectorAll('time').length <= 1) {
            // Check if parent also has <= 1 time and more text (sometimes username is in a sibling wrapper)
            const parent = row.parentElement;
            if (parent && parent !== root && parent.querySelectorAll('time').length <= 1 && parent.innerText.length > row.innerText.length) {
              row = parent;
            }
          }
          break;
        }
        row = row.parentElement;
      }
      if (!row || row === root || row.querySelectorAll('time').length > 2) continue;

      const links = Array.from(row.querySelectorAll('a[href^="/"]'))
        .map((a) => extractHandle(a.getAttribute('href')))
        .filter(Boolean);
      if (!links.length) continue;

      const username = links[0];
      const comment = cleanCommentLines(row.innerText, username);
      if (!comment) continue;

      const key = `${username}::${comment}`;
      if (seenInPass.has(key)) continue;
      seenInPass.add(key);

      const mentions = Array.from(
        new Set((comment.match(/@[a-zA-Z0-9._]{1,30}/g) || []).map(cleanHandle))
      );
      out.push({
        username,
        comment,
        timestamp: timeEl.getAttribute('datetime') || timeEl.textContent.trim(),
        mentions,
      });
    }

    // Strategy 2: Fallback for <li> items if Strategy 1 found nothing
    if (out.length === 0) {
      for (const li of root.querySelectorAll('ul li')) {
        if (li.closest('header')) continue;
        const links = Array.from(li.querySelectorAll('a[href^="/"]'))
          .map((a) => extractHandle(a.getAttribute('href')))
          .filter(Boolean);
        if (!links.length) continue;
        const username = links[0];
        const comment = cleanCommentLines(li.innerText, username);
        if (!comment) continue;
        const key = `${username}::${comment}`;
        if (seenInPass.has(key)) continue;
        seenInPass.add(key);
        const mentions = Array.from(
          new Set((comment.match(/@[a-zA-Z0-9._]{1,30}/g) || []).map(cleanHandle))
        );
        out.push({ username, comment, timestamp: '', mentions });
      }
    }

    return out;
  }

  console.log('%c[IG Comment Grabber v2] Starting...', 'color:#ff6b6b;font-weight:bold;font-size:13px');
  console.log('Tip: Run `window.STOP_IG_GRAB = true` at any time to stop and download.');

  const root = getPostRoot();
  const videoAccounts = detectVideoAccounts(root);
  const scroller = findScrollContainer(root);
  const seen = new Map();

  let stale = 0;
  for (let round = 1; round <= CONFIG.maxScrollRounds; round++) {
    if (window.STOP_IG_GRAB) {
      console.log('[IG Comment Grabber] Stopped by user.');
      break;
    }

    const before = seen.size;
    for (const item of parseVisibleComments(root)) {
      const k = `${item.username}::${item.comment}`;
      if (!seen.has(k)) seen.set(k, item);
    }

    const added = seen.size - before;
    console.log(`[Round ${round}] Collected ${seen.size} comments (+${added} new)`);

    stale = added === 0 ? stale + 1 : 0;
    if (stale >= CONFIG.maxStaleRounds) break;

    clickLoadMore(root);
    if (scroller && typeof scroller.scrollTop === 'number') {
      scroller.scrollTop = scroller.scrollHeight;
    }
    await sleep(CONFIG.delayMs);
  }

  const m = location.pathname.match(/\/(?:reel|reels|p|tv)\/([^/?#]+)/i);
  const shortcode = m ? m[1] : 'post';
  const comments = Array.from(seen.values());

  const payload = {
    source: 'ig-comment-grabber-v2',
    postUrl: location.href,
    shortcode,
    exportedAt: new Date().toISOString(),
    videoAccounts,
    totalComments: comments.length,
    comments,
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ig-comments-${shortcode}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);

  try {
    await navigator.clipboard.writeText(json);
    console.log(`%c[IG Comment Grabber] Done! Downloaded & copied ${comments.length} comments.`, 'color:#22c55e;font-weight:bold');
  } catch {
    console.log(`%c[IG Comment Grabber] Done! Downloaded ${comments.length} comments.`, 'color:#22c55e;font-weight:bold');
  }
  console.log('Video accounts detected:', videoAccounts);
  return payload;
})();
