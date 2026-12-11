(() => {
  'use strict';

  // =========================================================================
  // STATE
  // =========================================================================
  const state = {
    videoUrl: '',
    // Array of { handle: string, followers: Set<string> | null }
    accounts: [],
    // Array of { id: string, username: string, comment: string, timestamp?: string, mentions: string[] }
    comments: [],
    // Set of lowercased usernames disqualified during this draw
    disqualified: new Set(),
    // Current draw results
    winners: [],   // Array of comment objects
    backups: [],   // Array of comment objects
    // Manual verification overrides: Map<`${winnerUsername}::${accountHandle}`, 'yes' | 'no' | 'unknown'>
    manualChecks: new Map(),
    soundEnabled: true,
    isSpinning: false,
    activeFollowerModalHandle: null,
  };

  // =========================================================================
  // DOM REFERENCES
  // =========================================================================
  const $ = (id) => document.getElementById(id);

  const els = {
    videoUrlInput: $('video-url-input'),
    btnOpenVideo: $('btn-open-video'),
    btnQuickCopyGrabber: $('btn-quick-copy-grabber'),
    videoUrlStatus: $('video-url-status'),

    addAccountForm: $('add-account-form'),
    accountInput: $('account-input'),
    accountsList: $('accounts-list'),

    dropzone: $('comments-dropzone'),
    fileInput: $('comments-file-input'),
    pasteArea: $('comments-paste'),
    btnParsePaste: $('btn-parse-paste'),
    btnClearComments: $('btn-clear-comments'),

    winnersCount: $('winners-count'),
    backupsCount: $('backups-count'),
    verifyMode: $('verify-mode'),
    keywordFilter: $('keyword-filter'),
    minMentions: $('min-mentions'),
    excludeUsers: $('exclude-users'),
    optDedupe: $('opt-dedupe'),
    optExcludeVideoAccounts: $('opt-exclude-video-accounts'),
    optSpinSpeed: $('opt-spin-speed'),

    statTotal: $('stat-total'),
    statUnique: $('stat-unique'),
    statEligible: $('stat-eligible'),
    statDisqualified: $('stat-disqualified'),
    poolCountInline: $('pool-count-inline'),
    poolSearch: $('pool-search'),
    poolTbody: $('pool-tbody'),

    stageTitle: $('stage-title'),
    stageSubtitle: $('stage-subtitle'),
    stageRequiredPills: $('stage-required-pills'),
    tickerShell: document.querySelector('.ticker-shell'),
    tickerUsername: $('ticker-username'),
    tickerComment: $('ticker-comment'),

    btnPick: $('btn-pick'),
    btnResetDraw: $('btn-reset-draw'),
    btnCopyResults: $('btn-copy-results'),
    btnExportAudit: $('btn-export-audit'),

    winnersSection: $('winners-section'),
    winnersGrid: $('winners-grid'),
    backupsSection: $('backups-section'),
    backupsGrid: $('backups-grid'),
    disqualifiedSection: $('disqualified-section'),
    disqualifiedList: $('disqualified-list'),
    btnClearDisqualified: $('btn-clear-disqualified'),

    btnDemo: $('btn-demo'),
    btnScripts: $('btn-scripts'),
    btnSound: $('btn-sound'),
    btnStageMode: $('btn-stage-mode'),

    followersModal: $('followers-modal'),
    modalAccountName: $('modal-account-name'),
    followersPasteInput: $('followers-paste-input'),
    btnSaveFollowersPaste: $('btn-save-followers-paste'),

    scriptsModal: $('scripts-modal'),
    previewCommentScript: $('preview-comment-script'),
    previewFollowerScript: $('preview-follower-script'),
    btnCopyCommentScript: $('btn-copy-comment-script'),
    btnCopyFollowerScript: $('btn-copy-follower-script'),

    toast: $('toast'),
    confettiCanvas: $('confetti-canvas'),
  };

  // =========================================================================
  // EMBEDDED GRABBER SCRIPTS (for 1-click Copy even on file://)
  // =========================================================================
  const COMMENT_GRABBER_SCRIPT = `(async function grabInstagramComments() {
  window.STOP_IG_GRAB = false;
  const CONFIG = { maxScrollRounds: 100, delayMs: 1200, maxStaleRounds: 5 };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cleanHandle = (h) => (h || '').trim().replace(/^@+/, '').replace(/\\/+$/, '').toLowerCase();
  const RESERVED = new Set(['p','reel','reels','tv','explore','accounts','direct','stories','audio','tags','locations','about','legal','developer','privacy','terms','session','challenge','api','reels_tab','tagged','followers','following']);

  function extractHandle(href) {
    if (!href) return null;
    try {
      const parts = new URL(href, location.origin).pathname.split('/').filter(Boolean);
      if (parts.length !== 1) return null;
      const c = parts[0].toLowerCase();
      if (RESERVED.has(c) || !/^[a-z0-9._]{1,30}$/.test(c)) return null;
      return c;
    } catch { return null; }
  }

  function getPostRoot() {
    return document.querySelector('div[role="dialog"] article') || document.querySelector('div[role="dialog"]') || document.querySelector('article') || document.querySelector('main') || document.body;
  }

  function detectVideoAccounts(root) {
    const accounts = new Set();
    const header = root.querySelector('header') || document.querySelector('article header');
    if (header) header.querySelectorAll('a[href^="/"]').forEach((a) => { const h = extractHandle(a.getAttribute('href')); if (h) accounts.add(h); });
    return Array.from(accounts);
  }

  function findScroller(root) {
    const list = Array.from(root.querySelectorAll('div, ul')).filter((el) => {
      const s = getComputedStyle(el);
      return (s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 30 && el.querySelectorAll('a[href^="/"]').length >= 2;
    });
    list.sort((a, b) => (b.querySelectorAll('time').length * 10 + b.querySelectorAll('a[href^="/"]').length) - (a.querySelectorAll('time').length * 10 + a.querySelectorAll('a[href^="/"]').length));
    return list[0] || document.scrollingElement || document.documentElement;
  }

  function clickLoadMore(root) {
    root.querySelectorAll('button, div[role="button"], span[role="button"]').forEach((btn) => {
      const l = (btn.getAttribute('aria-label') || btn.textContent || '').trim().toLowerCase();
      if ((l.includes('load more comments') || l.includes('view more comments') || l.includes('more comments') || l === 'load more') && btn.offsetParent !== null) {
        try { btn.click(); } catch {}
      }
    });
  }

  function cleanLines(rawText, username) {
    const UI = /^(reply|like|likes|verified|edited|see translation|see original|hide replies|view replies|view all \\d+ replies|\\d+\\s*(like|likes|reply|replies|w|d|h|m|s|wk|hr|min|sec)s?|\\d+[wdhms])$/i;
    const kept = [];
    let skipped = false;
    for (const line of String(rawText || '').split(/\\r?\\n/).map((l) => l.trim()).filter(Boolean)) {
      const lo = line.toLowerCase();
      if (!skipped && (lo === username || lo === '@' + username)) { skipped = true; continue; }
      if (UI.test(lo) || /^view\\s+(all\\s+)?\\d*\\s*repl/i.test(lo) || /^liked by /i.test(lo) || /^\\d+\\s+other/i.test(lo)) continue;
      kept.push(line);
    }
    return kept.join(' ').replace(/\\s+/g, ' ').trim();
  }

  function parseVisible(root) {
    const out = [];
    const seenPass = new Set();
    for (const timeEl of root.querySelectorAll('time')) {
      if (timeEl.closest('header')) continue;
      let row = timeEl.parentElement;
      for (let i = 0; i < 8 && row && row !== root; i++) {
        if (Array.from(row.querySelectorAll('a[href^="/"]')).some((a) => extractHandle(a.getAttribute('href')))) {
          const p = row.parentElement;
          if (row.querySelectorAll('time').length <= 1 && p && p !== root && p.querySelectorAll('time').length <= 1 && p.innerText.length > row.innerText.length) row = p;
          break;
        }
        row = row.parentElement;
      }
      if (!row || row === root || row.querySelectorAll('time').length > 2) continue;
      const links = Array.from(row.querySelectorAll('a[href^="/"]')).map((a) => extractHandle(a.getAttribute('href'))).filter(Boolean);
      if (!links.length) continue;
      const username = links[0];
      const comment = cleanLines(row.innerText, username);
      if (!comment) continue;
      const k = username + '::' + comment;
      if (seenPass.has(k)) continue;
      seenPass.add(k);
      const mentions = Array.from(new Set((comment.match(/@[a-zA-Z0-9._]{1,30}/g) || []).map(cleanHandle)));
      out.push({ username, comment, timestamp: timeEl.getAttribute('datetime') || timeEl.textContent.trim(), mentions });
    }
    if (out.length === 0) {
      for (const li of root.querySelectorAll('ul li')) {
        if (li.closest('header')) continue;
        const links = Array.from(li.querySelectorAll('a[href^="/"]')).map((a) => extractHandle(a.getAttribute('href'))).filter(Boolean);
        if (!links.length) continue;
        const username = links[0];
        const comment = cleanLines(li.innerText, username);
        if (!comment) continue;
        const k = username + '::' + comment;
        if (seenPass.has(k)) continue;
        seenPass.add(k);
        const mentions = Array.from(new Set((comment.match(/@[a-zA-Z0-9._]{1,30}/g) || []).map(cleanHandle)));
        out.push({ username, comment, timestamp: '', mentions });
      }
    }
    return out;
  }

  console.log('[IG Comment Grabber v2] Starting... Run window.STOP_IG_GRAB = true to stop early.');
  const root = getPostRoot();
  const videoAccounts = detectVideoAccounts(root);
  const scroller = findScroller(root);
  const seen = new Map();
  let stale = 0;

  for (let r = 1; r <= CONFIG.maxScrollRounds; r++) {
    if (window.STOP_IG_GRAB) break;
    const before = seen.size;
    for (const item of parseVisible(root)) {
      const k = item.username + '::' + item.comment;
      if (!seen.has(k)) seen.set(k, item);
    }
    const added = seen.size - before;
    console.log('[Round ' + r + '] ' + seen.size + ' comments (+' + added + ')');
    stale = added === 0 ? stale + 1 : 0;
    if (stale >= CONFIG.maxStaleRounds) break;
    clickLoadMore(root);
    if (scroller && typeof scroller.scrollTop === 'number') scroller.scrollTop = scroller.scrollHeight;
    await sleep(CONFIG.delayMs);
  }

  const m = location.pathname.match(/\\/(?:reel|reels|p|tv)\\/([^/?#]+)/i);
  const shortcode = m ? m[1] : 'post';
  const payload = { source: 'ig-comment-grabber-v2', postUrl: location.href, shortcode, exportedAt: new Date().toISOString(), videoAccounts, totalComments: seen.size, comments: Array.from(seen.values()) };
  const json = JSON.stringify(payload, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = 'ig-comments-' + shortcode + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  try { await navigator.clipboard.writeText(json); } catch {}
  console.log('[IG Comment Grabber] Done! Downloaded ' + seen.size + ' comments. Video accounts:', videoAccounts);
})();`;

  const FOLLOWER_GRABBER_SCRIPT = `(async function grabInstagramFollowers() {
  window.STOP_IG_GRAB = false;
  const CONFIG = { maxScrollRounds: 200, delayMs: 1300, maxStaleRounds: 6 };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const RESERVED = new Set(['p','reel','reels','tv','explore','accounts','direct','stories','audio','tags','locations','about','legal']);
  const dialog = document.querySelector('div[role="dialog"]');
  if (!dialog) { console.error('[IG Followers Grabber] Open the Followers popup on the profile first!'); return; }

  function extractHandle(href) {
    if (!href) return null;
    try {
      const parts = new URL(href, location.origin).pathname.split('/').filter(Boolean);
      if (parts.length !== 1) return null;
      const h = parts[0].toLowerCase();
      if (RESERVED.has(h) || !/^[a-z0-9._]{1,30}$/.test(h)) return null;
      return h;
    } catch { return null; }
  }

  const scrollBox = Array.from(dialog.querySelectorAll('div')).filter((el) => {
    const s = getComputedStyle(el);
    return (s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 20;
  }).sort((a, b) => b.scrollHeight - a.scrollHeight)[0] || dialog;

  const account = (location.pathname.split('/').filter(Boolean)[0] || 'account').toLowerCase();
  const followers = new Set();
  let stale = 0;
  console.log('[IG Followers Grabber] Grabbing followers for @' + account + '...');

  for (let r = 1; r <= CONFIG.maxScrollRounds; r++) {
    if (window.STOP_IG_GRAB) break;
    const before = followers.size;
    dialog.querySelectorAll('a[href^="/"]').forEach((a) => {
      const h = extractHandle(a.getAttribute('href'));
      if (h && h !== account) followers.add(h);
    });
    const added = followers.size - before;
    console.log('[Round ' + r + '] ' + followers.size + ' followers (+' + added + ')');
    stale = added === 0 ? stale + 1 : 0;
    if (stale >= CONFIG.maxStaleRounds) break;
    scrollBox.scrollTop = scrollBox.scrollHeight;
    await sleep(CONFIG.delayMs);
  }

  const list = Array.from(followers).sort();
  const payload = { source: 'ig-followers-grabber', account, exportedAt: new Date().toISOString(), totalFollowers: list.length, followers: list };
  const json = JSON.stringify(payload, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = 'ig-followers-' + account + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  try { await navigator.clipboard.writeText(json); } catch {}
  console.log('[IG Followers Grabber] Done! Downloaded ' + list.length + ' followers for @' + account);
})();`;

  // =========================================================================
  // UTILITIES
  // =========================================================================
  function cleanHandle(raw) {
    return String(raw || '')
      .trim()
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
      .replace(/^@+/, '')
      .replace(/[/?#].*$/, '')
      .replace(/[^a-zA-Z0-9._]/g, '')
      .toLowerCase();
  }

  function extractMentions(text) {
    const matches = String(text || '').match(/@[a-zA-Z0-9._]{1,30}/g) || [];
    return Array.from(new Set(matches.map(cleanHandle).filter(Boolean)));
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => els.toast.classList.remove('show'), 2800);
  }

  // Cryptographically fair random integer in [0, max)
  function cryptoRandInt(max) {
    if (max <= 1) return 0;
    const buf = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / max) * max;
    let val;
    do {
      crypto.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return val % max;
  }

  function cryptoShuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = cryptoRandInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // =========================================================================
  // WEB AUDIO SOUND EFFECTS (Zero external files)
  // =========================================================================
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playTick() {
    if (!state.soundEnabled) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 + Math.random() * 140, ctx.currentTime);
    gain.gain.setValueAtTime(0.045, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.05);
  }

  function playWinChime() {
    if (!state.soundEnabled) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + idx * 0.08;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  // =========================================================================
  // CONFETTI
  // =========================================================================
  function launchConfetti() {
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#f77737', '#e1306c', '#833ab4', '#22c55e', '#facc15', '#38bdf8'];
    const particles = Array.from({ length: 95 }, () => ({
      x: canvas.width * (0.25 + Math.random() * 0.5),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -6 - Math.random() * 11,
      size: 5 + Math.random() * 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      life: 1,
    }));

    let frame;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.rot += p.vrot;
        p.life -= 0.012;
        if (p.life > 0) {
          alive++;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
          ctx.restore();
        }
      }
      if (alive > 0) {
        frame = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        cancelAnimationFrame(frame);
      }
    }
    tick();
  }

  // =========================================================================
  // PARSERS (COMMENTS & FOLLOWERS)
  // =========================================================================
  function parseCsvRows(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field.trim());
          field = '';
        } else if (ch === '\n' || ch === '\r') {
          if (ch === '\r' && next === '\n') i++;
          row.push(field.trim());
          if (row.some((cell) => cell !== '')) rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
    return rows;
  }

  function parseInstagramVideoUrl(raw) {
    const val = String(raw || '').trim();
    if (!val) return { valid: false, url: '', shortcode: '' };
    const withProto = /^https?:\/\//i.test(val) ? val : `https://${val}`;
    try {
      const u = new URL(withProto);
      if (!/(^|\.)instagram\.com$/i.test(u.hostname)) {
        return { valid: false, url: val, shortcode: '' };
      }
      const m = u.pathname.match(/\/(reel|reels|p|tv)\/([^/?#]+)/i);
      if (!m) return { valid: false, url: withProto, shortcode: '' };
      return {
        valid: true,
        url: `https://www.instagram.com/${m[1].toLowerCase() === 'reels' ? 'reel' : m[1].toLowerCase()}/${m[2]}/`,
        shortcode: m[2],
      };
    } catch {
      return { valid: false, url: val, shortcode: '' };
    }
  }

  function updateVideoUrlUi() {
    const parsed = parseInstagramVideoUrl(state.videoUrl);
    if (parsed.valid) {
      els.btnOpenVideo.href = parsed.url;
      els.btnOpenVideo.classList.remove('disabled-link');
      els.btnOpenVideo.setAttribute('aria-disabled', 'false');
      els.videoUrlStatus.innerHTML = `<span style="color:var(--green)">✓ Linked Reel/Post</span> (<code>${escapeHtml(parsed.shortcode)}</code>) — open it, press <code>Cmd+Option+J</code>, and paste the Comment Grabber script.`;
    } else if (state.videoUrl.trim()) {
      els.btnOpenVideo.href = '#';
      els.btnOpenVideo.classList.add('disabled-link');
      els.btnOpenVideo.setAttribute('aria-disabled', 'true');
      els.videoUrlStatus.innerHTML = `<span style="color:var(--amber)">Enter a valid Instagram Reel or Post URL (e.g. https://www.instagram.com/reel/ABC123/)</span>`;
    } else {
      els.btnOpenVideo.href = '#';
      els.btnOpenVideo.classList.add('disabled-link');
      els.btnOpenVideo.setAttribute('aria-disabled', 'true');
      els.videoUrlStatus.textContent = '';
    }
  }

  function parseCommentsInput(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) return { comments: [], detectedAccounts: [], detectedPostUrl: '' };

    // 1. Try JSON first
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const data = JSON.parse(trimmed);
        const detectedAccounts = [];
        let detectedPostUrl = '';
        let arr = [];

        if (Array.isArray(data)) {
          arr = data;
        } else if (data && typeof data === 'object') {
          if (typeof data.postUrl === 'string') detectedPostUrl = data.postUrl;
          if (Array.isArray(data.videoAccounts)) {
            data.videoAccounts.forEach((u) => {
              const h = cleanHandle(u);
              if (h) detectedAccounts.push(h);
            });
          }
          arr = data.comments || data.items || data.data || [];
        }

        const comments = arr
          .map((item, idx) => {
            if (typeof item === 'string') {
              const m = item.match(/^@?([a-zA-Z0-9._]{1,30})[:\s,-]+(.*)$/);
              if (!m) return null;
              return makeCommentObj(m[1], m[2], '', idx);
            }
            if (!item || typeof item !== 'object') return null;
            const u =
              item.username ||
              item.user ||
              item.ownerUsername ||
              item.author ||
              item.handle ||
              (item.owner && item.owner.username);
            const c =
              item.comment ||
              item.text ||
              item.body ||
              item.message ||
              item.content ||
              '';
            const ts = item.timestamp || item.created_at || item.date || '';
            return makeCommentObj(u, c, ts, idx);
          })
          .filter(Boolean);

        return { comments, detectedAccounts, detectedPostUrl };
      } catch {
        // Fall through to CSV / text parser
      }
    }

    // 2. Try CSV if lines contain commas and look tabular
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
    const looksCsv = lines.length >= 2 && lines[0].includes(',');
    if (looksCsv) {
      const rows = parseCsvRows(trimmed);
      if (rows.length >= 2) {
        const header = rows[0].map((h) => h.toLowerCase());
        const userCol = header.findIndex((h) =>
          ['username', 'user', 'handle', 'author', 'ownerusername', 'commenter'].includes(h)
        );
        const textCol = header.findIndex((h) =>
          ['comment', 'text', 'body', 'message', 'content'].includes(h)
        );
        if (userCol !== -1) {
          const comments = rows
            .slice(1)
            .map((r, idx) => makeCommentObj(r[userCol], textCol !== -1 ? r[textCol] : r[userCol + 1] || '', '', idx))
            .filter(Boolean);
          if (comments.length > 0) return { comments, detectedAccounts: [] };
        }
      }
    }

    // 3. Plain text lines: "@user: comment", "user, comment", "@user comment"
    const comments = [];
    lines.forEach((line, idx) => {
      const l = line.trim();
      if (!l) return;
      let match = l.match(/^@?([a-zA-Z0-9._]{1,30})\s*[:,\t-]\s*(.*)$/);
      if (!match) match = l.match(/^@([a-zA-Z0-9._]{1,30})\s+(.*)$/);
      if (!match) match = l.match(/^([a-zA-Z0-9._]{1,30})\s+(.*)$/);
      if (match) {
        const obj = makeCommentObj(match[1], match[2], '', idx);
        if (obj) comments.push(obj);
      }
    });

    return { comments, detectedAccounts: [] };
  }

  function makeCommentObj(username, comment, timestamp, idx) {
    const u = cleanHandle(username);
    if (!u) return null;
    const text = String(comment || '').trim();
    return {
      id: `${u}-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      username: u,
      comment: text || '(no text)',
      timestamp: timestamp || '',
      mentions: extractMentions(text),
    };
  }

  function parseFollowersInput(rawText) {
    const trimmed = String(rawText || '').trim();
    const set = new Set();
    let detectedAccount = null;
    if (!trimmed) return { followers: set, detectedAccount };

    // 1. JSON formats (ig-grab-followers.js, Instagram official followers_1.json, generic arrays)
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const data = JSON.parse(trimmed);
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          if (data.account) detectedAccount = cleanHandle(data.account);
        }

        const list = Array.isArray(data)
          ? data
          : data.followers || data.relationships_followers || data.users || data.data || [];

        for (const item of list) {
          if (typeof item === 'string') {
            const h = cleanHandle(item);
            if (h) set.add(h);
          } else if (item && typeof item === 'object') {
            // Official Instagram data export format
            if (Array.isArray(item.string_list_data)) {
              for (const s of item.string_list_data) {
                const h = cleanHandle(s && (s.value || s.href));
                if (h) set.add(h);
              }
            } else {
              const h = cleanHandle(item.username || item.handle || item.value || item.user);
              if (h) set.add(h);
            }
          }
        }
        return { followers: set, detectedAccount };
      } catch {
        // Fall through to plain text / CSV
      }
    }

    // 2. Tabular CSV (including Follower Exporter UTF-8 CSV with BOM & formula-safe cells)
    const cleanText = trimmed.replace(/^\uFEFF/, '');
    const lines = cleanText.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length >= 2 && lines[0].includes(',')) {
      const rows = parseCsvRows(cleanText);
      if (rows.length >= 2) {
        const normHeaders = rows[0].map((h) => h.toLowerCase().replace(/[\s\-_]+/g, ''));
        const handleCol = normHeaders.findIndex((h) =>
          ['handle', 'username', 'user', 'screenname', 'account'].includes(h)
        );
        const urlCol = normHeaders.findIndex((h) =>
          ['profileurl', 'url', 'link', 'profile'].includes(h)
        );
        const sourceCol = normHeaders.findIndex((h) =>
          ['sourceaccount', 'source', 'page'].includes(h)
        );

        if (handleCol !== -1 || urlCol !== -1) {
          for (let r = 1; r < rows.length; r++) {
            const row = rows[r];
            if (!detectedAccount && sourceCol !== -1 && row[sourceCol]) {
              detectedAccount = cleanHandle(String(row[sourceCol]).replace(/^'/, ''));
            }
            const rawHandle = handleCol !== -1 ? String(row[handleCol] || '').replace(/^'/, '') : '';
            const rawUrl = urlCol !== -1 ? String(row[urlCol] || '').replace(/^'/, '') : '';
            const h = cleanHandle(rawHandle) || cleanHandle(rawUrl);
            if (h) set.add(h);
          }
          if (set.size > 0) {
            return { followers: set, detectedAccount };
          }
        }
      }
    }

    // 3. Plain text / simple list
    const tokens = cleanText.split(/[\r\n,;\t\s]+/);
    for (const tok of tokens) {
      const h = cleanHandle(tok.replace(/^'/, ''));
      if (h && h !== 'username' && h !== 'followers' && h !== 'handle') {
        set.add(h);
      }
    }
    return { followers: set, detectedAccount };
  }

  // =========================================================================
  // ELIGIBILITY & FOLLOW CHECKING (2-STAGE PIPELINE)
  // Stage 1: Must follow ALL organizers on Instagram
  // Stage 2: Only organizer followers are evaluated against rules & regulations
  // =========================================================================
  function getFollowStatus(username, account) {
    const manualKey = `${username}::${account.handle}`;
    if (state.manualChecks.has(manualKey)) {
      const v = state.manualChecks.get(manualKey);
      if (v === 'yes') return 'manual-yes';
      if (v === 'no') return 'manual-no';
    }
    if (account.followers instanceof Set) {
      return account.followers.has(username) ? 'auto-yes' : 'auto-no';
    }
    return 'unknown';
  }

  function isEntryFullyVerified(entry) {
    if (state.accounts.length === 0) return false;
    return state.accounts.every((acc) => {
      const st = getFollowStatus(entry.username, acc);
      return st === 'auto-yes' || st === 'manual-yes';
    });
  }

  function hasRejectedFollow(entry) {
    return state.accounts.some((acc) => {
      const st = getFollowStatus(entry.username, acc);
      return st === 'auto-no' || st === 'manual-no';
    });
  }

  function evaluatePipeline() {
    const mode = els.verifyMode.value;
    const dedupe = els.optDedupe.checked;
    const excludeOrganizers = els.optExcludeVideoAccounts.checked;
    const keyword = els.keywordFilter.value.trim().toLowerCase();
    const minMentions = Math.max(0, parseInt(els.minMentions.value, 10) || 0);

    const excluded = new Set(
      els.excludeUsers.value
        .split(/[\s,;]+/)
        .map(cleanHandle)
        .filter(Boolean)
    );

    if (excludeOrganizers) {
      state.accounts.forEach((a) => excluded.add(a.handle));
    }

    const missingOrganizerLists = state.accounts.filter((a) => !(a.followers instanceof Set));
    const hasOrganizers = state.accounts.length > 0;
    const strictGateBlocked =
      (mode === 'strict-organizer-first' && (!hasOrganizers || missingOrganizerLists.length > 0)) ||
      (mode === 'smart-organizer-gate' && !hasOrganizers);

    // STAGE 1: Check whether commenters follow organizers on Instagram first
    let stage1Pool = [];
    if (strictGateBlocked) {
      stage1Pool = [];
    } else if (mode === 'strict-organizer-first') {
      stage1Pool = state.comments.filter((c) =>
        state.accounts.every((acc) => {
          const st = getFollowStatus(c.username, acc);
          return st === 'auto-yes' || st === 'manual-yes';
        })
      );
    } else if (mode === 'smart-organizer-gate' || mode === 'hybrid') {
      // Auto-filter against every organizer with a loaded follower list;
      // unloaded large accounts (e.g. 111K+) are enforced in Stage 3 before confirming winners.
      stage1Pool = state.comments.filter((c) =>
        state.accounts.every((acc) => {
          const st = getFollowStatus(c.username, acc);
          if (st === 'auto-no' || st === 'manual-no') return false;
          if (acc.followers instanceof Set) return st === 'auto-yes' || st === 'manual-yes';
          return true;
        })
      );
    } else {
      // pick-first manual mode
      stage1Pool = state.comments.slice();
    }

    // STAGE 2: Apply giveaway rules & regulations ONLY to commenters who passed Stage 1
    const seenUsers = new Set();
    const eligible = [];

    for (const c of stage1Pool) {
      if (state.disqualified.has(c.username)) continue;
      if (excluded.has(c.username)) continue;
      if (keyword && !c.comment.toLowerCase().includes(keyword)) continue;
      if (minMentions > 0 && c.mentions.length < minMentions) continue;

      if (dedupe) {
        if (seenUsers.has(c.username)) continue;
        seenUsers.add(c.username);
      }

      eligible.push(c);
    }

    return {
      mode,
      hasOrganizers,
      missingOrganizerLists,
      strictGateBlocked,
      stage1Count: new Set(stage1Pool.map((c) => c.username)).size,
      eligible,
    };
  }

  function getEligiblePool() {
    return evaluatePipeline().eligible;
  }

  // =========================================================================
  // ACCOUNT MANAGEMENT
  // =========================================================================
  function addAccounts(rawInput) {
    const handles = String(rawInput || '')
      .split(/[\s,;]+/)
      .map(cleanHandle)
      .filter(Boolean);

    let added = 0;
    for (const h of handles) {
      if (!state.accounts.some((a) => a.handle === h)) {
        state.accounts.push({ handle: h, followers: null });
        added++;
      }
    }
    if (added > 0) {
      renderAll();
      showToast(`Added ${added} account${added > 1 ? 's' : ''} to follow list`);
    }
  }

  function removeAccount(handle) {
    state.accounts = state.accounts.filter((a) => a.handle !== handle);
    renderAll();
  }

  function setAccountFollowers(handle, followerSet, mergeExisting = false, fileCount = 1) {
    const acc = state.accounts.find((a) => a.handle === handle);
    if (!acc) return;
    if (mergeExisting && acc.followers instanceof Set) {
      followerSet.forEach((u) => acc.followers.add(u));
    } else {
      acc.followers = followerSet;
    }
    renderAll();
    const filesNote = fileCount > 1 ? ` from ${fileCount} files` : '';
    showToast(`Loaded ${acc.followers.size.toLocaleString()} followers for @${handle}${filesNote}`);
  }

  // =========================================================================
  // RENDERING
  // =========================================================================
  function renderAccounts() {
    if (state.accounts.length === 0) {
      els.accountsList.innerHTML = `
        <div class="empty-state small">
          No organizers added yet. Add the Instagram organizer handles commenters must follow first, then upload each organizer's follower list (or leave large accounts unloaded for 2-second candidate search verification).
        </div>`;
      return;
    }

    els.accountsList.innerHTML = state.accounts
      .map((acc) => {
        const hasList = acc.followers instanceof Set;
        const badge = hasList
          ? `<span class="pill pill-green">✓ Auto-filter (${acc.followers.size.toLocaleString()} followers)</span>`
          : `<span class="pill pill-amber">⏳ Verify via Followers Search on draw</span>`;

        return `
          <div class="account-row" data-handle="${escapeHtml(acc.handle)}">
            <div class="account-info">
              <a class="account-handle" href="https://www.instagram.com/${encodeURIComponent(acc.handle)}/" target="_blank" rel="noopener noreferrer">@${escapeHtml(acc.handle)}</a>
              <div>${badge}</div>
            </div>
            <div class="account-actions">
              <label class="btn btn-secondary small-btn" title="Upload one or multiple JSON (e.g. followers_1.json, followers_2.json), CSV, or TXT files">
                ${hasList ? '+ Add Files' : 'Upload List(s)'}
                <input type="file" accept=".json,.csv,.txt" multiple hidden data-upload-followers="${escapeHtml(acc.handle)}" />
              </label>
              <button class="btn btn-ghost small-btn" type="button" data-paste-followers="${escapeHtml(acc.handle)}">Paste</button>
              ${hasList ? `<button class="btn btn-ghost small-btn" type="button" data-clear-followers="${escapeHtml(acc.handle)}">Clear List</button>` : ''}
              <button class="btn btn-ghost small-btn danger-text" type="button" data-remove-account="${escapeHtml(acc.handle)}" title="Remove organizer">&times;</button>
            </div>
          </div>`;
      })
      .join('');
  }

  function renderStatsAndPool() {
    const pipeline = evaluatePipeline();
    const { eligible, stage1Count, strictGateBlocked, hasOrganizers, missingOrganizerLists, mode } = pipeline;

    els.statTotal.textContent = state.comments.length.toLocaleString();
    els.statUnique.textContent = stage1Count.toLocaleString();
    els.statEligible.textContent = eligible.length.toLocaleString();
    els.statDisqualified.textContent = state.disqualified.size.toLocaleString();
    els.poolCountInline.textContent = eligible.length.toLocaleString();

    // Stage header & required pills
    els.btnPick.disabled = eligible.length === 0 || state.isSpinning || strictGateBlocked;
    if (state.comments.length === 0) {
      els.stageTitle.textContent = 'Ready to Pick Winners';
      els.stageSubtitle.textContent = 'Add organizers (Stage 1) and load comments to start.';
    } else if ((mode === 'strict-organizer-first' || mode === 'smart-organizer-gate') && !hasOrganizers) {
      els.stageTitle.textContent = 'Stage 1 Required: Add Organizers';
      els.stageSubtitle.textContent = 'Add at least one Instagram organizer in Step 1 before picking winners.';
    } else if (mode === 'strict-organizer-first' && missingOrganizerLists.length > 0) {
      const missingHandles = missingOrganizerLists.map((a) => `@${a.handle}`).join(', ');
      els.stageTitle.textContent = 'Stage 1 Incomplete: Upload Organizer Followers';
      els.stageSubtitle.textContent = `Upload follower list for ${missingHandles} (or switch to Smart Organizer Gate for 100K+ accounts).`;
    } else if (stage1Count === 0 && mode !== 'pick-first') {
      els.stageTitle.textContent = 'No Commenters Follow Loaded Organizers';
      els.stageSubtitle.textContent = '0 commenters passed Stage 1 (following organizers), so none reached Stage 2 rules.';
    } else if (eligible.length === 0) {
      els.stageTitle.textContent = 'No Eligible Commenters After Rules';
      els.stageSubtitle.textContent = `${stage1Count.toLocaleString()} user(s) passed Stage 1, but 0 passed the Stage 2 rules & regulations.`;
    } else {
      els.stageTitle.textContent = `${eligible.length.toLocaleString()} Eligible Commenters Ready`;
      if (missingOrganizerLists.length === 0 && mode !== 'pick-first') {
        els.stageSubtitle.textContent = `Stage 1: ${stage1Count.toLocaleString()} follow all organizers → Stage 2: ${eligible.length.toLocaleString()} passed all rules & regulations.`;
      } else if (mode === 'smart-organizer-gate') {
        const pendingOrgs = missingOrganizerLists.map((a) => `@${a.handle}`).join(', ');
        els.stageSubtitle.textContent = `Large-account gate active: candidates must be verified on ${pendingOrgs} before winner confirmation.`;
      } else {
        els.stageSubtitle.textContent = `Picking ${els.winnersCount.value} winner(s) + ${els.backupsCount.value} backup(s) with organizer follow verification.`;
      }
    }

    const parsedVideo = parseInstagramVideoUrl(state.videoUrl);
    const videoPill = parsedVideo.valid
      ? `<a class="pill pill-neutral" href="${escapeHtml(parsedVideo.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">▶ Video (${escapeHtml(parsedVideo.shortcode)}) ↗</a>`
      : '';

    els.stageRequiredPills.innerHTML =
      videoPill +
      state.accounts
        .map((acc) => {
          const hasList = acc.followers instanceof Set;
          return `<span class="pill ${hasList ? 'pill-green' : 'pill-neutral'}">${hasList ? '✓' : 'Must follow'} @${escapeHtml(acc.handle)}</span>`;
        })
        .join('');

    // Pool preview table (limit to 150 rows for snappy rendering)
    const query = els.poolSearch.value.trim().toLowerCase();
    const filtered = query
      ? eligible.filter(
          (c) => c.username.includes(query) || c.comment.toLowerCase().includes(query)
        )
      : eligible;

    const slice = filtered.slice(0, 150);
    if (slice.length === 0) {
      els.poolTbody.innerHTML = `<tr><td colspan="3" style="text-align:center;color:var(--muted);padding:16px;">No matching commenters</td></tr>`;
    } else {
      els.poolTbody.innerHTML = slice
        .map((c) => {
          const badges =
            state.accounts.length === 0
              ? '<span class="muted small-text">—</span>'
              : state.accounts
                  .map((acc) => {
                    const st = getFollowStatus(c.username, acc);
                    if (st === 'auto-yes' || st === 'manual-yes') {
                      return `<span class="pill pill-green">✓ @${escapeHtml(acc.handle)}</span>`;
                    }
                    if (st === 'auto-no' || st === 'manual-no') {
                      return `<span class="pill pill-red">✗ @${escapeHtml(acc.handle)}</span>`;
                    }
                    return `<span class="pill pill-amber">? @${escapeHtml(acc.handle)}</span>`;
                  })
                  .join(' ');
          return `
            <tr>
              <td><a href="https://www.instagram.com/${encodeURIComponent(c.username)}/" target="_blank" rel="noopener noreferrer">@${escapeHtml(c.username)}</a></td>
              <td>${escapeHtml(c.comment)}</td>
              <td>${badges}</td>
            </tr>`;
        })
        .join('');
    }
  }

  function renderWinnerCard(entry, index, isBackup) {
    const label = isBackup ? `Backup #${index + 1}` : `Winner #${index + 1}`;
    const igUrl = `https://www.instagram.com/${encodeURIComponent(entry.username)}/`;
    const confirmed = isEntryFullyVerified(entry);
    const rejected = hasRejectedFollow(entry);
    const roleStr = isBackup ? 'backup' : 'winner';

    const statusBadge =
      state.accounts.length === 0
        ? ''
        : confirmed
        ? `<span class="pill pill-green">✓ Confirmed ${isBackup ? 'Backup' : 'Winner'}</span>`
        : rejected
        ? `<span class="pill pill-red">✗ Not Following</span>`
        : `<span class="pill pill-amber">⏳ Pending Organizer Check</span>`;

    const cardStateClass =
      state.accounts.length === 0
        ? ''
        : confirmed
        ? 'confirmed-card'
        : 'pending-card';

    const checklistHtml =
      state.accounts.length === 0
        ? `<div class="muted small-text">No organizers configured.</div>`
        : state.accounts
            .map((acc) => {
              const st = getFollowStatus(entry.username, acc);
              if (st === 'auto-yes') {
                return `
                  <div class="verify-row">
                    <span class="pill pill-green">✓ Follows @${escapeHtml(acc.handle)} (List verified)</span>
                  </div>`;
              }
              if (st === 'auto-no') {
                return `
                  <div class="verify-row">
                    <span class="pill pill-red">✗ Not in @${escapeHtml(acc.handle)}'s list</span>
                  </div>`;
              }
              if (st === 'manual-yes') {
                return `
                  <div class="verify-row">
                    <button type="button" class="pill pill-green pill-interactive" data-toggle-check="${escapeHtml(entry.username)}::${escapeHtml(acc.handle)}" title="Click to change status">✓ Confirmed follows @${escapeHtml(acc.handle)}</button>
                  </div>`;
              }

              // Unloaded large account (e.g. 111K followers) — 2-second Followers Search workflow
              return `
                <div class="verify-row-stack">
                  <div class="verify-row">
                    <span class="pill pill-amber">⏳ Check @${escapeHtml(acc.handle)}</span>
                    <button
                      type="button"
                      class="btn btn-ghost small-btn"
                      data-copy-search-org="${escapeHtml(entry.username)}::${escapeHtml(acc.handle)}"
                      title="Copies @${escapeHtml(entry.username)} and opens @${escapeHtml(acc.handle)}'s Followers page so you can paste into Search"
                    >
                      Copy @user &amp; Search @${escapeHtml(acc.handle)} ↗
                    </button>
                  </div>
                  <div class="verify-actions">
                    <button
                      type="button"
                      class="btn small-btn verify-btn-yes"
                      data-mark-yes="${escapeHtml(entry.username)}::${escapeHtml(acc.handle)}"
                    >
                      ✓ Follows
                    </button>
                    <button
                      type="button"
                      class="btn small-btn verify-btn-no"
                      data-disqualify="${escapeHtml(entry.username)}"
                      data-role="${roleStr}"
                      data-index="${index}"
                    >
                      ✗ Not Following (Re-roll)
                    </button>
                  </div>
                </div>`;
            })
            .join('');

    return `
      <article class="winner-card ${isBackup ? 'backup-card' : ''} ${cardStateClass}">
        <div class="winner-top">
          <span class="winner-rank">${label}</span>
          ${statusBadge}
        </div>
        <a class="winner-handle" href="${igUrl}" target="_blank" rel="noopener noreferrer">@${escapeHtml(entry.username)}</a>
        <div class="winner-comment">"${escapeHtml(entry.comment)}"</div>
        <div class="verify-checklist">${checklistHtml}</div>
        <div class="winner-footer">
          <a class="muted small-text" href="${igUrl}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">View Profile ↗</a>
          <button
            class="btn btn-ghost small-btn danger-text"
            type="button"
            data-disqualify="${escapeHtml(entry.username)}"
            data-role="${roleStr}"
            data-index="${index}"
          >
            Disqualify &amp; Re-roll
          </button>
        </div>
      </article>`;
  }

  function renderResults() {
    const hasResults = state.winners.length > 0 || state.backups.length > 0;
    const allMainConfirmed =
      state.winners.length > 0 &&
      (state.accounts.length === 0 || state.winners.every(isEntryFullyVerified));

    els.btnResetDraw.hidden = !hasResults;
    els.btnCopyResults.hidden = !hasResults;
    els.btnCopyResults.disabled = !allMainConfirmed;
    els.btnCopyResults.textContent = allMainConfirmed
      ? 'Copy Announcement'
      : 'Confirm Organizer Follows to Copy';
    els.btnExportAudit.hidden = !hasResults;

    els.winnersSection.hidden = state.winners.length === 0;
    els.winnersGrid.innerHTML = state.winners
      .map((w, i) => renderWinnerCard(w, i, false))
      .join('');

    els.backupsSection.hidden = state.backups.length === 0;
    els.backupsGrid.innerHTML = state.backups
      .map((b, i) => renderWinnerCard(b, i, true))
      .join('');

    els.disqualifiedSection.hidden = state.disqualified.size === 0;
    els.disqualifiedList.innerHTML = Array.from(state.disqualified)
      .map(
        (u) => `
        <span class="disq-chip">
          @${escapeHtml(u)}
          <button type="button" data-restore-user="${escapeHtml(u)}">Undo</button>
        </span>`
      )
      .join('');
  }

  function renderAll() {
    updateVideoUrlUi();
    renderAccounts();
    renderStatsAndPool();
    renderResults();
  }

  // =========================================================================
  // DRAW & RE-ROLL LOGIC
  // =========================================================================
  async function animateSpin(pool, finalWinner) {
    const dramatic = els.optSpinSpeed.checked;
    const duration = dramatic ? 2200 : 750;
    const start = performance.now();

    els.tickerShell.classList.add('spinning');
    return new Promise((resolve) => {
      let lastTick = 0;
      function step(now) {
        const elapsed = now - start;
        const progress = Math.min(1, elapsed / duration);
        // Ease-out interval: fast at start (45ms), slows down near end (220ms)
        const interval = 45 + progress * progress * 190;

        if (now - lastTick >= interval) {
          lastTick = now;
          const sample = pool[cryptoRandInt(pool.length)];
          els.tickerUsername.textContent = `@${sample.username}`;
          els.tickerComment.textContent = sample.comment;
          playTick();
        }

        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          els.tickerShell.classList.remove('spinning');
          els.tickerUsername.textContent = `@${finalWinner.username}`;
          els.tickerComment.textContent = `"${finalWinner.comment}"`;
          playWinChime();
          launchConfetti();
          resolve();
        }
      }
      requestAnimationFrame(step);
    });
  }

  async function runDraw() {
    const pool = getEligiblePool();
    if (pool.length === 0 || state.isSpinning) return;

    const numWinners = Math.max(1, parseInt(els.winnersCount.value, 10) || 1);
    const numBackups = Math.max(0, parseInt(els.backupsCount.value, 10) || 0);
    const totalNeeded = numWinners + numBackups;

    // Pick unique usernames even if dedupe is off (a person shouldn't win twice in one draw)
    const shuffled = cryptoShuffle(pool);
    const picked = [];
    const pickedUsers = new Set();
    for (const entry of shuffled) {
      if (pickedUsers.has(entry.username)) continue;
      pickedUsers.add(entry.username);
      picked.push(entry);
      if (picked.length >= totalNeeded) break;
    }

    if (picked.length === 0) return;

    state.isSpinning = true;
    els.btnPick.disabled = true;
    els.btnPick.textContent = 'Spinning...';

    await animateSpin(pool, picked[0]);

    state.winners = picked.slice(0, numWinners);
    state.backups = picked.slice(numWinners, numWinners + numBackups);
    state.isSpinning = false;
    els.btnPick.textContent = 'Pick Again';

    renderAll();
    if (picked.length < totalNeeded) {
      showToast(`Only ${picked.length} unique eligible user(s) available.`);
    }
  }

  async function disqualifyAndReroll(username, role, index) {
    if (state.isSpinning) return;
    state.disqualified.add(username);

    const activeUsers = new Set([
      ...state.winners.map((w) => w.username),
      ...state.backups.map((b) => b.username),
    ]);
    activeUsers.delete(username);

    const remainingPool = getEligiblePool().filter((c) => !activeUsers.has(c.username));

    if (role === 'winner') {
      // Promote Backup #1 if available, then refill backup from remainingPool
      if (state.backups.length > 0) {
        const promoted = state.backups.shift();
        state.winners[index] = promoted;
        if (remainingPool.length > 0) {
          const freshBackup = remainingPool[cryptoRandInt(remainingPool.length)];
          state.backups.push(freshBackup);
        }
        els.tickerUsername.textContent = `@${promoted.username}`;
        els.tickerComment.textContent = `Promoted from Backup #1: "${promoted.comment}"`;
        playWinChime();
        showToast(`Disqualified @${username} → Promoted @${promoted.username}`);
      } else if (remainingPool.length > 0) {
        const replacement = remainingPool[cryptoRandInt(remainingPool.length)];
        state.isSpinning = true;
        await animateSpin(remainingPool, replacement);
        state.isSpinning = false;
        state.winners[index] = replacement;
        showToast(`Disqualified @${username} → New winner: @${replacement.username}`);
      } else {
        state.winners.splice(index, 1);
        showToast(`Disqualified @${username}. No more eligible commenters left.`);
      }
    } else {
      // Disqualifying a backup
      if (remainingPool.length > 0) {
        const replacement = remainingPool[cryptoRandInt(remainingPool.length)];
        state.backups[index] = replacement;
        showToast(`Disqualified backup @${username} → Replaced with @${replacement.username}`);
      } else {
        state.backups.splice(index, 1);
        showToast(`Disqualified backup @${username}. No more eligible commenters left.`);
      }
    }

    renderAll();
  }

  // =========================================================================
  // DEMO DATA
  // =========================================================================
  function loadDemoData() {
    state.videoUrl = 'https://www.instagram.com/reel/DEMO_COLLAB_REEL/';
    els.videoUrlInput.value = state.videoUrl;
    state.accounts = [
      {
        handle: 'mosaicmyth',
        followers: new Set([
          'ananya.designs',
          'rahul_vlogs',
          'meera.kerala',
          'dev_captures',
          'sanjay.edits',
          'liya_thomas',
          'aravind_m',
          'nisha.studio',
        ]),
      },
      {
        handle: 'arjun.films',
        followers: new Set([
          'ananya.designs',
          'rahul_vlogs',
          'meera.kerala',
          'dev_captures',
          'sanjay.edits',
          'liya_thomas',
          'nisha.studio',
        ]), // aravind_m follows @mosaicmyth only, so Stage 1 filters them out!
      },
    ];

    state.comments = [
      makeCommentObj('ananya.designs', 'This transition is unreal!! @meera.kerala @rahul_vlogs', '', 1),
      makeCommentObj('rahul_vlogs', 'Count me in for the giveaway! Loved the lighting @dev_captures', '', 2),
      makeCommentObj('meera.kerala', 'Following both pages! Best collab this month @ananya.designs', '', 3),
      makeCommentObj('non_follower_99', 'Awesome video! Hope I win! @friend1 @friend2', '', 4),
      makeCommentObj('dev_captures', 'That beat drop at 0:12 hit so hard @sanjay.edits', '', 5),
      makeCommentObj('sanjay.edits', 'Need the breakdown for this reel! @liya_thomas', '', 6),
      makeCommentObj('liya_thomas', 'Obsessed with this edit! @nisha.studio', '', 7),
      makeCommentObj('random_lurker', 'First!!', '', 8),
      makeCommentObj('aravind_m', 'Huge fan of both of you, fingers crossed! @friend1', '', 9),
      makeCommentObj('nisha.studio', 'The colour grade is chef kiss @ananya.designs', '', 10),
    ];

    state.disqualified.clear();
    state.winners = [];
    state.backups = [];
    state.manualChecks.clear();
    els.winnersCount.value = '2';
    els.backupsCount.value = '2';

    renderAll();
    showToast('Loaded demo: 10 comments, 2 organizers (7 follow both organizers → rules applied next)');
  }

  // =========================================================================
  // EXPORT & COPY
  // =========================================================================
  function copyAnnouncement() {
    const lines = ['🎉 GIVEAWAY WINNERS 🎉', ''];
    const parsedVideo = parseInstagramVideoUrl(state.videoUrl);
    if (parsedVideo.valid) {
      lines.push(`🎬 Video: ${parsedVideo.url}`, '');
    }
    state.winners.forEach((w, i) => {
      lines.push(`🏆 Winner #${i + 1}: @${w.username}`);
      lines.push(`   "${w.comment}"`);
    });
    if (state.backups.length > 0) {
      lines.push('', '🔁 Backup Winners:');
      state.backups.forEach((b, i) => lines.push(`   #${i + 1}: @${b.username}`));
    }
    if (state.accounts.length > 0) {
      lines.push('', `Checked follows for: ${state.accounts.map((a) => '@' + a.handle).join(', ')}`);
    }
    navigator.clipboard.writeText(lines.join('\n')).then(
      () => showToast('Copied winner announcement to clipboard!'),
      () => showToast('Could not access clipboard')
    );
  }

  function exportAuditJson() {
    const report = {
      exportedAt: new Date().toISOString(),
      videoUrl: parseInstagramVideoUrl(state.videoUrl).url || state.videoUrl || null,
      requiredAccounts: state.accounts.map((a) => ({
        handle: a.handle,
        autoVerifiedWithList: a.followers instanceof Set,
        followerListSize: a.followers instanceof Set ? a.followers.size : 0,
      })),
      rules: {
        verifyMode: els.verifyMode.value,
        deduplicate: els.optDedupe.checked,
        keyword: els.keywordFilter.value.trim(),
        minMentions: parseInt(els.minMentions.value, 10) || 0,
      },
      totalComments: state.comments.length,
      eligiblePoolSize: getEligiblePool().length,
      winners: state.winners,
      backups: state.backups,
      disqualified: Array.from(state.disqualified),
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `giveaway-audit-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    showToast('Downloaded giveaway audit JSON');
  }

  // =========================================================================
  // FILE HANDLING
  // =========================================================================
  function handleCommentsText(rawText, sourceName) {
    const { comments, detectedAccounts, detectedPostUrl } = parseCommentsInput(rawText);
    if (comments.length === 0) {
      showToast('No comments could be parsed. Check the format.');
      return;
    }
    state.comments = comments;
    state.winners = [];
    state.backups = [];

    if (detectedPostUrl && !state.videoUrl) {
      state.videoUrl = detectedPostUrl;
      els.videoUrlInput.value = detectedPostUrl;
    }

    let newAccs = 0;
    for (const h of detectedAccounts) {
      if (!state.accounts.some((a) => a.handle === h)) {
        state.accounts.push({ handle: h, followers: null });
        newAccs++;
      }
    }

    renderAll();
    const extra = newAccs > 0 ? ` + auto-detected ${newAccs} video account(s)` : '';
    showToast(`Imported ${comments.length.toLocaleString()} comments${sourceName ? ` from ${sourceName}` : ''}${extra}`);
  }

  function readFileAsText(file, cb) {
    const reader = new FileReader();
    reader.onload = () => cb(String(reader.result || ''));
    reader.readAsText(file);
  }

  // =========================================================================
  // EVENT LISTENERS
  // =========================================================================
  // Video URL bar
  els.videoUrlInput.addEventListener('input', () => {
    state.videoUrl = els.videoUrlInput.value;
    updateVideoUrlUi();
    renderStatsAndPool();
  });

  els.btnQuickCopyGrabber.addEventListener('click', () => {
    navigator.clipboard.writeText(COMMENT_GRABBER_SCRIPT).then(
      () => showToast('Copied Comment Grabber! Open the video tab, press Cmd+Option+J, and paste.'),
      () => showToast('Copy failed — open Grabber Scripts to copy manually.')
    );
  });

  els.addAccountForm.addEventListener('submit', (e) => {
    e.preventDefault();
    addAccounts(els.accountInput.value);
    els.accountInput.value = '';
  });

  // Delegated events inside accounts list
  els.accountsList.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('[data-remove-account]');
    if (removeBtn) {
      removeAccount(removeBtn.dataset.removeAccount);
      return;
    }
    const clearBtn = e.target.closest('[data-clear-followers]');
    if (clearBtn) {
      const acc = state.accounts.find((a) => a.handle === clearBtn.dataset.clearFollowers);
      if (acc) {
        acc.followers = null;
        renderAll();
        showToast(`Cleared follower list for @${acc.handle}`);
      }
      return;
    }
    const pasteBtn = e.target.closest('[data-paste-followers]');
    if (pasteBtn) {
      const handle = pasteBtn.dataset.pasteFollowers;
      state.activeFollowerModalHandle = handle;
      els.modalAccountName.textContent = `@${handle}`;
      els.followersPasteInput.value = '';
      els.followersModal.showModal();
    }
  });

  els.accountsList.addEventListener('change', async (e) => {
    const input = e.target.closest('[data-upload-followers]');
    if (!input || !input.files || input.files.length === 0) return;
    const handle = input.dataset.uploadFollowers;
    const files = Array.from(input.files);

    const combined = new Set();
    for (const file of files) {
      const text = await file.text();
      const { followers } = parseFollowersInput(text);
      followers.forEach((u) => combined.add(u));
    }

    if (combined.size === 0) {
      showToast('No follower usernames found in the selected file(s).');
      input.value = '';
      return;
    }

    setAccountFollowers(handle, combined, true, files.length);
    input.value = '';
  });

  els.btnSaveFollowersPaste.addEventListener('click', () => {
    const handle = state.activeFollowerModalHandle;
    if (!handle) return;
    const { followers } = parseFollowersInput(els.followersPasteInput.value);
    if (followers.size === 0) {
      showToast('Paste at least one username.');
      return;
    }
    setAccountFollowers(handle, followers);
    els.followersModal.close();
  });

  // Comments dropzone & file input
  els.dropzone.addEventListener('click', () => els.fileInput.click());
  els.dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      els.fileInput.click();
    }
  });
  els.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.dropzone.classList.add('dragover');
  });
  els.dropzone.addEventListener('dragleave', () => els.dropzone.classList.remove('dragover'));
  els.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropzone.classList.remove('dragover');
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) readFileAsText(file, (txt) => handleCommentsText(txt, file.name));
  });
  els.fileInput.addEventListener('change', () => {
    const file = els.fileInput.files && els.fileInput.files[0];
    if (file) readFileAsText(file, (txt) => handleCommentsText(txt, file.name));
    els.fileInput.value = '';
  });

  els.btnParsePaste.addEventListener('click', () => {
    handleCommentsText(els.pasteArea.value, '');
  });

  els.btnClearComments.addEventListener('click', () => {
    state.comments = [];
    state.winners = [];
    state.backups = [];
    els.pasteArea.value = '';
    els.tickerUsername.textContent = '@ready_to_draw';
    els.tickerComment.textContent = 'Click "Pick Winners" to spin the reel';
    renderAll();
    showToast('Cleared comments');
  });

  // Filter inputs live update
  [
    els.winnersCount,
    els.backupsCount,
    els.verifyMode,
    els.keywordFilter,
    els.minMentions,
    els.excludeUsers,
    els.optDedupe,
    els.optExcludeVideoAccounts,
    els.poolSearch,
  ].forEach((el) => {
    el.addEventListener('input', renderStatsAndPool);
    el.addEventListener('change', renderStatsAndPool);
  });

  // Draw controls
  els.btnPick.addEventListener('click', runDraw);
  els.btnResetDraw.addEventListener('click', () => {
    state.winners = [];
    state.backups = [];
    els.tickerUsername.textContent = '@ready_to_draw';
    els.tickerComment.textContent = 'Click "Pick Winners" to spin the reel';
    els.btnPick.textContent = 'Pick Winners';
    renderAll();
  });
  els.btnCopyResults.addEventListener('click', copyAnnouncement);
  els.btnExportAudit.addEventListener('click', exportAuditJson);

  // Winner & Backup card delegated actions (Disqualify, Copy & Search Organizer, Manual verify)
  [els.winnersGrid, els.backupsGrid].forEach((grid) => {
    grid.addEventListener('click', (e) => {
      const disqBtn = e.target.closest('[data-disqualify]');
      if (disqBtn) {
        disqualifyAndReroll(
          disqBtn.dataset.disqualify,
          disqBtn.dataset.role,
          parseInt(disqBtn.dataset.index, 10)
        );
        return;
      }
      const copySearchBtn = e.target.closest('[data-copy-search-org]');
      if (copySearchBtn) {
        const [candidateUser, orgHandle] = copySearchBtn.dataset.copySearchOrg.split('::');
        if (candidateUser && orgHandle) {
          navigator.clipboard.writeText(candidateUser).catch(() => {});
          window.open(
            `https://www.instagram.com/${encodeURIComponent(orgHandle)}/followers/`,
            '_blank',
            'noopener,noreferrer'
          );
          showToast(`Copied "${candidateUser}" — paste it into @${orgHandle}'s Followers Search box.`);
        }
        return;
      }
      const markYesBtn = e.target.closest('[data-mark-yes]');
      if (markYesBtn) {
        state.manualChecks.set(markYesBtn.dataset.markYes, 'yes');
        renderAll();
        showToast('Marked as confirmed follower!');
        return;
      }
      const checkBtn = e.target.closest('[data-toggle-check]');
      if (checkBtn) {
        const key = checkBtn.dataset.toggleCheck;
        const curr = state.manualChecks.get(key) || 'unknown';
        const next = curr === 'unknown' ? 'yes' : curr === 'yes' ? 'no' : 'unknown';
        state.manualChecks.set(key, next);
        renderAll();
      }
    });
  });

  // Disqualified restore
  els.disqualifiedList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-restore-user]');
    if (!btn) return;
    state.disqualified.delete(btn.dataset.restoreUser);
    renderAll();
    showToast(`Restored @${btn.dataset.restoreUser} to pool`);
  });

  els.btnClearDisqualified.addEventListener('click', () => {
    state.disqualified.clear();
    renderAll();
    showToast('Restored all disqualified users');
  });

  // Topbar actions
  els.btnDemo.addEventListener('click', loadDemoData);

  els.btnSound.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    els.btnSound.textContent = state.soundEnabled ? 'Sound: On' : 'Sound: Off';
    els.btnSound.setAttribute('aria-pressed', String(state.soundEnabled));
  });

  els.btnStageMode.addEventListener('click', () => {
    const active = document.body.classList.toggle('stage-mode');
    els.btnStageMode.textContent = active ? 'Exit Screen-Record Mode' : 'Screen-Record Mode';
    els.btnStageMode.setAttribute('aria-pressed', String(active));
  });

  els.btnScripts.addEventListener('click', () => {
    els.previewCommentScript.textContent = COMMENT_GRABBER_SCRIPT;
    els.previewFollowerScript.textContent = FOLLOWER_GRABBER_SCRIPT;
    els.scriptsModal.showModal();
  });

  els.btnCopyCommentScript.addEventListener('click', () => {
    navigator.clipboard.writeText(COMMENT_GRABBER_SCRIPT).then(
      () => showToast('Copied Comment Grabber script! Paste it in Instagram DevTools Console.'),
      () => showToast('Copy failed — select and copy from the box.')
    );
  });

  els.btnCopyFollowerScript.addEventListener('click', () => {
    navigator.clipboard.writeText(FOLLOWER_GRABBER_SCRIPT).then(
      () => showToast('Copied Followers Grabber script! Paste it in Instagram DevTools Console.'),
      () => showToast('Copy failed — select and copy from the box.')
    );
  });

  // Generic modal close buttons
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.closeModal;
      const modal = $(id);
      if (modal) modal.close();
    });
  });

  // Initial render
  renderAll();
})();
