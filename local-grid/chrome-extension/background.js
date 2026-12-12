/**
 * Background Service Worker — Local Falcon Grid Scanner
 *
 * Orchestrates live Google Maps geo-grid scans across a reused background tab,
 * computes Local Falcon metrics (SoLV, ARP, ATRP) progressively, persists scan
 * state and history in chrome.storage.local, and broadcasts live updates.
 */

import { generateGeoGrid, orderPinsCenterOut } from './core/geoGrid.js';
import { findRankInResults } from './core/matcher.js';
import { computeScanMetrics } from './core/metrics.js';
import { scanPinViaSerper, scanPinViaSerpApi } from './core/apiScanner.js';
import {
  detectCurrentMapsPlace,
  scrapeMapsResultsAtPin,
} from './content/maps-scraper.js';

const STORAGE_KEYS = {
  ACTIVE_SCAN: 'lf_active_scan',
  HISTORY: 'lf_scan_history',
  API_SETTINGS: 'lf_api_settings',
};

const API_CONCURRENCY = 5;

const MAX_HISTORY_ITEMS = 50;

let activeScan = null;
let scannerTabId = null;
let isLoopRunning = false;
let controlSignal = 'none'; // 'none' | 'pause' | 'stop'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function generateScanId() {
  return `scan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function saveActiveScan() {
  await chrome.storage.local.set({ [STORAGE_KEYS.ACTIVE_SCAN]: activeScan });
}

async function loadStateFromStorage() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.ACTIVE_SCAN,
    STORAGE_KEYS.HISTORY,
    STORAGE_KEYS.API_SETTINGS,
  ]);
  if (!activeScan && data[STORAGE_KEYS.ACTIVE_SCAN]) {
    activeScan = data[STORAGE_KEYS.ACTIVE_SCAN];
    // If service worker restarted mid-scan, mark as paused so user can resume cleanly
    if (activeScan.status === 'running') {
      activeScan.status = 'paused';
      activeScan.statusMessage =
        'Scan paused after browser sleep. Click Resume to continue.';
      for (const p of activeScan.pins) {
        if (p.status === 'scanning') p.status = 'pending';
      }
      await saveActiveScan();
    }
  }
  return {
    activeScan,
    history: data[STORAGE_KEYS.HISTORY] || [],
    apiSettings: data[STORAGE_KEYS.API_SETTINGS] || {
      scanMode: 'browser',
      serperApiKey: '',
      serpApiKey: '',
    },
  };
}

async function saveScanToHistory(scan) {
  const data = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
  const history = Array.isArray(data[STORAGE_KEYS.HISTORY])
    ? data[STORAGE_KEYS.HISTORY]
    : [];

  const filtered = history.filter((item) => item.id !== scan.id);
  const snapshot = {
    ...scan,
    savedAt: new Date().toISOString(),
  };
  filtered.unshift(snapshot);
  const trimmed = filtered.slice(0, MAX_HISTORY_ITEMS);
  await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: trimmed });
  return trimmed;
}

function broadcastState() {
  chrome.runtime
    .sendMessage({
      type: 'SCAN_STATE_UPDATE',
      scan: activeScan,
      scannerTabId,
    })
    .catch(() => {
      // No dashboard/popup listeners currently open
    });
}

async function ensureScannerTab(initialUrl) {
  if (scannerTabId !== null) {
    try {
      const existing = await chrome.tabs.get(scannerTabId);
      if (existing) return existing.id;
    } catch {
      scannerTabId = null;
    }
  }
  const tab = await chrome.tabs.create({
    url: initialUrl,
    active: false,
  });
  scannerTabId = tab.id;
  return tab.id;
}

async function closeScannerTab() {
  if (scannerTabId === null) return;
  const idToClose = scannerTabId;
  scannerTabId = null;
  try {
    await chrome.tabs.remove(idToClose);
  } catch {
    // Already closed by user
  }
}

function waitForTabComplete(tabId, timeoutMs = 15000) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    };

    const listener = (updatedTabId, info) => {
      if (updatedTabId === tabId && info.status === 'complete') {
        finish();
      }
    };

    const timer = setTimeout(finish, timeoutMs);
    chrome.tabs.onUpdated.addListener(listener);

    chrome.tabs.get(tabId).then((tab) => {
      if (tab && tab.status === 'complete') {
        finish();
      }
    }).catch(finish);
  });
}

function buildMapsSearchUrl(keyword, lat, lng, zoom) {
  const encodedQuery = encodeURIComponent(keyword.trim());
  return `https://www.google.com/maps/search/${encodedQuery}/@${lat.toFixed(6)},${lng.toFixed(6)},${zoom}z?hl=en`;
}

async function scanSinglePin(pin, scan) {
  const url = buildMapsSearchUrl(
    scan.keyword,
    pin.lat,
    pin.lng,
    scan.meta.mapsZoom
  );

  const tabId = await ensureScannerTab(url);
  await chrome.tabs.update(tabId, { url });
  await waitForTabComplete(tabId, 15000);
  // Allow Maps SPA to hydrate
  await sleep(1100);

  const injection = await chrome.scripting.executeScript({
    target: { tabId },
    func: scrapeMapsResultsAtPin,
    args: [{ maxResults: 20, waitTimeoutMs: 14000 }],
  });

  const payload = injection?.[0]?.result;
  if (!payload) {
    throw new Error('Failed to read results from Google Maps tab.');
  }
  return payload;
}

async function runApiScanLoop(pendingPins) {
  const settingsData = await chrome.storage.local.get(STORAGE_KEYS.API_SETTINGS);
  const apiSettings = settingsData[STORAGE_KEYS.API_SETTINGS] || {};
  const mode = activeScan.scanMode;
  const apiKey = mode === 'serper' ? apiSettings.serperApiKey : apiSettings.serpApiKey;

  if (!apiKey || !apiKey.trim()) {
    activeScan.status = 'paused';
    activeScan.statusMessage = `Missing API key for ${mode === 'serper' ? 'Serper.dev' : 'SerpApi'}. Enter your key and resume.`;
    return;
  }

  const providerLabel = mode === 'serper' ? 'Serper.dev' : 'SerpApi';
  const scannerFn = mode === 'serper' ? scanPinViaSerper : scanPinViaSerpApi;

  for (let i = 0; i < pendingPins.length; i += API_CONCURRENCY) {
    if (controlSignal === 'stop') {
      activeScan.status = 'stopped';
      activeScan.statusMessage = 'Scan stopped by user.';
      break;
    }
    if (controlSignal === 'pause') {
      activeScan.status = 'paused';
      activeScan.statusMessage = 'Scan paused. Click Resume to continue.';
      break;
    }

    const batch = pendingPins.slice(i, i + API_CONCURRENCY);
    for (const p of batch) {
      const ref = activeScan.pins.find((x) => x.id === p.id);
      if (ref && ref.enabled) {
        ref.status = 'scanning';
        ref.error = null;
      }
    }
    activeScan.statusMessage = `Scanning ${batch.length} pins in parallel via ${providerLabel}...`;
    await saveActiveScan();
    broadcastState();

    let authFailureMsg = null;

    await Promise.all(
      batch.map(async (p) => {
        const pinRef = activeScan.pins.find((x) => x.id === p.id);
        if (!pinRef || !pinRef.enabled) return;

        try {
          const scraped = await scannerFn({
            apiKey,
            keyword: activeScan.keyword,
            lat: pinRef.lat,
            lng: pinRef.lng,
            zoom: activeScan.meta.mapsZoom,
          });
          pinRef.results = scraped.results || [];
          pinRef.rank = findRankInResults(activeScan.target, pinRef.results);
          pinRef.status = 'done';
          pinRef.scannedAt = new Date().toISOString();
        } catch (err) {
          const msg = err?.message || 'API error while scanning pin.';
          if (/auth error|invalid api key|credits/i.test(msg)) {
            authFailureMsg = msg;
            pinRef.status = 'pending';
          } else {
            pinRef.status = 'error';
            pinRef.error = msg;
          }
        }
      })
    );

    activeScan.metrics = computeScanMetrics(activeScan.pins);
    activeScan.updatedAt = new Date().toISOString();

    if (authFailureMsg) {
      activeScan.status = 'paused';
      activeScan.statusMessage = authFailureMsg;
      await saveActiveScan();
      broadcastState();
      return;
    }

    await saveActiveScan();
    broadcastState();
  }
}

async function runScanLoop() {
  if (isLoopRunning || !activeScan) return;
  isLoopRunning = true;
  controlSignal = 'none';

  try {
    const isApiMode =
      activeScan.scanMode === 'serper' || activeScan.scanMode === 'serpapi';

    activeScan.status = 'running';
    activeScan.statusMessage = isApiMode
      ? `Running Fast API scan (${activeScan.scanMode === 'serper' ? 'Serper.dev' : 'SerpApi'})...`
      : 'Scanning geo-grid coordinates on Google Maps...';
    await saveActiveScan();
    broadcastState();

    const orderedPins = orderPinsCenterOut(activeScan.pins);
    const pendingPins = orderedPins.filter(
      (p) => p.status === 'pending' || p.status === 'error'
    );

    if (isApiMode) {
      await runApiScanLoop(pendingPins);
    } else {
      const baseDelayMs = Math.max(1200, Number(activeScan.delayMs) || 2800);

      for (let i = 0; i < pendingPins.length; i++) {
        if (controlSignal === 'stop') {
          activeScan.status = 'stopped';
          activeScan.statusMessage = 'Scan stopped by user.';
          break;
        }
        if (controlSignal === 'pause') {
          activeScan.status = 'paused';
          activeScan.statusMessage = 'Scan paused. Click Resume to continue.';
          break;
        }

        const pinRef = activeScan.pins.find((p) => p.id === pendingPins[i].id);
        if (!pinRef || !pinRef.enabled) continue;

        pinRef.status = 'scanning';
        pinRef.error = null;
        activeScan.currentPinId = pinRef.id;
        activeScan.statusMessage = `Scanning pin (${pinRef.row + 1}, ${pinRef.col + 1}) — ${pinRef.lat.toFixed(4)}, ${pinRef.lng.toFixed(4)}`;
        await saveActiveScan();
        broadcastState();

        try {
          const scraped = await scanSinglePin(pinRef, activeScan);

          if (scraped.blocked) {
            pinRef.status = 'pending';
            activeScan.status = 'blocked';
            activeScan.statusMessage = scraped.reason;
            await saveActiveScan();
            broadcastState();
            // Keep scanner tab open so the user can inspect/resolve consent or verification
            return;
          }

          pinRef.results = scraped.results || [];
          pinRef.rank = findRankInResults(activeScan.target, pinRef.results);
          pinRef.status = 'done';
          pinRef.scannedAt = new Date().toISOString();
        } catch (err) {
          pinRef.status = 'error';
          pinRef.error = err?.message || 'Unknown error while scanning pin.';
        }

        // Recompute live Local Falcon metrics after every pin
        activeScan.metrics = computeScanMetrics(activeScan.pins);
        activeScan.updatedAt = new Date().toISOString();
        await saveActiveScan();
        broadcastState();

        // Polite randomized delay before next pin
        const hasMore = i < pendingPins.length - 1;
        if (hasMore && controlSignal === 'none') {
          const jitter = baseDelayMs * (0.85 + Math.random() * 0.3);
          const step = 250;
          let waited = 0;
          while (waited < jitter && controlSignal === 'none') {
            await sleep(Math.min(step, jitter - waited));
            waited += step;
          }
        }
      }
    }

    // Determine terminal state if not paused/stopped/blocked
    if (activeScan.status === 'running') {
      activeScan.status = 'completed';
      activeScan.completedAt = new Date().toISOString();
      activeScan.currentPinId = null;
      activeScan.statusMessage = 'Scan complete.';
      await closeScannerTab();
      await saveScanToHistory(activeScan);
    } else if (activeScan.status === 'stopped') {
      activeScan.currentPinId = null;
      await closeScannerTab();
      // Save partial scan to history if at least 1 pin was scanned
      if (activeScan.metrics?.scannedCount > 0) {
        await saveScanToHistory(activeScan);
      }
    }

    await saveActiveScan();
    broadcastState();
  } finally {
    isLoopRunning = false;
  }
}

async function handleStartScan(payload) {
  if (isLoopRunning) {
    throw new Error('A scan is already running. Stop or pause it first.');
  }

  const {
    businessName,
    ftid = null,
    keyword,
    centerLat,
    centerLng,
    gridSize = 5,
    radius = 3,
    unit = 'mi',
    shape = 'square',
    delayMs = 2800,
    disabledPinIds = [],
    scanMode = 'browser',
    apiKey = '',
  } = payload;

  if (!businessName || !businessName.trim()) {
    throw new Error('Business name is required.');
  }
  if (!keyword || !keyword.trim()) {
    throw new Error('Search keyword is required.');
  }
  if ((scanMode === 'serper' || scanMode === 'serpapi') && !apiKey.trim()) {
    throw new Error(
      `Please enter your ${scanMode === 'serper' ? 'Serper.dev' : 'SerpApi'} API key, or switch to Free Browser Tab mode.`
    );
  }

  // Persist API settings locally (key is never stored inside scan snapshots/exports)
  const prevSettings =
    (await chrome.storage.local.get(STORAGE_KEYS.API_SETTINGS))[
      STORAGE_KEYS.API_SETTINGS
    ] || {};
  const nextSettings = {
    scanMode,
    serperApiKey:
      scanMode === 'serper' ? apiKey.trim() : prevSettings.serperApiKey || '',
    serpApiKey:
      scanMode === 'serpapi' ? apiKey.trim() : prevSettings.serpApiKey || '',
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.API_SETTINGS]: nextSettings });

  const grid = generateGeoGrid({
    centerLat,
    centerLng,
    gridSize,
    radius,
    unit,
    shape,
  });

  const disabledSet = new Set(disabledPinIds);
  for (const pin of grid.pins) {
    if (disabledSet.has(pin.id)) {
      pin.enabled = false;
      pin.status = 'disabled';
    }
  }

  const enabledCount = grid.pins.filter((p) => p.enabled).length;
  if (enabledCount === 0) {
    throw new Error('At least one grid pin must be enabled.');
  }

  activeScan = {
    id: generateScanId(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    completedAt: null,
    status: 'running',
    statusMessage: 'Initializing geo-grid scan...',
    currentPinId: null,
    target: {
      name: businessName.trim(),
      ftid: ftid || null,
    },
    keyword: keyword.trim(),
    scanMode,
    delayMs: Number(delayMs) || 2800,
    meta: grid.meta,
    pins: grid.pins,
    metrics: computeScanMetrics(grid.pins),
  };

  await saveActiveScan();
  broadcastState();

  // Launch loop asynchronously
  runScanLoop();
  return activeScan;
}

async function handleDetectActiveMapsTab() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  // Prefer active tab if it's Google Maps, otherwise any open Google Maps tab
  const activeTab = tabs.find((t) => t.active && /google\.[^/]+\/maps/i.test(t.url || ''));
  const mapsTab =
    activeTab || tabs.find((t) => /google\.[^/]+\/maps/i.test(t.url || '') && t.id !== scannerTabId);

  if (!mapsTab) {
    return {
      found: false,
      message: 'No open Google Maps tab found. Open a business on Google Maps first.',
    };
  }

  const result = await chrome.scripting.executeScript({
    target: { tabId: mapsTab.id },
    func: detectCurrentMapsPlace,
  });

  const place = result?.[0]?.result;
  if (!place || !place.isMaps) {
    return { found: false, message: 'Could not read business info from the Google Maps tab.' };
  }

  return {
    found: true,
    ...place,
  };
}

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === scannerTabId) {
    scannerTabId = null;
    if (isLoopRunning) {
      controlSignal = 'pause';
    }
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case 'GET_STATE': {
          const state = await loadStateFromStorage();
          sendResponse({ ok: true, ...state, scannerTabId });
          break;
        }

        case 'START_SCAN': {
          const scan = await handleStartScan(message.payload);
          sendResponse({ ok: true, scan });
          break;
        }

        case 'PAUSE_SCAN': {
          controlSignal = 'pause';
          sendResponse({ ok: true });
          break;
        }

        case 'RESUME_SCAN': {
          await loadStateFromStorage();
          if (!activeScan) {
            throw new Error('No scan available to resume.');
          }
          runScanLoop();
          sendResponse({ ok: true, scan: activeScan });
          break;
        }

        case 'STOP_SCAN': {
          controlSignal = 'stop';
          if (!isLoopRunning && activeScan) {
            activeScan.status = 'stopped';
            activeScan.statusMessage = 'Scan stopped by user.';
            await closeScannerTab();
            if (activeScan.metrics?.scannedCount > 0) {
              await saveScanToHistory(activeScan);
            }
            await saveActiveScan();
            broadcastState();
          }
          sendResponse({ ok: true });
          break;
        }

        case 'FOCUS_SCANNER_TAB': {
          if (scannerTabId !== null) {
            const tab = await chrome.tabs.update(scannerTabId, { active: true });
            if (tab?.windowId) {
              await chrome.windows.update(tab.windowId, { focused: true });
            }
            sendResponse({ ok: true });
          } else {
            sendResponse({ ok: false, error: 'Scanner tab is not open.' });
          }
          break;
        }

        case 'DETECT_MAPS_PLACE': {
          const detected = await handleDetectActiveMapsTab();
          sendResponse({ ok: true, detected });
          break;
        }

        case 'LOAD_HISTORY_SCAN': {
          const data = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
          const history = data[STORAGE_KEYS.HISTORY] || [];
          const found = history.find((s) => s.id === message.scanId);
          if (!found) throw new Error('Scan not found in history.');
          if (!isLoopRunning) {
            activeScan = found;
            await saveActiveScan();
            broadcastState();
          }
          sendResponse({ ok: true, scan: found });
          break;
        }

        case 'DELETE_HISTORY_SCAN': {
          const data = await chrome.storage.local.get(STORAGE_KEYS.HISTORY);
          const history = (data[STORAGE_KEYS.HISTORY] || []).filter(
            (s) => s.id !== message.scanId
          );
          await chrome.storage.local.set({ [STORAGE_KEYS.HISTORY]: history });
          sendResponse({ ok: true, history });
          break;
        }

        case 'SAVE_API_SETTINGS': {
          await chrome.storage.local.set({
            [STORAGE_KEYS.API_SETTINGS]: message.settings,
          });
          sendResponse({ ok: true });
          break;
        }

        case 'OPEN_DASHBOARD': {
          const url = chrome.runtime.getURL('dashboard.html');
          const existing = await chrome.tabs.query({ url });
          if (existing.length > 0) {
            await chrome.tabs.update(existing[0].id, { active: true });
            await chrome.windows.update(existing[0].windowId, { focused: true });
          } else {
            await chrome.tabs.create({ url });
          }
          sendResponse({ ok: true });
          break;
        }

        default:
          sendResponse({ ok: false, error: `Unknown message type: ${message.type}` });
      }
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  })();

  return true; // keep channel open for async response
});
