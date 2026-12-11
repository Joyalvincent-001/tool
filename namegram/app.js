(() => {
  const state = {
    items: [],
    availability: {},
    savedIds: new Set(JSON.parse(localStorage.getItem('namegram_saved') || '[]')),
    filter: 'all',
    hideTaken: false,
    lastQuery: null,
    hasBackend: null // detected once via /api/health
  };

  const PLATFORMS = [
    { key: 'com', short: '.com', label: '.com Domain' },
    { key: 'io', short: '.io', label: '.io Domain' },
    { key: 'co', short: '.co', label: '.co Domain' },
    { key: 'instagram', short: 'IG', label: 'Instagram' },
    { key: 'youtube', short: 'YT', label: 'YouTube' },
    { key: 'tiktok', short: 'TT', label: 'TikTok' },
    { key: 'x', short: 'X', label: 'X / Twitter' },
    { key: 'github', short: 'GH', label: 'GitHub' },
    { key: 'reddit', short: 'RD', label: 'Reddit' }
  ];

  // Detect whether local Node backend is running (vs static GitHub Pages)
  async function detectBackend() {
    if (state.hasBackend !== null) return state.hasBackend;
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const data = res.ok ? await res.json() : null;
      state.hasBackend = Boolean(data && data.ok);
    } catch {
      state.hasBackend = false;
    }
    return state.hasBackend;
  }

  // ---- Browser-side availability checker (for GitHub Pages static hosting) ----
  const browserCache = new Map();

  async function browserFetchJson(url, timeoutMs = 4500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      return { status: res.status, json: res.ok ? await res.json().catch(() => null) : null };
    } catch {
      return { status: 0, json: null };
    } finally {
      clearTimeout(timer);
    }
  }

  async function browserCheckDomain(label, tld) {
    const clean = String(label || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const domain = `${clean}.${tld}`;
    const url = `https://${domain}`;
    if (!clean) return { platform: `.${tld}`, target: domain, status: 'invalid', url };

    // Use Google DNS-over-HTTPS (CORS-enabled)
    const doh = await browserFetchJson(
      `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=NS`
    );
    if (doh.json) {
      if (doh.json.Status === 3) {
        return { platform: `.${tld}`, target: domain, status: 'available', url, reason: 'No DNS record (NXDOMAIN)' };
      }
      if (Array.isArray(doh.json.Answer) && doh.json.Answer.length > 0) {
        return { platform: `.${tld}`, target: domain, status: 'taken', url, reason: 'Active DNS nameservers found' };
      }
    }
    return { platform: `.${tld}`, target: domain, status: 'unverified', url, reason: 'Click to verify' };
  }

  async function browserCheckGitHub(handle) {
    const clean = handle.replace(/[._]/g, '');
    const url = `https://github.com/${encodeURIComponent(clean)}`;
    const res = await browserFetchJson(`https://api.github.com/users/${encodeURIComponent(clean)}`);
    if (res.status === 404) return { platform: 'github', label: 'GitHub', target: `@${clean}`, status: 'available', url, reason: 'Available on GitHub' };
    if (res.status === 200) return { platform: 'github', label: 'GitHub', target: `@${clean}`, status: 'taken', url, reason: 'GitHub profile exists' };
    return { platform: 'github', label: 'GitHub', target: `@${clean}`, status: 'unverified', url, reason: 'Click to verify on GitHub' };
  }

  async function browserCheckReddit(handle) {
    const clean = handle.replace(/\./g, '');
    const url = `https://www.reddit.com/user/${encodeURIComponent(clean)}`;
    const res = await browserFetchJson(`https://www.reddit.com/user/${encodeURIComponent(clean)}/about.json`);
    if (res.status === 404) return { platform: 'reddit', label: 'Reddit', target: `u/${clean}`, status: 'available', url, reason: 'Available on Reddit' };
    if (res.status === 200 && res.json?.data?.name) return { platform: 'reddit', label: 'Reddit', target: `u/${clean}`, status: 'taken', url, reason: 'Reddit user exists' };
    return { platform: 'reddit', label: 'Reddit', target: `u/${clean}`, status: 'unverified', url, reason: 'Click to verify on Reddit' };
  }

  async function browserCheckAllInternet(rawHandle) {
    const handle = window.NameGramEngine.toInstagramHandle(rawHandle);
    if (browserCache.has(handle)) return browserCache.get(handle);

    const domainLabel = handle.replace(/[^a-z0-9]/g, '');
    const [com, io, co, github, reddit] = await Promise.all([
      browserCheckDomain(domainLabel, 'com'),
      browserCheckDomain(domainLabel, 'io'),
      browserCheckDomain(domainLabel, 'co'),
      browserCheckGitHub(handle),
      browserCheckReddit(handle)
    ]);

    const checks = {
      com,
      io,
      co,
      instagram: {
        platform: 'instagram',
        label: 'Instagram',
        target: `@${handle}`,
        status: 'unverified',
        url: `https://www.instagram.com/${encodeURIComponent(handle)}/`,
        reason: 'Click to verify on Instagram (CORS-protected in browser)'
      },
      youtube: {
        platform: 'youtube',
        label: 'YouTube',
        target: `@${handle}`,
        status: 'unverified',
        url: `https://www.youtube.com/@${encodeURIComponent(handle)}`,
        reason: 'Click to verify on YouTube'
      },
      tiktok: {
        platform: 'tiktok',
        label: 'TikTok',
        target: `@${handle}`,
        status: 'unverified',
        url: `https://www.tiktok.com/@${encodeURIComponent(handle)}`,
        reason: 'Click to verify on TikTok'
      },
      x: {
        platform: 'x',
        label: 'X',
        target: `@${handle}`,
        status: 'unverified',
        url: `https://x.com/${encodeURIComponent(handle.replace(/[.-]/g, '').slice(0, 15))}`,
        reason: 'Click to verify on X'
      },
      github,
      reddit
    };

    const allList = Object.values(checks);
    const availableCount = allList.filter(c => c.status === 'available').length;
    const takenCount = allList.filter(c => c.status === 'taken').length;
    const unverifiedCount = allList.filter(c => c.status === 'unverified').length;

    let overall = 'unverified';
    if (takenCount === 0 && availableCount > 0) overall = 'available';
    else if (takenCount > 0 && availableCount > 0) overall = 'partial';
    else if (takenCount > 0 && availableCount === 0) overall = 'taken';

    const result = {
      handle,
      domainLabel,
      overall,
      needsAlternative: com.status === 'taken' || takenCount >= 2,
      summary: { available: availableCount, taken: takenCount, unverified: unverifiedCount, total: allList.length },
      checks,
      checkedAt: new Date().toISOString()
    };
    browserCache.set(handle, result);
    return result;
  }

  // ---- DOM refs ----
  const tabGenerator = document.getElementById('tab-generator');
  const tabChecker = document.getElementById('tab-checker');
  const generateForm = document.getElementById('generate-form');
  const checkerPanel = document.getElementById('checker-panel');
  const singleCheckForm = document.getElementById('single-check-form');
  const singleHandleInput = document.getElementById('single-handle-input');
  const singleCheckBtn = document.getElementById('single-check-btn');
  const singleCheckOutput = document.getElementById('single-check-output');

  const keywordsInput = document.getElementById('keywords-input');
  const styleSelect = document.getElementById('style-select');
  const randomnessSelect = document.getElementById('randomness-select');
  const lengthSelect = document.getElementById('length-select');
  const descInput = document.getElementById('desc-input');
  const generateBtn = document.getElementById('generate-btn');

  const resultsSection = document.getElementById('results-section');
  const cardsGrid = document.getElementById('cards-grid');
  const scanProgress = document.getElementById('scan-progress');
  const scanProgressText = document.getElementById('scan-progress-text');
  const filterPills = document.getElementById('filter-pills');
  const hideTakenToggle = document.getElementById('hide-taken-toggle');
  const loadMoreBtn = document.getElementById('load-more-btn');
  const openSavedBtn = document.getElementById('open-saved-btn');
  const savedCountEl = document.getElementById('saved-count');

  const detailModal = document.getElementById('detail-modal');
  const modalClose = document.getElementById('modal-close');
  const modalBody = document.getElementById('modal-body');

  const geminiKeyInput = document.getElementById('gemini-key-input');
  const saveGeminiKeyBtn = document.getElementById('save-gemini-key-btn');
  const geminiKeyStatus = document.getElementById('gemini-key-status');

  function getGeminiKey() {
    return (localStorage.getItem('namegram_gemini_key') || '').trim();
  }

  function updateGeminiStatus() {
    const key = getGeminiKey();
    if (geminiKeyInput) geminiKeyInput.value = key;
    if (geminiKeyStatus) {
      geminiKeyStatus.textContent = key
        ? 'Gemini AI Boost active ✓'
        : 'Using built-in semantic engine';
      geminiKeyStatus.style.color = key ? '#059669' : '#64748b';
    }
  }
  updateGeminiStatus();

  if (saveGeminiKeyBtn) {
    saveGeminiKeyBtn.addEventListener('click', () => {
      const val = (geminiKeyInput?.value || '').trim();
      if (val) localStorage.setItem('namegram_gemini_key', val);
      else localStorage.removeItem('namegram_gemini_key');
      updateGeminiStatus();
    });
  }

  async function generateWithGemini(payload, apiKey) {
    const prompt = `You are a world-class brand naming strategist (like Namelix / Lexicon Branding).
Generate ${payload.count || 18} sharp, memorable, pronounceable business names for:
- Keywords: ${payload.keywords}
- Brand description: ${payload.description || 'Not provided'}
- Preferred style: ${payload.style}
- Creativity/Randomness: ${payload.randomness}
- Length preference: ${payload.length}
${payload.excludeNames?.length ? `- Do NOT repeat any of these names: ${payload.excludeNames.join(', ')}` : ''}

Rules:
- Every name must be real-brand quality (like Stripe, Brex, Oatly, Notion, Glossier, Gymshark, Blue Bottle).
- NO gibberish, NO ugly consonant clusters, NO generic spam.
- Return ONLY a valid JSON array of objects: [{"name":"...","style":"compound|brandable|short-phrase|alternate|real-words","tagline":"short 3-6 word brand rationale"}]`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      }
    );
    if (!res.ok) throw new Error(`Gemini API ${res.status}`);
    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Empty AI response');

    const kwList = payload.keywords.split(/[\s,]+/).filter(Boolean);
    return parsed
      .filter(x => x && typeof x.name === 'string' && x.name.trim().length >= 3)
      .slice(0, payload.count || 18)
      .map(x =>
        window.NameGramEngine.attachVisualCard(
          {
            name: x.name.trim(),
            style: x.style || 'brandable',
            tagline: x.tagline || 'AI-crafted brand name',
            score: 95
          },
          kwList
        )
      );
  }

  function persistSaved() {
    localStorage.setItem('namegram_saved', JSON.stringify([...state.savedIds]));
    savedCountEl.textContent = String(state.savedIds.size);
  }
  persistSaved();

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderIconSvg(shape, accent) {
    const icons = {
      spark: `<path d="M16 2L19.5 12.5L30 16L19.5 19.5L16 30L12.5 19.5L2 16L12.5 12.5L16 2Z" fill="${accent}"/>`,
      rings: `<circle cx="13" cy="16" r="8" stroke="${accent}" stroke-width="3" fill="none"/><circle cx="20" cy="16" r="8" stroke="${accent}" stroke-width="3" fill="none" opacity="0.65"/>`,
      prism: `<polygon points="16,3 29,27 3,27" fill="none" stroke="${accent}" stroke-width="3"/><polygon points="16,11 23,24 9,24" fill="${accent}" opacity="0.5"/>`,
      wave: `<path d="M3 19C8 10 13 10 16 16C19 22 24 22 29 13" stroke="${accent}" stroke-width="3.5" stroke-linecap="round" fill="none"/>`,
      leaf: `<path d="M6 26C6 12 15 5 27 5C27 17 20 26 6 26Z" fill="${accent}"/>`,
      orbit: `<circle cx="16" cy="16" r="5" fill="${accent}"/><ellipse cx="16" cy="16" rx="13" ry="5.5" transform="rotate(-25 16 16)" stroke="${accent}" stroke-width="2.2" fill="none"/>`,
      hex: `<polygon points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5" stroke="${accent}" stroke-width="3" fill="none"/>`,
      bolt: `<polygon points="18,2 6,18 15,18 13,30 26,14 17,14" fill="${accent}"/>`,
      arch: `<path d="M6 27V15C6 9.5 10.5 5 16 5C21.5 5 26 9.5 26 15V27" stroke="${accent}" stroke-width="3.5" stroke-linecap="round" fill="none"/>`,
      dots: `<circle cx="10" cy="11" r="4" fill="${accent}"/><circle cx="22" cy="11" r="4" fill="${accent}" opacity="0.65"/><circle cx="16" cy="22" r="4" fill="${accent}" opacity="0.85"/>`
    };
    return `<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">${icons[shape] || icons.spark}</svg>`;
  }

  function getVerdict(avail) {
    if (!avail) return { cls: 'verdict-scanning', text: 'Scanning web...' };
    if (avail.overall === 'available') return { cls: 'verdict-available', text: `All Clear (${avail.summary.available} free)` };
    if (avail.needsAlternative || avail.overall === 'taken') return { cls: 'verdict-taken', text: `Taken (${avail.summary.taken} conflicts)` };
    if (avail.overall === 'partial') return { cls: 'verdict-partial', text: `Partial (${avail.summary.available} free)` };
    return { cls: 'verdict-unverified', text: 'Verify on sites' };
  }

  function updateCounters() {
    let available = 0, igFree = 0, comFree = 0, taken = 0;
    for (const item of state.items) {
      const av = state.availability[item.instagramHandle];
      if (!av) continue;
      if (av.overall === 'available') available++;
      if (av.checks?.instagram?.status === 'available') igFree++;
      if (av.checks?.com?.status === 'available') comFree++;
      if (av.needsAlternative || av.overall === 'taken') taken++;
    }
    document.getElementById('count-all').textContent = String(state.items.length);
    document.getElementById('count-available').textContent = String(available);
    document.getElementById('count-ig').textContent = String(igFree);
    document.getElementById('count-com').textContent = String(comFree);
    document.getElementById('count-taken').textContent = String(taken);
    document.getElementById('count-saved').textContent = String(
      state.items.filter(i => state.savedIds.has(i.id)).length
    );
  }

  function filterItems() {
    return state.items.filter(item => {
      const av = state.availability[item.instagramHandle];
      if (state.hideTaken && av && (av.needsAlternative || av.overall === 'taken')) return false;
      if (state.filter === 'all') return true;
      if (state.filter === 'saved') return state.savedIds.has(item.id);
      if (!av) return true;
      if (state.filter === 'available') return av.overall === 'available';
      if (state.filter === 'ig-free') return av.checks?.instagram?.status === 'available';
      if (state.filter === 'com-free') return av.checks?.com?.status === 'available';
      if (state.filter === 'taken') return av.needsAlternative || av.overall === 'taken';
      return true;
    });
  }

  function renderCards() {
    updateCounters();
    const visible = filterItems();
    if (visible.length === 0) {
      cardsGrid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:42px;color:#64748b;">No names match this filter yet. Try switching filters or clicking <strong>+ Generate More</strong>.</div>`;
      return;
    }

    cardsGrid.innerHTML = visible
      .map(item => {
        const av = state.availability[item.instagramHandle];
        const verdict = getVerdict(av);
        const isSaved = state.savedIds.has(item.id);
        const isConflict = av && (av.needsAlternative || av.overall === 'taken');

        const pillsHtml = PLATFORMS.map(p => {
          const check = av?.checks?.[p.key];
          const st = check?.status || 'unverified';
          const cls = st === 'available' ? 'plat-available' : st === 'taken' ? 'plat-taken' : 'plat-unverified';
          const dotCls = st === 'available' ? 'dot-green' : st === 'taken' ? 'dot-red' : 'dot-gray';
          const href = check?.url || '#';
          const title = check ? `${p.label}: ${check.status} — ${check.reason || ''}` : `${p.label}: checking...`;
          return `<a class="plat-pill ${cls}" href="${escapeHtml(href)}" target="_blank" rel="noopener" title="${escapeHtml(title)}"><span class="dot ${dotCls}"></span>${p.short}</a>`;
        }).join('');

        return `
          <article class="brand-card" data-id="${escapeHtml(item.id)}">
            <div class="brand-canvas" data-action="inspect" style="background:${item.visual.bg};color:${item.visual.fg};">
              <span class="card-style-tag">${escapeHtml(item.style)}</span>
              <button class="card-fav ${isSaved ? 'saved' : ''}" data-action="save" type="button" title="Save favorite">♥</button>
              ${renderIconSvg(item.visual.icon, item.visual.accent)}
              <div class="brand-wordmark" style="font-family:'${escapeHtml(item.visual.font)}', sans-serif;">
                ${escapeHtml(item.name)}
              </div>
            </div>
            <div class="card-meta">
              <div class="status-row">
                <span class="handle-text">@${escapeHtml(item.instagramHandle)}</span>
                <span class="verdict-badge ${verdict.cls}">${escapeHtml(verdict.text)}</span>
              </div>
              ${item.tagline ? `<div class="card-tagline" title="${escapeHtml(item.tagline)}">${escapeHtml(item.tagline)}</div>` : ''}
              <div class="platform-grid">${pillsHtml}</div>
              <div class="card-actions">
                <button class="btn-card" data-action="inspect" type="button">Full Report</button>
                ${
                  isConflict
                    ? `<button class="btn-card btn-card-alt" data-action="alternatives" type="button">Use Other Name →</button>`
                    : `<button class="btn-card" data-action="copy" type="button">Copy @handle</button>`
                }
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  async function scanHandlesInChunks(items) {
    const useBackend = await detectBackend();
    scanProgress.classList.remove('hidden');
    const handles = items.map(i => i.instagramHandle);
    const chunkSize = useBackend ? 6 : 4;
    let done = 0;

    for (let i = 0; i < handles.length; i += chunkSize) {
      const chunk = handles.slice(i, i + chunkSize);
      scanProgressText.textContent = `Checking internet availability (${done}/${handles.length} names checked)...`;
      if (useBackend) {
        try {
          const res = await fetch('/api/check-internet', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ handles: chunk })
          });
          const data = await res.json();
          if (data?.results) Object.assign(state.availability, data.results);
        } catch (err) {
          console.error('Check batch failed:', err);
        }
      } else {
        const resList = await Promise.all(chunk.map(h => browserCheckAllInternet(h)));
        resList.forEach((r, idx) => {
          state.availability[chunk[idx]] = r;
        });
      }
      done += chunk.length;
      renderCards();
    }

    scanProgress.classList.add('hidden');
  }

  async function runGeneration(append = false) {
    const keywords = keywordsInput.value.trim();
    if (!keywords) return;

    const payload = {
      keywords,
      description: descInput.value.trim(),
      style: styleSelect.value,
      randomness: randomnessSelect.value,
      length: lengthSelect.value,
      count: 18,
      excludeNames: append ? state.items.map(i => i.name) : []
    };
    state.lastQuery = payload;

    generateBtn.disabled = true;
    loadMoreBtn.disabled = true;
    generateBtn.textContent = 'Generating...';

    try {
      const geminiKey = getGeminiKey();
      const useBackend = await detectBackend();
      let newItems = [];
      if (geminiKey) {
        try {
          generateBtn.textContent = 'AI Naming...';
          newItems = await generateWithGemini(payload, geminiKey);
        } catch (aiErr) {
          console.warn('Gemini fallback to built-in engine:', aiErr);
          newItems = window.NameGramEngine.generateNames(payload);
        }
      } else if (useBackend) {
        const res = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        newItems = data.items || [];
      } else {
        newItems = window.NameGramEngine.generateNames(payload);
      }

      if (append) {
        state.items = [...state.items, ...newItems];
      } else {
        state.items = newItems;
        state.availability = {};
        state.filter = 'all';
        document.querySelectorAll('.filter-pill').forEach(el => {
          el.classList.toggle('active', el.dataset.filter === 'all');
        });
      }

      resultsSection.classList.remove('hidden');
      renderCards();
      await scanHandlesInChunks(newItems);
    } catch (err) {
      alert('Failed to generate names: ' + err.message);
    } finally {
      generateBtn.disabled = false;
      loadMoreBtn.disabled = false;
      generateBtn.textContent = 'Generate & Check';
    }
  }

  async function openModalForItem(item, autoLoadAlts = false) {
    const av = state.availability[item.instagramHandle];
    const verdict = getVerdict(av);

    const tilesHtml = PLATFORMS.map(p => {
      const c = av?.checks?.[p.key];
      const st = c?.status || 'unverified';
      const stCls = st === 'available' ? 'st-available' : st === 'taken' ? 'st-taken' : '';
      const statusLabel = st === 'available' ? 'Available ✓' : st === 'taken' ? 'Taken ✕' : 'Verify on site ↗';
      return `
        <a class="single-tile ${stCls}" href="${escapeHtml(c?.url || '#')}" target="_blank" rel="noopener">
          <strong>${escapeHtml(p.label)}</strong>
          <span>${escapeHtml(c?.target || item.instagramHandle)}</span>
          <span style="font-weight:700;">${statusLabel}</span>
        </a>
      `;
    }).join('');

    modalBody.innerHTML = `
      <div class="modal-hero" style="background:${item.visual.bg};color:${item.visual.fg};">
        ${renderIconSvg(item.visual.icon, item.visual.accent)}
        <div class="brand-wordmark" style="font-size:2.4rem;margin-top:10px;font-family:'${escapeHtml(item.visual.font)}', sans-serif;">
          ${escapeHtml(item.name)}
        </div>
        <div style="margin-top:8px;opacity:0.85;font-size:0.9rem;">
          @${escapeHtml(item.instagramHandle)} · ${escapeHtml(item.domain)}
        </div>
      </div>
      <div class="modal-content">
        <div class="status-row">
          <h3 style="margin:0;">Internet Availability Report</h3>
          <span class="verdict-badge ${verdict.cls}">${escapeHtml(verdict.text)}</span>
        </div>
        <div class="single-grid">${tilesHtml}</div>

        <div class="modal-section-title">Alternative Handles &amp; Replacement Names</div>
        <div id="modal-alts-container">
          <button id="fetch-alts-btn" class="btn-secondary" type="button">
            Find Available Alternatives Across the Internet
          </button>
        </div>
      </div>
    `;

    detailModal.classList.remove('hidden');

    const loadAlts = async () => {
      const container = document.getElementById('modal-alts-container');
      container.innerHTML = `<div class="scan-progress"><div class="spinner"></div><span>Scanning alternative handles &amp; fresh business names across the internet...</span></div>`;
      try {
        const useBackend = await detectBackend();
        let data;
        if (useBackend) {
          const res = await fetch('/api/alternatives', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: item.name,
              keywords: (state.lastQuery?.keywords || '').split(/[\s,]+/).filter(Boolean),
              description: state.lastQuery?.description || '',
              style: state.lastQuery?.style || 'auto',
              length: state.lastQuery?.length || 'any',
              altHandles: item.alternativeHandles,
              excludeNames: state.items.map(i => i.name)
            })
          });
          data = await res.json();
        } else {
          const handleAlternatives = await Promise.all(
            (item.alternativeHandles || []).slice(0, 4).map(h => browserCheckAllInternet(h))
          );
          const repCandidates = window.NameGramEngine.generateNames({
            keywords: state.lastQuery?.keywords || item.name,
            description: state.lastQuery?.description || '',
            style: state.lastQuery?.style || 'auto',
            randomness: 'medium',
            length: state.lastQuery?.length || 'any',
            count: 4,
            excludeNames: [item.name, ...state.items.map(i => i.name)]
          });
          const repChecks = await Promise.all(repCandidates.map(c => browserCheckAllInternet(c.instagramHandle)));
          data = {
            handleAlternatives,
            replacementNames: repCandidates.map((c, idx) => ({ ...c, availability: repChecks[idx] }))
          };
        }

        const handleRows = (data.handleAlternatives || [])
          .map(alt => {
            const v = getVerdict(alt);
            return `
              <div class="alt-row">
                <div>
                  <strong>@${escapeHtml(alt.handle)}</strong>
                  <div style="font-size:0.78rem;color:#64748b;">
                    .com: ${alt.checks?.com?.status || '—'} · IG: ${alt.checks?.instagram?.status || '—'} · GH: ${alt.checks?.github?.status || '—'}
                  </div>
                </div>
                <span class="verdict-badge ${v.cls}">${escapeHtml(v.text)}</span>
              </div>
            `;
          })
          .join('');

        const repRows = (data.replacementNames || [])
          .map((rep, idx) => {
            const v = getVerdict(rep.availability);
            return `
              <div class="alt-row">
                <div>
                  <strong>${escapeHtml(rep.name)}</strong>
                  <span style="font-size:0.8rem;color:#64748b;">(@${escapeHtml(rep.instagramHandle)})</span>
                  <div style="font-size:0.78rem;color:#64748b;">
                    .com: ${rep.availability?.checks?.com?.status || '—'} · IG: ${rep.availability?.checks?.instagram?.status || '—'}
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="verdict-badge ${v.cls}">${escapeHtml(v.text)}</span>
                  <button class="btn-secondary swap-rep-btn" data-rep-index="${idx}" type="button">Use This</button>
                </div>
              </div>
            `;
          })
          .join('');

        container.innerHTML = `
          <div style="font-size:0.82rem;font-weight:700;margin-bottom:6px;">Handle variations for ${escapeHtml(item.name)}</div>
          <div class="alt-list">${handleRows || '<div style="color:#64748b;font-size:0.85rem;">No free handle variations found.</div>'}</div>
          <div style="font-size:0.82rem;font-weight:700;margin:14px 0 6px;">Other Business Names You Can Use Instead</div>
          <div class="alt-list">${repRows}</div>
        `;

        container.querySelectorAll('.swap-rep-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const rep = data.replacementNames[Number(btn.dataset.repIndex)];
            if (!rep) return;
            const idx = state.items.findIndex(i => i.id === item.id);
            if (idx >= 0) {
              state.items[idx] = rep;
              if (rep.availability) state.availability[rep.instagramHandle] = rep.availability;
              renderCards();
              detailModal.classList.add('hidden');
            }
          });
        });
      } catch (err) {
        container.innerHTML = `<div style="color:#b91c1c;">Could not fetch alternatives: ${escapeHtml(err.message)}</div>`;
      }
    };

    document.getElementById('fetch-alts-btn').addEventListener('click', loadAlts);
    if (autoLoadAlts) loadAlts();
  }

  generateForm.addEventListener('submit', e => {
    e.preventDefault();
    runGeneration(false);
  });

  loadMoreBtn.addEventListener('click', () => runGeneration(true));

  filterPills.addEventListener('click', e => {
    const btn = e.target.closest('.filter-pill');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    document.querySelectorAll('.filter-pill').forEach(el => el.classList.remove('active'));
    btn.classList.add('active');
    renderCards();
  });

  hideTakenToggle.addEventListener('change', () => {
    state.hideTaken = hideTakenToggle.checked;
    renderCards();
  });

  openSavedBtn.addEventListener('click', () => {
    if (state.items.length === 0) return;
    state.filter = 'saved';
    document.querySelectorAll('.filter-pill').forEach(el => {
      el.classList.toggle('active', el.dataset.filter === 'saved');
    });
    resultsSection.classList.remove('hidden');
    renderCards();
    resultsSection.scrollIntoView({ behavior: 'smooth' });
  });

  cardsGrid.addEventListener('click', e => {
    const card = e.target.closest('.brand-card');
    if (!card) return;
    const item = state.items.find(i => i.id === card.dataset.id);
    if (!item) return;

    const actionEl = e.target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;

    if (action === 'save') {
      e.stopPropagation();
      if (state.savedIds.has(item.id)) state.savedIds.delete(item.id);
      else state.savedIds.add(item.id);
      persistSaved();
      renderCards();
    } else if (action === 'copy') {
      navigator.clipboard?.writeText(`@${item.instagramHandle}`);
      actionEl.textContent = 'Copied ✓';
      setTimeout(() => (actionEl.textContent = 'Copy @handle'), 1400);
    } else if (action === 'alternatives') {
      openModalForItem(item, true);
    } else if (action === 'inspect') {
      openModalForItem(item, false);
    }
  });

  modalClose.addEventListener('click', () => detailModal.classList.add('hidden'));
  detailModal.addEventListener('click', e => {
    if (e.target === detailModal) detailModal.classList.add('hidden');
  });

  tabGenerator.addEventListener('click', () => {
    tabGenerator.classList.add('active');
    tabChecker.classList.remove('active');
    generateForm.classList.remove('hidden');
    checkerPanel.classList.add('hidden');
  });

  tabChecker.addEventListener('click', () => {
    tabChecker.classList.add('active');
    tabGenerator.classList.remove('active');
    generateForm.classList.add('hidden');
    checkerPanel.classList.remove('hidden');
    singleHandleInput.focus();
  });

  singleCheckForm.addEventListener('submit', async e => {
    e.preventDefault();
    const handle = singleHandleInput.value.trim();
    if (!handle) return;
    singleCheckBtn.disabled = true;
    singleCheckBtn.textContent = 'Checking...';
    singleCheckOutput.classList.remove('hidden');
    singleCheckOutput.innerHTML = `<div class="scan-progress"><div class="spinner"></div><span>Scanning internet platforms for "${escapeHtml(handle)}"...</span></div>`;

    try {
      const useBackend = await detectBackend();
      let data;
      if (useBackend) {
        const res = await fetch(`/api/check-single?handle=${encodeURIComponent(handle)}`);
        data = await res.json();
      } else {
        const result = await browserCheckAllInternet(handle);
        let alternatives = [];
        if (result.needsAlternative) {
          const altList = window.NameGramEngine.generateAlternativeHandles(handle, []);
          alternatives = await Promise.all(altList.slice(0, 3).map(h => browserCheckAllInternet(h)));
        }
        data = { result, alternatives };
      }

      const av = data.result;
      const verdict = getVerdict(av);

      const tiles = PLATFORMS.map(p => {
        const c = av.checks[p.key];
        const stCls = c.status === 'available' ? 'st-available' : c.status === 'taken' ? 'st-taken' : '';
        const statusLabel = c.status === 'available' ? 'Available ✓' : c.status === 'taken' ? 'Taken ✕' : 'Verify on site ↗';
        return `
          <a class="single-tile ${stCls}" href="${escapeHtml(c.url)}" target="_blank" rel="noopener">
            <strong>${escapeHtml(p.label)}</strong>
            <span>${escapeHtml(c.target)}</span>
            <span style="font-weight:700;">${statusLabel}</span>
          </a>
        `;
      }).join('');

      let altHtml = '';
      if (data.alternatives && data.alternatives.length > 0) {
        altHtml = `
          <div class="modal-section-title">This name has conflicts — try these checked alternatives:</div>
          <div class="alt-list">
            ${data.alternatives
              .map(alt => {
                const v = getVerdict(alt);
                return `
                  <div class="alt-row">
                    <div>
                      <strong>@${escapeHtml(alt.handle)}</strong>
                      <span style="font-size:0.78rem;color:#64748b;margin-left:6px;">
                        .com: ${alt.checks.com.status} · IG: ${alt.checks.instagram.status} · GH: ${alt.checks.github.status}
                      </span>
                    </div>
                    <span class="verdict-badge ${v.cls}">${escapeHtml(v.text)}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        `;
      }

      singleCheckOutput.innerHTML = `
        <div class="status-row">
          <strong>Results for "${escapeHtml(av.handle)}"</strong>
          <span class="verdict-badge ${verdict.cls}">${escapeHtml(verdict.text)}</span>
        </div>
        <div class="single-grid">${tiles}</div>
        ${altHtml}
      `;
    } catch (err) {
      singleCheckOutput.innerHTML = `<div style="color:#b91c1c;">Error: ${escapeHtml(err.message)}</div>`;
    } finally {
      singleCheckBtn.disabled = false;
      singleCheckBtn.textContent = 'Check Internet';
    }
  });
})();
