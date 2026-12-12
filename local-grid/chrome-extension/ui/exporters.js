/**
 * Export Helpers — CSV, JSON, and PNG Report Downloads
 */

function triggerDownload(blobOrDataUrl, filename) {
  const a = document.createElement('a');
  if (typeof blobOrDataUrl === 'string') {
    a.href = blobOrDataUrl;
  } else {
    a.href = URL.createObjectURL(blobOrDataUrl);
  }
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (typeof blobOrDataUrl !== 'string') {
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
}

function slugify(str) {
  return (str || 'scan')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

function csvEscape(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportScanCsv(scan) {
  if (!scan) return;
  const headers = [
    'pin_id',
    'row',
    'col',
    'lat',
    'lng',
    'distance_km',
    'status',
    'target_rank',
    'rank_1_business',
    'rank_2_business',
    'rank_3_business',
  ];

  const rows = [headers.join(',')];
  for (const pin of scan.pins) {
    const r1 = pin.results?.[0]?.name || '';
    const r2 = pin.results?.[1]?.name || '';
    const r3 = pin.results?.[2]?.name || '';
    const rankDisplay =
      pin.status === 'done' ? (pin.rank ?? '20+') : pin.status;

    rows.push(
      [
        pin.id,
        pin.row + 1,
        pin.col + 1,
        pin.lat,
        pin.lng,
        pin.distanceKm,
        pin.status,
        rankDisplay,
        r1,
        r2,
        r3,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
  const name = `localgrid-${slugify(scan.target?.name)}-${slugify(scan.keyword)}.csv`;
  triggerDownload(blob, name);
}

export function exportScanJson(scan) {
  if (!scan) return;
  const blob = new Blob([JSON.stringify(scan, null, 2)], {
    type: 'application/json',
  });
  const name = `localgrid-${slugify(scan.target?.name)}-${slugify(scan.keyword)}.json`;
  triggerDownload(blob, name);
}

export function exportMapPng(mapInstance, scan, activeMetrics, perspectiveName) {
  if (!mapInstance || !scan) return;
  const dataUrl = mapInstance.exportReportPng({
    businessName: perspectiveName || scan.target?.name || 'LocalGrid Scan',
    keyword: scan.keyword,
    gridLabel: `${scan.meta.gridSize}×${scan.meta.gridSize} • ${scan.meta.radius} ${scan.meta.unit} (${scan.meta.shape})`,
    solv: activeMetrics.solv,
    arp: activeMetrics.arp !== null ? activeMetrics.arp.toFixed(2) : 'N/A',
    atrp: activeMetrics.atrp.toFixed(2),
  });
  const name = `localgrid-${slugify(perspectiveName || scan.target?.name)}-${slugify(scan.keyword)}.png`;
  triggerDownload(dataUrl, name);
}
