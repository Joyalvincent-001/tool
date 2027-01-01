import { generateGeoGrid } from './chrome-extension/core/geoGrid.js';
import { getCompetitorKey, isTargetBusinessMatch } from './chrome-extension/core/matcher.js';
import {
  buildCompetitorLeaderboard,
  computeScanMetrics,
  getRankStyle,
} from './chrome-extension/core/metrics.js';
import { GeoGridMap } from './chrome-extension/ui/mapCanvas.js';
import { exportMapPng, exportScanCsv } from './chrome-extension/ui/exporters.js';

const $ = (id) => document.getElementById(id);

let currentScan = null;
let perspectiveBusiness = null;
let selectedPinId = null;

const map = new GeoGridMap($('webMapCanvas'), {
  onPinClick: (pin) => {
    selectedPinId = pin.id;
    map.setSelectedPin(pin.id);
    renderPinSerp(pin);
    switchTab('serp');
  },
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSampleScan() {
  const grid = generateGeoGrid({
    centerLat: 10.015861,
    centerLng: 76.341867,
    gridSize: 5,
    radius: 3,
    unit: 'km',
    shape: 'square',
  });

  const target = { name: 'Kochi Artisan Coffee Co.', ftid: '0xsample:0x1' };
  const competitors = [
    { name: 'Kochi Artisan Coffee Co.', ftid: '0xsample:0x1', rating: 4.8, reviews: 412, category: 'Coffee shop' },
    { name: 'Malabar Roast House', ftid: '0xsample:0x2', rating: 4.6, reviews: 620, category: 'Cafe' },
    { name: 'Brew & Bean Bistro', ftid: '0xsample:0x3', rating: 4.5, reviews: 289, category: 'Coffee shop' },
    { name: 'Fort Espresso Bar', ftid: '0xsample:0x4', rating: 4.7, reviews: 198, category: 'Espresso bar' },
    { name: 'Backwater Bakehouse', ftid: '0xsample:0x5', rating: 4.4, reviews: 510, category: 'Bakery' },
    { name: 'Spice Coast Roasters', ftid: '0xsample:0x6', rating: 4.3, reviews: 145, category: 'Cafe' },
  ];

  grid.pins.forEach((pin) => {
    const distScore = pin.distanceKm;
    // Realistic proximity decay from center storefront
    let targetRank = null;
    if (distScore < 1.1) targetRank = 1;
    else if (distScore < 1.8) targetRank = pin.col >= 2 ? 2 : 3;
    else if (distScore < 2.6) targetRank = pin.row <= 2 ? 4 : 6;
    else if (distScore < 3.4) targetRank = pin.col <= 2 ? 9 : 13;
    else targetRank = null; // 20+ on outer corners

    const others = competitors.slice(1);
    // Rotate competitor order deterministically by row/col
    const shift = (pin.row * 2 + pin.col) % others.length;
    const rotated = [...others.slice(shift), ...others.slice(0, shift)];

    const results = [];
    if (targetRank !== null) {
      let inserted = false;
      for (let i = 0; i < rotated.length; i++) {
        if (!inserted && results.length + 1 === targetRank) {
          results.push({ rank: results.length + 1, ...competitors[0] });
          inserted = true;
        }
        results.push({ rank: results.length + 1, ...rotated[i] });
      }
      if (!inserted) {
        results.push({ rank: targetRank, ...competitors[0] });
      }
    } else {
      rotated.forEach((c, idx) => results.push({ rank: idx + 1, ...c }));
    }

    pin.status = 'done';
    pin.rank = targetRank;
    pin.results = results;
  });

  return {
    id: 'sample_scan',
    createdAt: new Date().toISOString(),
    status: 'completed',
    target,
    keyword: 'best coffee shop near me',
    meta: grid.meta,
    pins: grid.pins,
    metrics: computeScanMetrics(grid.pins),
  };
}

function resolveRank(pin) {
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

function renderScan(shouldFit = true) {
  if (!currentScan) return;
  const metrics = computeScanMetrics(currentScan.pins, perspectiveBusiness);

  $('reportTitle').textContent = `${currentScan.target?.name || 'Geo-Grid Report'} — "${currentScan.keyword}"`;
  $('reportSubtitle').textContent = `${currentScan.meta.gridSize}×${currentScan.meta.gridSize} ${currentScan.meta.shape} grid • ${currentScan.meta.radius} ${currentScan.meta.unit} radius`;

  $('kpiSolv').textContent = `${metrics.solv.toFixed(1)}%`;
  $('kpiSolvSub').textContent = `${metrics.top3Count} / ${metrics.scannedCount} pins in Top 3`;
  $('kpiArp').textContent = metrics.arp !== null ? metrics.arp.toFixed(2) : 'N/A';
  $('kpiAtrp').textContent = metrics.atrp.toFixed(2);
  $('kpiFound').textContent = `${metrics.foundRate.toFixed(1)}%`;
  $('kpiPins').textContent = `${metrics.scannedCount} scanned pins`;

  if (perspectiveBusiness) {
    $('perspectiveChip').classList.remove('hidden');
    $('perspectiveName').textContent = perspectiveBusiness.name;
  } else {
    $('perspectiveChip').classList.add('hidden');
  }

  map.setGridData(currentScan.pins, currentScan.meta, resolveRank);
  if (shouldFit) map.fitGrid();

  renderCompetitors();
  if (selectedPinId) {
    const pin = currentScan.pins.find((p) => p.id === selectedPinId);
    if (pin) renderPinSerp(pin);
  } else {
    const centerPin = currentScan.pins[Math.floor(currentScan.pins.length / 2)];
    if (centerPin) renderPinSerp(centerPin);
  }
}

function renderCompetitors() {
  const board = buildCompetitorLeaderboard(currentScan.pins, currentScan.target);
  $('competitorList').innerHTML = board
    .map((c) => {
      const selected = perspectiveBusiness?.key === c.key;
      return `
        <div class="comp-item ${c.isTarget ? 'is-target' : ''} ${selected ? 'is-selected' : ''}" data-key="${escapeHtml(c.key)}">
          <div class="comp-top">
            <span>${escapeHtml(c.name)}${c.isTarget ? '<span class="badge-you">TARGET</span>' : ''}</span>
            <span class="comp-solv">${c.solv.toFixed(1)}%</span>
          </div>
          <div class="comp-meta">
            <span>ARP: <strong>${c.arp !== null ? c.arp.toFixed(2) : 'N/A'}</strong></span>
            <span>ATRP: <strong>${c.atrp.toFixed(2)}</strong></span>
            ${c.rating != null ? `<span>★ ${Number(c.rating) || 0} (${Number(c.reviews) || 0})</span>` : ''}
          </div>
        </div>
      `;
    })
    .join('');

  $('competitorList').querySelectorAll('.comp-item').forEach((el) => {
    el.addEventListener('click', () => {
      const found = board.find((b) => b.key === el.dataset.key);
      if (!found) return;
      perspectiveBusiness =
        perspectiveBusiness?.key === found.key || found.isTarget ? null : found;
      renderScan(false);
    });
  });
}

function renderPinSerp(pin) {
  $('pinSerpHeader').textContent = `Pin (${pin.row + 1}, ${pin.col + 1}) • ${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}`;
  const results = pin.results || [];
  if (results.length === 0) {
    $('pinSerpList').innerHTML = '<div class="muted" style="padding:12px;">No organic listings at this pin.</div>';
    return;
  }
  $('pinSerpList').innerHTML = results
    .map((item, idx) => {
      const rank = item.rank ?? idx + 1;
      const st = getRankStyle(rank);
      const isTarget = isTargetBusinessMatch(currentScan.target, item);
      return `
        <div class="serp-item ${isTarget ? 'is-target' : ''}">
          <span class="rank-dot" style="background:${st.bg};color:${st.text};border:1px solid ${st.border}">${Number(rank) || ''}</span>
          <div>
            <div style="font-weight:700;font-size:0.83rem;">
              ${escapeHtml(item.name)}${isTarget ? '<span class="badge-you">TARGET</span>' : ''}
            </div>
            <div class="muted" style="font-size:0.74rem;">
              ${item.rating != null ? `★ ${Number(item.rating) || 0} (${Number(item.reviews) || 0}) · ` : ''}${escapeHtml(item.category || 'Local Business')}
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

$('btnZoomIn').addEventListener('click', () => map.setZoom(map.zoom + 1));
$('btnZoomOut').addEventListener('click', () => map.setZoom(map.zoom - 1));
$('btnFitGrid').addEventListener('click', () => map.fitGrid());
document.querySelectorAll('.layer-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document
      .querySelectorAll('.layer-btn')
      .forEach((b) => b.classList.toggle('active', b === btn));
    map.setLayer(btn.dataset.layer);
  });
});
$('btnResetPerspective').addEventListener('click', () => {
  perspectiveBusiness = null;
  renderScan(false);
});
$('btnLoadDemo').addEventListener('click', () => {
  perspectiveBusiness = null;
  selectedPinId = null;
  currentScan = buildSampleScan();
  renderScan(true);
});

$('jsonFileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed?.pins || !parsed?.meta) {
      throw new Error('Invalid LocalGrid JSON report file.');
    }
    perspectiveBusiness = null;
    selectedPinId = null;
    currentScan = parsed;
    renderScan(true);
  } catch (err) {
    alert(err.message);
  } finally {
    e.target.value = '';
  }
});

$('btnExportCsv').addEventListener('click', () => exportScanCsv(currentScan));
$('btnExportPng').addEventListener('click', () => {
  if (!currentScan) return;
  const metrics = computeScanMetrics(currentScan.pins, perspectiveBusiness);
  exportMapPng(map, currentScan, metrics, perspectiveBusiness?.name || null);
});

// Load sample scan immediately so visitors see the geo-grid live
currentScan = buildSampleScan();
renderScan(true);
