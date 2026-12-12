const $ = (id) => document.getElementById(id);

function renderState(scan) {
  if (!scan) {
    $('activeCard').classList.add('hidden');
    return;
  }
  $('activeCard').classList.remove('hidden');
  const m = scan.metrics || { solv: 0, arp: null, atrp: 21, scannedCount: 0 };
  const total = scan.pins ? scan.pins.filter((p) => p.enabled).length : 0;

  $('scanStatusLabel').textContent = `${(scan.status || 'idle').toUpperCase()} • ${m.scannedCount}/${total} pins`;
  $('scanBiz').textContent = scan.target?.name || 'Business Scan';
  $('scanKw').textContent = `Keyword: "${scan.keyword}" (${scan.meta?.gridSize}×${scan.meta?.gridSize})`;
  $('pSolv').textContent = `${Number(m.solv).toFixed(1)}%`;
  $('pArp').textContent = m.arp != null ? Number(m.arp).toFixed(2) : 'N/A';
  $('pAtrp').textContent = m.scannedCount > 0 ? Number(m.atrp).toFixed(2) : '—';
}

chrome.runtime.sendMessage({ type: 'GET_STATE' }, (res) => {
  if (res?.ok && res.activeScan) {
    renderState(res.activeScan);
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'SCAN_STATE_UPDATE') {
    renderState(msg.scan);
  }
});

$('btnOpenDashboard').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD' }, () => window.close());
});

$('btnDetectAndOpen').addEventListener('click', () => {
  const url = chrome.runtime.getURL('dashboard.html?autodetect=1');
  chrome.tabs.create({ url }, () => window.close());
});
