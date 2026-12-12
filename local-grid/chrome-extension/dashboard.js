import { generateGeoGrid } from './core/geoGrid.js';
import { getCompetitorKey, isTargetBusinessMatch } from './core/matcher.js';
import {
  buildCompetitorLeaderboard,
  computeScanMetrics,
  getRankStyle,
} from './core/metrics.js';
import { GeoGridMap } from './ui/mapCanvas.js';
import { exportMapPng, exportScanCsv, exportScanJson } from './ui/exporters.js';

const $ = (id) => document.getElementById(id);

const els = {
  btnDetectMaps: $('btnDetectMaps'),
  detectStatus: $('detectStatus'),
  inputBusiness: $('inputBusiness'),
  inputFtid: $('inputFtid'),
  inputKeyword: $('inputKeyword'),
  inputAddress: $('inputAddress'),
  btnGeocode: $('btnGeocode'),
  inputLat: $('inputLat'),
  inputLng: $('inputLng'),
  btnPickCenter: $('btnPickCenter'),
  selectGridSize: $('selectGridSize'),
  selectShape: $('selectShape'),
  inputRadius: $('inputRadius'),
  selectUnit: $('selectUnit'),
  selectScanMode: $('selectScanMode'),
  apiKeyGroup: $('apiKeyGroup'),
  labelApiKey: $('labelApiKey'),
  inputApiKey: $('inputApiKey'),
  apiKeyHelp: $('apiKeyHelp'),
  delayGroup: $('delayGroup'),
  selectDelay: $('selectDelay'),
  gridEstimate: $('gridEstimate'),
  btnStartScan: $('btnStartScan'),
  activeControls: $('activeControls'),
  btnPauseResume: $('btnPauseResume'),
  btnStopScan: $('btnStopScan'),
  blockedBanner: $('blockedBanner'),
  blockedText: $('blockedText'),
  btnFocusScannerTab: $('btnFocusScannerTab'),
  btnResumeAfterBlock: $('btnResumeAfterBlock'),

  metricSolv: $('metricSolv'),
  metricSolvSub: $('metricSolvSub'),
  metricArp: $('metricArp'),
  metricAtrp: $('metricAtrp'),
  metricFound: $('metricFound'),
  metricProgress: $('metricProgress'),
  distBar: $('distBar'),
  distLegend: $('distLegend'),

  statusDot: $('statusDot'),
  statusMessage: $('statusMessage'),
  perspectiveChip: $('perspectiveChip'),
  perspectiveName: $('perspectiveName'),
  btnResetPerspective: $('btnResetPerspective'),

  btnViewMapsTab: $('btnViewMapsTab'),
  btnExportPng: $('btnExportPng'),
  btnExportCsv: $('btnExportCsv'),
  btnExportJson: $('btnExportJson'),

  btnZoomIn: $('btnZoomIn'),
  btnZoomOut: $('btnZoomOut'),
  btnFitGrid: $('btnFitGrid'),

  competitorList: $('competitorList'),
  pinSerpTitle: $('pinSerpTitle'),
  pinOpenMapsLink: $('pinOpenMapsLink'),
  pinSerpList: $('pinSerpList'),
  historyList: $('historyList'),
  compareBox: $('compareBox'),
};

let currentScan = null;
let scanHistory = [];
let apiSettings = { scanMode: 'browser', serperApiKey: '', serpApiKey: '' };
let previewDisabledPinIds = new Set();
let perspectiveBusiness = null; // null = target business, or competitor object
let selectedPinId = null;
let isPickCenterMode = false;

const map = new GeoGridMap($('gridMapCanvas'), {
  onPinClick: handlePinClick,
  onMapClick: handleMapClickForCenter,
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sendBg(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (!response?.ok) {
        reject(new Error(response?.error || 'Request failed'));
        return;
      }
      resolve(response);
    });
  });
}

function isScanLive() {
  return (
    currentScan &&
    ['running', 'paused', 'blocked'].includes(currentScan.status)
  );
}

function getPreviewGrid() {
  try {
    const grid = generateGeoGrid({
      centerLat: Number(els.inputLat.value),
      centerLng: Number(els.inputLng.value),
      gridSize: Number(els.selectGridSize.value),
      radius: Number(els.inputRadius.value),
      unit: els.selectUnit.value,
      shape: els.selectShape.value,
    });
    for (const pin of grid.pins) {
      if (previewDisabledPinIds.has(pin.id)) {
        pin.enabled = false;
        pin.status = 'disabled';
      }
    }
    return grid;
  } catch {
    return null;
  }
}

function updateScanModeUI() {
  const mode = els.selectScanMode.value;
  const isApi = mode === 'serper' || mode === 'serpapi';
  els.apiKeyGroup.classList.toggle('hidden', !isApi);
  els.delayGroup.classList.toggle('hidden', isApi);

  if (mode === 'serper') {
    els.labelApiKey.textContent = 'Serper.dev API Key (stored locally)';
    els.inputApiKey.value = apiSettings.serperApiKey || '';
    els.apiKeyHelp.innerHTML =
      'Get 2,500 free queries at <a href="https://serper.dev" target="_blank" rel="noopener noreferrer" style="color:#60a5fa;">serper.dev</a> (runs 5 pins in parallel).';
  } else if (mode === 'serpapi') {
    els.labelApiKey.textContent = 'SerpApi Key (stored locally)';
    els.inputApiKey.value = apiSettings.serpApiKey || '';
    els.apiKeyHelp.innerHTML =
      'Get 100 free searches/mo at <a href="https://serpapi.com" target="_blank" rel="noopener noreferrer" style="color:#60a5fa;">serpapi.com</a> (runs 5 pins in parallel).';
  }
}

function updatePreviewGrid(shouldFit = false) {
  const grid = getPreviewGrid();
  if (!grid) return;

  const activeCount = grid.pins.filter((p) => p.enabled).length;
  const mode = els.selectScanMode.value;
  if (mode === 'serper' || mode === 'serpapi') {
    const estSec = Math.max(2, Math.ceil((activeCount / 5) * 1.1));
    els.gridEstimate.innerHTML = `Active pins: <strong>${activeCount}</strong> • Est. ~${estSec} sec (Fast API)`;
  } else {
    const delaySec = (Number(els.selectDelay.value) || 2800) / 1000 + 2.2;
    const estMin = Math.max(0.5, (activeCount * delaySec) / 60);
    els.gridEstimate.innerHTML = `Active pins: <strong>${activeCount}</strong> • Est. ~${estMin.toFixed(1)} min`;
  }

  if (!currentScan || !isScanLive()) {
    // Only show preview pins if there's no completed scan displayed OR user edited setup
    map.setGridData(grid.pins, grid.meta, () => null);
    if (shouldFit) map.fitGrid();
  }
}

function resolvePinRankForPerspective(pin) {
  if (!perspectiveBusiness) return pin.rank;
  const results = Array.isArray(pin.results) ? pin.results.slice(0, 20) : [];
  for (let i = 0; i < results.length; i++) {
    const item = results[i];
    if (
      getCompetitorKey(item) === perspectiveBusiness.key ||
      isTargetBusinessMatch(perspectiveBusiness, item)
    ) {
      return item.rank ?? i + 1;
    }
  }
  return null;
}

function renderMetrics(metrics, totalEnabled) {
  els.metricSolv.textContent = `${metrics.solv.toFixed(1)}%`;
  els.metricSolvSub.textContent = `${metrics.top3Count} / ${metrics.scannedCount} pins in 3-pack`;
  els.metricArp.textContent =
    metrics.arp !== null ? metrics.arp.toFixed(2) : 'N/A';
  els.metricAtrp.textContent =
    metrics.scannedCount > 0 ? metrics.atrp.toFixed(2) : '—';
  els.metricFound.textContent = `${metrics.foundRate.toFixed(1)}%`;
  els.metricProgress.textContent = `${metrics.scannedCount} / ${totalEnabled} pins scanned`;

  const d = metrics.distribution;
  const denom = Math.max(1, metrics.scannedCount);
  const segs = els.distBar.querySelectorAll('.dist-seg');
  const vals = [d.rank1, d.rank2to3, d.rank4to10, d.rank11to20, d.notFound];
  segs.forEach((seg, i) => {
    seg.style.width = `${((vals[i] / denom) * 100).toFixed(1)}%`;
  });

  els.distLegend.innerHTML = `
    <span>#1: ${d.rank1}</span>
    <span>#2-3: ${d.rank2to3}</span>
    <span>#4-10: ${d.rank4to10}</span>
    <span>#11-20: ${d.rank11to20}</span>
    <span>20+: ${d.notFound}</span>
  `;
}

function renderCompetitors() {
  if (!currentScan) {
    els.competitorList.innerHTML =
      '<div class="empty-state">Run a scan to see competitor SoLV, ARP, and ATRP rankings.</div>';
    return;
  }

  const list = buildCompetitorLeaderboard(currentScan.pins, currentScan.target);
  if (list.length === 0) {
    els.competitorList.innerHTML =
      '<div class="empty-state">Waiting for scanned pin results...</div>';
    return;
  }

  els.competitorList.innerHTML = list
    .map((comp) => {
      const isSelected = perspectiveBusiness?.key === comp.key;
      const ratingStr =
        comp.rating != null
          ? `★ ${comp.rating}${comp.reviews != null ? ` (${comp.reviews.toLocaleString()})` : ''}`
          : '';
      return `
        <div class="comp-row ${comp.isTarget ? 'is-target' : ''} ${isSelected ? 'is-selected' : ''}" data-comp-key="${escapeHtml(comp.key)}">
          <div class="comp-top">
            <div class="comp-name">
              ${escapeHtml(comp.name)}
              ${comp.isTarget ? '<span class="target-badge">YOU</span>' : ''}
            </div>
            <div class="comp-solv">${comp.solv.toFixed(1)}% SoLV</div>
          </div>
          <div class="comp-meta">
            <span>ARP: <strong>${comp.arp !== null ? comp.arp.toFixed(2) : 'N/A'}</strong></span>
            <span>ATRP: <strong>${comp.atrp.toFixed(2)}</strong></span>
            <span>Found: ${comp.foundCount}/${comp.scannedCount}</span>
            ${ratingStr ? `<span>${escapeHtml(ratingStr)}</span>` : ''}
          </div>
        </div>
      `;
    })
    .join('');

  els.competitorList.querySelectorAll('.comp-row').forEach((row) => {
    row.addEventListener('click', () => {
      const key = row.dataset.compKey;
      const found = list.find((c) => c.key === key);
      if (!found) return;
      if (perspectiveBusiness?.key === found.key || found.isTarget) {
        perspectiveBusiness = null;
      } else {
        perspectiveBusiness = found;
      }
      renderActiveScan();
    });
  });
}

function renderPinSerp(pin) {
  if (!pin || pin.status !== 'done') {
    els.pinSerpTitle.textContent = 'Select a scanned pin on the map';
    els.pinOpenMapsLink.classList.add('hidden');
    els.pinSerpList.innerHTML =
      '<div class="empty-state">Click any ranked pin on the map to inspect the Top 20 organic Google Maps results at that coordinate.</div>';
    return;
  }

  const mapsUrl = `https://www.google.com/maps/search/${encodeURIComponent(currentScan.keyword)}/@${pin.lat},${pin.lng},${currentScan.meta.mapsZoom}z`;
  els.pinSerpTitle.textContent = `Pin (${pin.row + 1}, ${pin.col + 1}) • ${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}`;
  els.pinOpenMapsLink.href = mapsUrl;
  els.pinOpenMapsLink.classList.remove('hidden');

  if (!pin.results || pin.results.length === 0) {
    els.pinSerpList.innerHTML =
      '<div class="empty-state">No organic Google Maps listings found at this coordinate.</div>';
    return;
  }

  els.pinSerpList.innerHTML = pin.results
    .map((item, idx) => {
      const rank = item.rank ?? idx + 1;
      const style = getRankStyle(rank);
      const isTarget = isTargetBusinessMatch(currentScan.target, item);
      const ratingStr =
        item.rating != null
          ? `★ ${item.rating}${item.reviews != null ? ` (${item.reviews.toLocaleString()})` : ''}`
          : '';
      return `
        <div class="serp-row ${isTarget ? 'is-target' : ''}">
          <span class="rank-pill" style="background:${style.bg};color:${style.text};border:1px solid ${style.border}">
            ${rank}
          </span>
          <div class="serp-body">
            <div class="serp-name">
              ${escapeHtml(item.name)}
              ${isTarget ? '<span class="target-badge">TARGET</span>' : ''}
            </div>
            <div class="serp-meta">
              ${ratingStr ? `${escapeHtml(ratingStr)} · ` : ''}${escapeHtml(item.category || 'Local Business')}
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderHistory() {
  if (!scanHistory || scanHistory.length === 0) {
    els.historyList.innerHTML =
      '<div class="empty-state">Completed scans are saved automatically here.</div>';
    return;
  }

  els.historyList.innerHTML = scanHistory
    .map((item) => {
      const m = item.metrics || { solv: 0, arp: null, atrp: 21 };
      const dateStr = new Date(item.createdAt).toLocaleString();
      return `
        <div class="history-row" data-scan-id="${escapeHtml(item.id)}">
          <div class="comp-top">
            <div class="comp-name">${escapeHtml(item.target?.name || 'Scan')}</div>
            <div class="comp-solv">${Number(m.solv).toFixed(1)}% SoLV</div>
          </div>
          <div class="comp-meta">
            <span>"${escapeHtml(item.keyword)}"</span>
            <span>${item.meta?.gridSize}×${item.meta?.gridSize} (${item.meta?.radius} ${item.meta?.unit})</span>
            <span>ARP ${m.arp != null ? Number(m.arp).toFixed(2) : 'N/A'}</span>
            <span>ATRP ${Number(m.atrp).toFixed(2)}</span>
          </div>
          <div class="comp-meta">${escapeHtml(dateStr)}</div>
          <div class="history-actions">
            <button class="btn btn-secondary btn-xs btn-load-history" type="button">Load</button>
            <button class="btn btn-secondary btn-xs btn-compare-history" type="button">Compare</button>
            <button class="btn btn-secondary btn-xs btn-delete-history" type="button">Delete</button>
          </div>
        </div>
      `;
    })
    .join('');

  els.historyList.querySelectorAll('.history-row').forEach((row) => {
    const scanId = row.dataset.scanId;
    row.querySelector('.btn-load-history').addEventListener('click', async () => {
      try {
        const res = await sendBg({ type: 'LOAD_HISTORY_SCAN', scanId });
        perspectiveBusiness = null;
        currentScan = res.scan;
        syncFormFromScan(currentScan);
        renderActiveScan(true);
      } catch (err) {
        alert(err.message);
      }
    });

    row.querySelector('.btn-compare-history').addEventListener('click', () => {
      const other = scanHistory.find((s) => s.id === scanId);
      if (!other || !currentScan) return;
      renderComparison(currentScan, other);
    });

    row.querySelector('.btn-delete-history').addEventListener('click', async () => {
      try {
        const res = await sendBg({ type: 'DELETE_HISTORY_SCAN', scanId });
        scanHistory = res.history || [];
        renderHistory();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

function renderComparison(curr, prev) {
  const cm = curr.metrics || computeScanMetrics(curr.pins);
  const pm = prev.metrics || computeScanMetrics(prev.pins);

  const dSolv = Number((cm.solv - pm.solv).toFixed(1));
  const dAtrp = Number((cm.atrp - pm.atrp).toFixed(2));
  const solvClass = dSolv >= 0 ? 'delta-good' : 'delta-bad';
  const atrpClass = dAtrp <= 0 ? 'delta-good' : 'delta-bad';

  els.compareBox.classList.remove('hidden');
  els.compareBox.innerHTML = `
    <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
      <strong>Comparison vs. ${escapeHtml(new Date(prev.createdAt).toLocaleDateString())}</strong>
      <button id="btnCloseCompare" class="btn-link" type="button">Close</button>
    </div>
    <div>SoLV: <strong>${cm.solv.toFixed(1)}%</strong> vs ${pm.solv.toFixed(1)}% (<span class="${solvClass}">${dSolv >= 0 ? '+' : ''}${dSolv}%</span>)</div>
    <div>ATRP: <strong>${cm.atrp.toFixed(2)}</strong> vs ${pm.atrp.toFixed(2)} (<span class="${atrpClass}">${dAtrp > 0 ? '+' : ''}${dAtrp}</span>)</div>
  `;
  $('btnCloseCompare')?.addEventListener('click', () => {
    els.compareBox.classList.add('hidden');
  });
}

function syncFormFromScan(scan) {
  if (!scan) return;
  els.inputBusiness.value = scan.target?.name || '';
  els.inputFtid.value = scan.target?.ftid || '';
  els.inputKeyword.value = scan.keyword || '';
  els.inputLat.value = scan.meta.centerLat;
  els.inputLng.value = scan.meta.centerLng;
  els.selectGridSize.value = String(scan.meta.gridSize);
  els.selectShape.value = scan.meta.shape || 'square';
  els.inputRadius.value = String(scan.meta.radius);
  els.selectUnit.value = scan.meta.unit || 'mi';
}

function renderActiveScan(shouldFit = false) {
  if (!currentScan) {
    updatePreviewGrid(shouldFit);
    return;
  }

  const totalEnabled = currentScan.pins.filter((p) => p.enabled).length;
  const metrics = computeScanMetrics(currentScan.pins, perspectiveBusiness);
  renderMetrics(metrics, totalEnabled);

  // Perspective chip
  if (perspectiveBusiness) {
    els.perspectiveChip.classList.remove('hidden');
    els.perspectiveName.textContent = perspectiveBusiness.name;
  } else {
    els.perspectiveChip.classList.add('hidden');
  }

  // Status strip
  const status = currentScan.status || 'idle';
  els.statusDot.className = `status-dot dot-${status === 'stopped' ? 'paused' : status}`;
  els.statusMessage.textContent = currentScan.statusMessage || `Status: ${status}`;

  // Controls visibility
  const live = isScanLive();
  els.btnStartScan.disabled = live;
  els.activeControls.classList.toggle('hidden', !live);
  if (status === 'paused' || status === 'blocked') {
    els.btnPauseResume.textContent = 'Resume';
  } else {
    els.btnPauseResume.textContent = 'Pause';
  }

  // Blocked banner & View Maps Tab button
  const showMapsTabBtn =
    live && (!currentScan.scanMode || currentScan.scanMode === 'browser');
  els.btnViewMapsTab.classList.toggle('hidden', !showMapsTabBtn);

  if (status === 'blocked') {
    els.blockedBanner.classList.remove('hidden');
    els.blockedText.textContent = currentScan.statusMessage;
  } else {
    els.blockedBanner.classList.add('hidden');
  }

  // Export buttons
  const hasAnyResults = metrics.scannedCount > 0;
  els.btnExportPng.disabled = !hasAnyResults;
  els.btnExportCsv.disabled = !hasAnyResults;
  els.btnExportJson.disabled = !hasAnyResults;

  // Map
  map.setGridData(currentScan.pins, currentScan.meta, resolvePinRankForPerspective);
  if (shouldFit) map.fitGrid();

  // Right inspector panels
  renderCompetitors();
  if (selectedPinId) {
    const pin = currentScan.pins.find((p) => p.id === selectedPinId);
    renderPinSerp(pin);
  }
}

function handlePinClick(pin) {
  // If no live/completed scan is shown, clicking toggles pin enabled/disabled
  if (!currentScan || pin.status === 'pending' || pin.status === 'disabled') {
    if (!isScanLive() && (!currentScan || currentScan.metrics?.scannedCount === 0)) {
      if (previewDisabledPinIds.has(pin.id)) {
        previewDisabledPinIds.delete(pin.id);
      } else {
        previewDisabledPinIds.add(pin.id);
      }
      currentScan = null;
      updatePreviewGrid(false);
      return;
    }
  }

  selectedPinId = pin.id;
  map.setSelectedPin(pin.id);
  renderPinSerp(pin);
  switchTab('pin');
}

function handleMapClickForCenter(lat, lng) {
  els.inputLat.value = lat.toFixed(6);
  els.inputLng.value = lng.toFixed(6);
  togglePickCenter(false);
  previewDisabledPinIds.clear();
  if (!isScanLive()) currentScan = null;
  updatePreviewGrid(false);
}

function togglePickCenter(forceState = null) {
  isPickCenterMode = forceState !== null ? forceState : !isPickCenterMode;
  map.setPickCenterMode(isPickCenterMode);
  els.btnPickCenter.classList.toggle('active', isPickCenterMode);
  els.btnPickCenter.textContent = isPickCenterMode
    ? 'Click anywhere on map... (Cancel)'
    : 'Click Map to Set Center Pin';
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-pane').forEach((pane) => {
    pane.classList.toggle('active', pane.id === `tab-${tabName}`);
  });
}

async function detectFromMapsTab() {
  els.detectStatus.textContent = 'Checking open Google Maps tabs...';
  try {
    const res = await sendBg({ type: 'DETECT_MAPS_PLACE' });
    const d = res.detected;
    if (!d?.found) {
      els.detectStatus.textContent = d?.message || 'No Google Maps tab found.';
      return;
    }
    if (d.name) els.inputBusiness.value = d.name;
    els.inputFtid.value = d.ftid || '';
    if (d.lat != null && d.lng != null) {
      els.inputLat.value = d.lat;
      els.inputLng.value = d.lng;
    }
    els.detectStatus.textContent = d.name
      ? `Detected: ${d.name} (${d.lat}, ${d.lng})`
      : `Detected map coordinates (${d.lat}, ${d.lng}). Enter business name manually.`;

    if (!isScanLive()) {
      currentScan = null;
      previewDisabledPinIds.clear();
      updatePreviewGrid(true);
    }
  } catch (err) {
    els.detectStatus.textContent = `Error: ${err.message}`;
  }
}

async function geocodeAddress() {
  const query = els.inputAddress.value.trim();
  if (!query) return;
  els.btnGeocode.disabled = true;
  els.btnGeocode.textContent = '...';
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const resp = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    const data = await resp.json();
    if (!Array.isArray(data) || data.length === 0) {
      els.detectStatus.textContent = `Location not found for "${query}".`;
      return;
    }
    const lat = Number(Number(data[0].lat).toFixed(6));
    const lng = Number(Number(data[0].lon).toFixed(6));
    els.inputLat.value = lat;
    els.inputLng.value = lng;
    els.detectStatus.textContent = `Centered on: ${data[0].display_name.slice(0, 70)}`;
    if (!isScanLive()) {
      currentScan = null;
      previewDisabledPinIds.clear();
      updatePreviewGrid(true);
    }
  } catch (err) {
    els.detectStatus.textContent = `Geocoding failed: ${err.message}`;
  } finally {
    els.btnGeocode.disabled = false;
    els.btnGeocode.textContent = 'Find';
  }
}

// Event Listeners
els.btnDetectMaps.addEventListener('click', detectFromMapsTab);
els.btnGeocode.addEventListener('click', geocodeAddress);
els.inputAddress.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') geocodeAddress();
});
els.btnPickCenter.addEventListener('click', () => togglePickCenter());

[
  els.inputLat,
  els.inputLng,
  els.selectGridSize,
  els.selectShape,
  els.inputRadius,
  els.selectUnit,
  els.selectDelay,
].forEach((input) => {
  input.addEventListener('change', () => {
    if (!isScanLive()) {
      currentScan = null;
      previewDisabledPinIds.clear();
      updatePreviewGrid(true);
    }
  });
});

els.selectScanMode.addEventListener('change', () => {
  apiSettings.scanMode = els.selectScanMode.value;
  updateScanModeUI();
  updatePreviewGrid(false);
  sendBg({ type: 'SAVE_API_SETTINGS', settings: apiSettings }).catch(() => {});
});

els.inputApiKey.addEventListener('input', () => {
  const mode = els.selectScanMode.value;
  if (mode === 'serper') apiSettings.serperApiKey = els.inputApiKey.value.trim();
  if (mode === 'serpapi') apiSettings.serpApiKey = els.inputApiKey.value.trim();
  sendBg({ type: 'SAVE_API_SETTINGS', settings: apiSettings }).catch(() => {});
});

els.btnStartScan.addEventListener('click', async () => {
  try {
    perspectiveBusiness = null;
    selectedPinId = null;
    const mode = els.selectScanMode.value;
    const res = await sendBg({
      type: 'START_SCAN',
      payload: {
        businessName: els.inputBusiness.value.trim(),
        ftid: els.inputFtid.value.trim() || null,
        keyword: els.inputKeyword.value.trim(),
        centerLat: Number(els.inputLat.value),
        centerLng: Number(els.inputLng.value),
        gridSize: Number(els.selectGridSize.value),
        radius: Number(els.inputRadius.value),
        unit: els.selectUnit.value,
        shape: els.selectShape.value,
        delayMs: Number(els.selectDelay.value),
        disabledPinIds: [...previewDisabledPinIds],
        scanMode: mode,
        apiKey: mode === 'browser' ? '' : els.inputApiKey.value.trim(),
      },
    });
    currentScan = res.scan;
    renderActiveScan(true);
  } catch (err) {
    alert(err.message);
  }
});

els.btnPauseResume.addEventListener('click', async () => {
  if (!currentScan) return;
  try {
    if (currentScan.status === 'running') {
      await sendBg({ type: 'PAUSE_SCAN' });
    } else {
      await sendBg({ type: 'RESUME_SCAN' });
    }
  } catch (err) {
    alert(err.message);
  }
});

els.btnStopScan.addEventListener('click', async () => {
  try {
    await sendBg({ type: 'STOP_SCAN' });
  } catch (err) {
    alert(err.message);
  }
});

els.btnFocusScannerTab.addEventListener('click', () => {
  sendBg({ type: 'FOCUS_SCANNER_TAB' }).catch((e) => alert(e.message));
});

els.btnViewMapsTab.addEventListener('click', () => {
  sendBg({ type: 'FOCUS_SCANNER_TAB' }).catch((e) => alert(e.message));
});

document.querySelectorAll('.layer-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document
      .querySelectorAll('.layer-btn')
      .forEach((b) => b.classList.toggle('active', b === btn));
    map.setLayer(btn.dataset.layer);
  });
});

els.btnResumeAfterBlock.addEventListener('click', () => {
  sendBg({ type: 'RESUME_SCAN' }).catch((e) => alert(e.message));
});

els.btnResetPerspective.addEventListener('click', () => {
  perspectiveBusiness = null;
  renderActiveScan(false);
});

els.btnZoomIn.addEventListener('click', () => map.setZoom(map.zoom + 1));
els.btnZoomOut.addEventListener('click', () => map.setZoom(map.zoom - 1));
els.btnFitGrid.addEventListener('click', () => map.fitGrid());

els.btnExportCsv.addEventListener('click', () => exportScanCsv(currentScan));
els.btnExportJson.addEventListener('click', () => exportScanJson(currentScan));
els.btnExportPng.addEventListener('click', () => {
  if (!currentScan) return;
  const metrics = computeScanMetrics(currentScan.pins, perspectiveBusiness);
  exportMapPng(map, currentScan, metrics, perspectiveBusiness?.name || null);
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// Listen for real-time updates from background service worker
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'SCAN_STATE_UPDATE') {
    currentScan = message.scan;
    renderActiveScan(false);
    if (
      currentScan &&
      (currentScan.status === 'completed' || currentScan.status === 'stopped')
    ) {
      sendBg({ type: 'GET_STATE' })
        .then((s) => {
          scanHistory = s.history || [];
          renderHistory();
        })
        .catch(() => {});
    }
  }
});

// Initial bootstrap
async function init() {
  try {
    const state = await sendBg({ type: 'GET_STATE' });
    scanHistory = state.history || [];
    if (state.apiSettings) {
      apiSettings = { ...apiSettings, ...state.apiSettings };
      els.selectScanMode.value = apiSettings.scanMode || 'browser';
    }
    updateScanModeUI();
    renderHistory();

    if (state.activeScan) {
      currentScan = state.activeScan;
      syncFormFromScan(currentScan);
      renderActiveScan(true);
    } else {
      updatePreviewGrid(true);
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('autodetect') === '1' && !isScanLive()) {
      await detectFromMapsTab();
    }
  } catch (err) {
    console.error('Failed to initialize dashboard:', err);
    updatePreviewGrid(true);
  }
}

init();
