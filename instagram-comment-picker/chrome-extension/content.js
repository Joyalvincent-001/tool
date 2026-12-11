(() => {
  'use strict';

  if (window.__IG_PICKER_EXT_LOADED__) return;
  window.__IG_PICKER_EXT_LOADED__ = true;

  let stopRequested = false;
  let running = false;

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
      const parts = new URL(href, location.origin).pathname.split('/').filter(Boolean);
      if (parts.length !== 1) return null;
      const c = parts[0].toLowerCase();
      if (RESERVED.has(c) || !/^[a-z0-9._]{1,30}$/.test(c)) return null;
      return c;
    } catch {
      return null;
    }
  }

  // On-page floating progress banner so progress stays visible even if popup closes
  function showBanner(text, showStopBtn) {
    let el = document.getElementById('ig-picker-ext-banner');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ig-picker-ext-banner';
      Object.assign(el.style, {
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        zIndex: '999999',
        background: '#111622',
        color: '#fff',
        border: '1px solid rgba(225,48,108,0.6)',
        borderRadius: '12px',
        padding: '12px 16px',
        fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
        fontSize: '13px',
        boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
      });
      document.body.appendChild(el);
    }
    el.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = text;
    el.appendChild(span);

    if (showStopBtn) {
      const btn = document.createElement('button');
      btn.textContent = 'Stop & Download';
      Object.assign(btn.style, {
        background: '#e1306c',
        color: '#fff',
        border: 'none',
        borderRadius: '7px',
        padding: '6px 10px',
        fontSize: '12px',
        fontWeight: '700',
        cursor: 'pointer',
      });
      btn.onclick = () => {
        stopRequested = true;
      };
      el.appendChild(btn);
    }
  }

  function hideBannerLater(ms = 4500) {
    setTimeout(() => {
      const el = document.getElementById('ig-picker-ext-banner');
      if (el) el.remove();
    }, ms);
  }

  function downloadJson(filename, obj) {
    const json = JSON.stringify(obj, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  }

  function notifyPopup(payload) {
    try {
      chrome.runtime.sendMessage({ type: 'IG_GRAB_PROGRESS', ...payload });
    } catch {}
  }

  // ---- COMMENTS GRABBER ----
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

  function findScroller(root) {
    const list = Array.from(root.querySelectorAll('div, ul')).filter((el) => {
      const s = getComputedStyle(el);
      return (
        (s.overflowY === 'auto' || s.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 30 &&
        el.querySelectorAll('a[href^="/"]').length >= 2
      );
    });
    list.sort(
      (a, b) =>
        b.querySelectorAll('time').length * 10 +
        b.querySelectorAll('a[href^="/"]').length -
        (a.querySelectorAll('time').length * 10 + a.querySelectorAll('a[href^="/"]').length)
    );
    return list[0] || document.scrollingElement || document.documentElement;
  }

  function clickLoadMore(root) {
    root.querySelectorAll('button, div[role="button"], span[role="button"]').forEach((btn) => {
      const l = (btn.getAttribute('aria-label') || btn.textContent || '').trim().toLowerCase();
      if (
        (l.includes('load more comments') ||
          l.includes('view more comments') ||
          l.includes('more comments') ||
          l === 'load more') &&
        btn.offsetParent !== null
      ) {
        try {
          btn.click();
        } catch {}
      }
    });
  }

  function cleanLines(rawText, username) {
    const UI = /^(reply|like|likes|verified|edited|see translation|see original|hide replies|view replies|view all \d+ replies|\d+\s*(like|likes|reply|replies|w|d|h|m|s|wk|hr|min|sec)s?|\d+[wdhms])$/i;
    const kept = [];
    let skipped = false;
    for (const line of String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
      const lo = line.toLowerCase();
      if (!skipped && (lo === username || lo === '@' + username)) {
        skipped = true;
        continue;
      }
      if (
        UI.test(lo) ||
        /^view\s+(all\s+)?\d*\s*repl/i.test(lo) ||
        /^liked by /i.test(lo) ||
        /^\d+\s+other/i.test(lo)
      ) {
        continue;
      }
      kept.push(line);
    }
    return kept.join(' ').replace(/\s+/g, ' ').trim();
  }

  function parseVisibleComments(root) {
    const out = [];
    const seenPass = new Set();

    for (const timeEl of root.querySelectorAll('time')) {
      if (timeEl.closest('header')) continue;
      let row = timeEl.parentElement;
      for (let i = 0; i < 8 && row && row !== root; i++) {
        if (Array.from(row.querySelectorAll('a[href^="/"]')).some((a) => extractHandle(a.getAttribute('href')))) {
          const p = row.parentElement;
          if (
            row.querySelectorAll('time').length <= 1 &&
            p &&
            p !== root &&
            p.querySelectorAll('time').length <= 1 &&
            p.innerText.length > row.innerText.length
          ) {
            row = p;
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
      const comment = cleanLines(row.innerText, username);
      if (!comment) continue;
      const k = `${username}::${comment}`;
      if (seenPass.has(k)) continue;
      seenPass.add(k);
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

    if (out.length === 0) {
      for (const li of root.querySelectorAll('ul li')) {
        if (li.closest('header')) continue;
        const links = Array.from(li.querySelectorAll('a[href^="/"]'))
          .map((a) => extractHandle(a.getAttribute('href')))
          .filter(Boolean);
        if (!links.length) continue;
        const username = links[0];
        const comment = cleanLines(li.innerText, username);
        if (!comment) continue;
        const k = `${username}::${comment}`;
        if (seenPass.has(k)) continue;
        seenPass.add(k);
        const mentions = Array.from(
          new Set((comment.match(/@[a-zA-Z0-9._]{1,30}/g) || []).map(cleanHandle))
        );
        out.push({ username, comment, timestamp: '', mentions });
      }
    }

    return out;
  }

  async function runGrabComments() {
    if (running) return;
    running = true;
    stopRequested = false;

    const root = getPostRoot();
    const videoAccounts = detectVideoAccounts(root);
    const scroller = findScroller(root);
    const seen = new Map();
    let stale = 0;

    for (let round = 1; round <= 100; round++) {
      if (stopRequested) break;
      const before = seen.size;
      for (const item of parseVisibleComments(root)) {
        const k = `${item.username}::${item.comment}`;
        if (!seen.has(k)) seen.set(k, item);
      }
      const added = seen.size - before;
      const msg = `Grabbing comments... ${seen.size} found (round ${round})`;
      showBanner(msg, true);
      notifyPopup({ running: true, title: 'Grabbing Comments', detail: msg });

      stale = added === 0 ? stale + 1 : 0;
      if (stale >= 5) break;

      clickLoadMore(root);
      if (scroller && typeof scroller.scrollTop === 'number') {
        scroller.scrollTop = scroller.scrollHeight;
      }
      await sleep(1100);
    }

    const m = location.pathname.match(/\/(?:reel|reels|p|tv)\/([^/?#]+)/i);
    const shortcode = m ? m[1] : 'post';
    const comments = Array.from(seen.values());
    const filename = `ig-comments-${shortcode}.json`;

    downloadJson(filename, {
      source: 'ig-comment-grabber-ext',
      postUrl: location.href,
      shortcode,
      exportedAt: new Date().toISOString(),
      videoAccounts,
      totalComments: comments.length,
      comments,
    });

    const doneMsg = `Done! Downloaded ${comments.length} comments → ${filename}`;
    showBanner(doneMsg, false);
    hideBannerLater();
    notifyPopup({ running: false, done: true, title: 'Download Complete', detail: doneMsg });
    running = false;
  }

  function appearsAfterSuggestedHeading(el, dialog) {
    const nodes = dialog.querySelectorAll('h1, h2, h3, h4, h5, h6, span, div');
    for (const node of nodes) {
      if (node.children.length > 0 && !/^H[1-6]$/.test(node.tagName)) continue;
      const t = (node.textContent || '').trim();
      if (/^suggested for you$/i.test(t)) {
        if ((node.compareDocumentPosition(el) & 4) !== 0) return true;
      }
    }
    return false;
  }

  function setNativeInputValue(input, value) {
    const proto = window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ---- 111K+ SAFE CANDIDATE VERIFIER (USES INSTAGRAM FOLLOWERS SEARCH) ----
  async function runVerifyCandidates(handles) {
    if (running) return;
    const dialog = document.querySelector('div[role="dialog"]');
    if (!dialog) {
      const err = 'Open the organizer\'s Followers popup on Instagram first, then click Check.';
      showBanner(err, false);
      hideBannerLater(4500);
      notifyPopup({ running: false, error: true, title: 'Followers Popup Not Open', detail: err });
      return;
    }

    const searchInput = dialog.querySelector('input[placeholder*="Search" i], input[aria-label*="Search" i], input[type="text"]');
    if (!searchInput) {
      const err = 'Could not find the Search box inside the Followers popup.';
      showBanner(err, false);
      hideBannerLater(4500);
      notifyPopup({ running: false, error: true, title: 'Search Box Not Found', detail: err });
      return;
    }

    running = true;
    stopRequested = false;

    const account = (location.pathname.split('/').filter(Boolean)[0] || 'organizer').toLowerCase();
    const results = [];
    const confirmedFollowers = [];

    for (let i = 0; i < handles.length; i++) {
      if (stopRequested) break;
      const target = cleanHandle(handles[i]);
      if (!target) continue;

      const msg = `Checking @${target} in @${account}'s followers (${i + 1}/${handles.length})...`;
      showBanner(msg, true);
      notifyPopup({ running: true, title: 'Checking Followers', detail: msg, verifyResults: results });

      searchInput.focus();
      setNativeInputValue(searchInput, target);
      await sleep(1600);

      let found = false;
      const links = dialog.querySelectorAll('a[href^="/"]');
      for (const a of links) {
        if (appearsAfterSuggestedHeading(a, dialog)) continue;
        const h = extractHandle(a.getAttribute('href'));
        if (h === target) {
          found = true;
          break;
        }
      }

      results.push({ handle: target, follows: found });
      if (found) confirmedFollowers.push(target);

      setNativeInputValue(searchInput, '');
      await sleep(500);
    }

    if (confirmedFollowers.length > 0) {
      const filename = `ig-followers-${account}-verified.json`;
      downloadJson(filename, {
        source: 'ig-followers-verifier-ext',
        account,
        exportedAt: new Date().toISOString(),
        checkedCount: results.length,
        totalFollowers: confirmedFollowers.length,
        followers: confirmedFollowers,
        results,
      });
    }

    const summary = `Checked ${results.length} user(s) on @${account}: ${confirmedFollowers.length} following.`;
    showBanner(summary, false);
    hideBannerLater(5000);
    notifyPopup({
      running: false,
      done: true,
      title: 'Verification Complete',
      detail: summary,
      verifyResults: results,
    });
    running = false;
  }

  // ---- FOLLOWERS GRABBER ----
  async function runGrabFollowers() {
    if (running) return;
    const dialog = document.querySelector('div[role="dialog"]');
    if (!dialog) {
      const err = 'Open the Followers popup on a profile first, then click Grab Followers.';
      showBanner(err, false);
      hideBannerLater(4000);
      notifyPopup({ running: false, error: true, title: 'Followers Popup Not Open', detail: err });
      return;
    }

    running = true;
    stopRequested = false;

    const scrollBox =
      Array.from(dialog.querySelectorAll('div'))
        .filter((el) => {
          const s = getComputedStyle(el);
          return (
            (s.overflowY === 'auto' || s.overflowY === 'scroll') &&
            el.scrollHeight > el.clientHeight + 20
          );
        })
        .sort((a, b) => b.scrollHeight - a.scrollHeight)[0] || dialog;

    const account = (location.pathname.split('/').filter(Boolean)[0] || 'account').toLowerCase();
    const followers = new Set();
    let stale = 0;

    for (let round = 1; round <= 200; round++) {
      if (stopRequested) break;
      const before = followers.size;
      dialog.querySelectorAll('a[href^="/"]').forEach((a) => {
        if (appearsAfterSuggestedHeading(a, dialog)) return;
        const h = extractHandle(a.getAttribute('href'));
        if (h && h !== account) followers.add(h);
      });
      const added = followers.size - before;
      const msg = `Grabbing @${account}'s followers... ${followers.size} found`;
      showBanner(msg, true);
      notifyPopup({ running: true, title: 'Grabbing Followers', detail: msg });

      stale = added === 0 ? stale + 1 : 0;
      if (stale >= 6) break;

      scrollBox.scrollTop = scrollBox.scrollHeight;
      await sleep(1250);
    }

    const list = Array.from(followers).sort();
    const filename = `ig-followers-${account}.json`;
    downloadJson(filename, {
      source: 'ig-followers-grabber-ext',
      account,
      exportedAt: new Date().toISOString(),
      totalFollowers: list.length,
      followers: list,
    });

    const doneMsg = `Done! Downloaded ${list.length} followers → ${filename}`;
    showBanner(doneMsg, false);
    hideBannerLater();
    notifyPopup({ running: false, done: true, title: 'Download Complete', detail: doneMsg });
    running = false;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'START_GRAB_COMMENTS') {
      runGrabComments();
      sendResponse({ ok: true });
    } else if (msg.type === 'START_GRAB_FOLLOWERS') {
      runGrabFollowers();
      sendResponse({ ok: true });
    } else if (msg.type === 'START_VERIFY_CANDIDATES') {
      runVerifyCandidates(Array.isArray(msg.handles) ? msg.handles : []);
      sendResponse({ ok: true });
    } else if (msg.type === 'STOP_GRAB') {
      stopRequested = true;
      sendResponse({ ok: true });
    }
  });
})();
