/**
 * Zero-Dependency Interactive Slippy Geo-Grid Map Canvas
 *
 * Renders OpenStreetMap raster tiles with pan, zoom, radius circle overlay,
 * interactive Local Falcon color-coded rank badges, and PNG report export.
 * 100% Chrome Manifest V3 CSP compliant (no external scripts).
 */

import { getRankStyle } from '../core/metrics.js';

const TILE_SIZE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 18;

function clampLat(lat) {
  return Math.max(-85.05112878, Math.min(85.05112878, lat));
}

function latLngToWorld(lat, lng, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clamped = clampLat(lat);
  const sinLat = Math.sin((clamped * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldToLatLng(x, y, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

export class GeoGridMap {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} callbacks
   * @param {(pin: object) => void} [callbacks.onPinClick]
   * @param {(lat: number, lng: number) => void} [callbacks.onMapClick]
   */
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;

    this.centerLat = 40.7484;
    this.centerLng = -73.9857;
    this.zoom = 13;

    this.pins = [];
    this.meta = null;
    this.selectedPinId = null;
    this.pinRankResolver = (pin) => pin.rank;
    this.isPickCenterMode = false;
    this.layer = 'google'; // 'google' | 'satellite' | 'carto'

    this.tileCache = new Map();
    this.isDragging = false;
    this.didDrag = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragStartCenterWorld = null;
    this.hoveredPinId = null;
    this.pulsePhase = 0;
    this._rafId = null;

    this._bindEvents();
    this._resize();
    this._startAnimationLoop();
  }

  _bindEvents() {
    this._resizeObserver = new ResizeObserver(() => this._resize());
    if (this.canvas.parentElement) {
      this._resizeObserver.observe(this.canvas.parentElement);
    }

    this.canvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.didDrag = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragStartCenterWorld = latLngToWorld(
        this.centerLat,
        this.centerLng,
        this.zoom
      );
      this.canvas.style.cursor = 'grabbing';
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isDragging && this.dragStartCenterWorld) {
        const dx = e.clientX - this.dragStartX;
        const dy = e.clientY - this.dragStartY;
        if (Math.hypot(dx, dy) > 4) this.didDrag = true;

        const newWorldX = this.dragStartCenterWorld.x - dx;
        const newWorldY = this.dragStartCenterWorld.y - dy;
        const ll = worldToLatLng(newWorldX, newWorldY, this.zoom);
        this.centerLat = clampLat(ll.lat);
        this.centerLng = ((ll.lng + 540) % 360) - 180;
        this.render();
      } else {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        if (x >= 0 && y >= 0 && x <= rect.width && y <= rect.height) {
          const hit = this._hitTestPin(x, y);
          const nextHover = hit ? hit.id : null;
          if (nextHover !== this.hoveredPinId) {
            this.hoveredPinId = nextHover;
            this.render();
          }
          this.canvas.style.cursor = this.isPickCenterMode
            ? 'crosshair'
            : hit
              ? 'pointer'
              : 'grab';
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.canvas.style.cursor = this.isPickCenterMode ? 'crosshair' : 'grab';

      if (!this.didDrag) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        if (x >= 0 && y >= 0 && x <= rect.width && y <= rect.height) {
          if (this.isPickCenterMode) {
            const ll = this.screenToLatLng(x, y);
            this.callbacks.onMapClick?.(ll.lat, ll.lng);
            return;
          }
          const hit = this._hitTestPin(x, y);
          if (hit) {
            this.selectedPinId = hit.id;
            this.render();
            this.callbacks.onPinClick?.(hit);
          }
        }
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 1 : -1;
        this.setZoom(this.zoom + delta);
      },
      { passive: false }
    );
  }

  _resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(300, parent.clientWidth);
    const height = Math.max(300, parent.clientHeight);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  }

  _startAnimationLoop() {
    const tick = () => {
      const hasScanning = this.pins.some((p) => p.status === 'scanning');
      if (hasScanning) {
        this.pulsePhase = (this.pulsePhase + 0.08) % (Math.PI * 2);
        this.render();
      }
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  setLayer(layerName) {
    if (!['google', 'satellite', 'carto'].includes(layerName)) return;
    if (this.layer === layerName) return;
    this.layer = layerName;
    this.tileCache.clear();
    this.render();
  }

  setPickCenterMode(enabled) {
    this.isPickCenterMode = Boolean(enabled);
    this.canvas.style.cursor = this.isPickCenterMode ? 'crosshair' : 'grab';
  }

  setZoom(nextZoom) {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom)));
    if (clamped !== this.zoom) {
      this.zoom = clamped;
      this.render();
    }
  }

  setView(lat, lng, zoom) {
    this.centerLat = clampLat(Number(lat));
    this.centerLng = Number(lng);
    if (typeof zoom === 'number') {
      this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(zoom)));
    }
    this.render();
  }

  setGridData(pins, meta, pinRankResolver = null) {
    this.pins = Array.isArray(pins) ? pins : [];
    this.meta = meta || null;
    if (pinRankResolver) {
      this.pinRankResolver = pinRankResolver;
    }
    this.render();
  }

  setSelectedPin(pinId) {
    this.selectedPinId = pinId;
    this.render();
  }

  fitGrid() {
    if (!this.meta?.bounds) return;
    const { north, south, east, west } = this.meta.bounds;
    this.centerLat = this.meta.centerLat;
    this.centerLng = this.meta.centerLng;

    const padW = Math.max(120, this.width - 130);
    const padH = Math.max(120, this.height - 130);

    for (let z = 16; z >= MIN_ZOOM; z--) {
      const nw = latLngToWorld(north, west, z);
      const se = latLngToWorld(south, east, z);
      const spanX = Math.abs(se.x - nw.x);
      const spanY = Math.abs(se.y - nw.y);
      if (spanX <= padW && spanY <= padH) {
        this.zoom = z;
        break;
      }
    }
    this.render();
  }

  latLngToScreen(lat, lng) {
    const centerWorld = latLngToWorld(this.centerLat, this.centerLng, this.zoom);
    const ptWorld = latLngToWorld(lat, lng, this.zoom);
    return {
      x: this.width / 2 + (ptWorld.x - centerWorld.x),
      y: this.height / 2 + (ptWorld.y - centerWorld.y),
    };
  }

  screenToLatLng(screenX, screenY) {
    const centerWorld = latLngToWorld(this.centerLat, this.centerLng, this.zoom);
    const worldX = centerWorld.x + (screenX - this.width / 2);
    const worldY = centerWorld.y + (screenY - this.height / 2);
    return worldToLatLng(worldX, worldY, this.zoom);
  }

  _getPinRadius() {
    const n = this.meta?.gridSize || 5;
    if (n >= 11) return 13;
    if (n >= 9) return 15;
    if (n >= 7) return 17;
    return 19;
  }

  _hitTestPin(x, y) {
    const r = this._getPinRadius() + 4;
    for (let i = this.pins.length - 1; i >= 0; i--) {
      const pin = this.pins[i];
      const pt = this.latLngToScreen(pin.lat, pin.lng);
      if (Math.hypot(x - pt.x, y - pt.y) <= r) {
        return pin;
      }
    }
    return null;
  }

  _getTile(z, x, y) {
    const maxTile = Math.pow(2, z);
    const wrappedX = ((x % maxTile) + maxTile) % maxTile;
    if (y < 0 || y >= maxTile) return null;

    const key = `${this.layer}/${z}/${wrappedX}/${y}`;
    const cached = this.tileCache.get(key);
    if (cached) return cached;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    const entry = { img, loaded: false, failed: false };
    this.tileCache.set(key, entry);

    // Prevent unbounded cache growth
    if (this.tileCache.size > 260) {
      const firstKey = this.tileCache.keys().next().value;
      this.tileCache.delete(firstKey);
    }

    const mt = (wrappedX + y) % 4;
    const subs = ['a', 'b', 'c', 'd'];
    const sub = subs[(wrappedX + y) % subs.length];

    let primaryUrl;
    if (this.layer === 'satellite') {
      primaryUrl = `https://mt${mt}.google.com/vt/lyrs=y&x=${wrappedX}&y=${y}&z=${z}&hl=en`;
    } else if (this.layer === 'carto') {
      primaryUrl = `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${z}/${wrappedX}/${y}@2x.png`;
    } else {
      primaryUrl = `https://mt${mt}.google.com/vt/lyrs=m&x=${wrappedX}&y=${y}&z=${z}&hl=en`;
    }
    const fallbackUrl = `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${z}/${wrappedX}/${y}@2x.png`;

    img.onload = () => {
      entry.loaded = true;
      this.render();
    };
    img.onerror = () => {
      if (!entry.triedFallback && primaryUrl !== fallbackUrl) {
        entry.triedFallback = true;
        img.src = fallbackUrl;
      } else {
        entry.failed = true;
      }
    };
    img.src = primaryUrl;
    return entry;
  }

  render() {
    const ctx = this.ctx;
    if (!ctx || !this.width || !this.height) return;

    // Background
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, this.width, this.height);

    // 1. Draw OSM tiles
    const centerWorld = latLngToWorld(this.centerLat, this.centerLng, this.zoom);
    const topLeftWorldX = centerWorld.x - this.width / 2;
    const topLeftWorldY = centerWorld.y - this.height / 2;

    const startTileX = Math.floor(topLeftWorldX / TILE_SIZE);
    const startTileY = Math.floor(topLeftWorldY / TILE_SIZE);
    const endTileX = Math.floor((topLeftWorldX + this.width) / TILE_SIZE);
    const endTileY = Math.floor((topLeftWorldY + this.height) / TILE_SIZE);

    for (let ty = startTileY; ty <= endTileY; ty++) {
      for (let tx = startTileX; tx <= endTileX; tx++) {
        const screenX = Math.floor(tx * TILE_SIZE - topLeftWorldX);
        const screenY = Math.floor(ty * TILE_SIZE - topLeftWorldY);
        const tile = this._getTile(this.zoom, tx, ty);
        if (tile && tile.loaded) {
          ctx.drawImage(tile.img, screenX, screenY, TILE_SIZE, TILE_SIZE);
        } else {
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1;
          ctx.strokeRect(screenX, screenY, TILE_SIZE, TILE_SIZE);
        }
      }
    }

    // 2. Draw grid boundary / radius outline
    if (this.meta) {
      const centerPt = this.latLngToScreen(
        this.meta.centerLat,
        this.meta.centerLng
      );
      const northPt = this.latLngToScreen(
        this.meta.bounds.north,
        this.meta.centerLng
      );
      const radiusPx = Math.abs(centerPt.y - northPt.y);

      ctx.save();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);
      if (this.meta.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(centerPt.x, centerPt.y, radiusPx, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const nw = this.latLngToScreen(
          this.meta.bounds.north,
          this.meta.bounds.west
        );
        const se = this.latLngToScreen(
          this.meta.bounds.south,
          this.meta.bounds.east
        );
        ctx.strokeRect(nw.x, nw.y, se.x - nw.x, se.y - nw.y);
      }
      ctx.restore();
    }

    // 3. Draw geo-grid pins
    const pinR = this._getPinRadius();
    const centerIdx = this.meta
      ? Math.floor((this.meta.gridSize * this.meta.gridSize) / 2)
      : -1;

    for (const pin of this.pins) {
      const pt = this.latLngToScreen(pin.lat, pin.lng);
      if (
        pt.x < -pinR * 2 ||
        pt.x > this.width + pinR * 2 ||
        pt.y < -pinR * 2 ||
        pt.y > this.height + pinR * 2
      ) {
        continue;
      }

      const isSelected = pin.id === this.selectedPinId;
      const isHovered = pin.id === this.hoveredPinId;
      const isCenter = pin.index === centerIdx;

      ctx.save();

      // Pulsing halo for currently scanning pin
      if (pin.status === 'scanning') {
        const pulseR = pinR + 4 + Math.sin(this.pulsePhase) * 5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pulseR, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(37, 99, 235, 0.28)';
        ctx.fill();
      }

      // Selection ring
      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pinR + 4, 0, Math.PI * 2);
        ctx.strokeStyle = isSelected ? '#0f172a' : 'rgba(15, 23, 42, 0.45)';
        ctx.lineWidth = isSelected ? 3 : 2;
        ctx.stroke();
      }

      // Pin fill & label based on status
      let bg = '#ffffff';
      let border = '#475569';
      let textColor = '#334155';
      let label = '•';

      if (!pin.enabled || pin.status === 'disabled') {
        bg = 'rgba(148, 163, 184, 0.45)';
        border = '#94a3b8';
        textColor = '#64748b';
        label = '×';
      } else if (pin.status === 'done') {
        const resolvedRank = this.pinRankResolver(pin);
        const style = getRankStyle(resolvedRank);
        bg = style.bg;
        border = style.border;
        textColor = style.text;
        label = style.label;
      } else if (pin.status === 'scanning') {
        bg = '#2563eb';
        border = '#1d4ed8';
        textColor = '#ffffff';
        label = '…';
      } else if (pin.status === 'error') {
        bg = '#475569';
        border = '#0f172a';
        textColor = '#ffffff';
        label = '!';
      } else {
        // Pending preview pin
        bg = isCenter ? '#0f172a' : 'rgba(255, 255, 255, 0.92)';
        border = isCenter ? '#22c55e' : '#334155';
        textColor = isCenter ? '#22c55e' : '#334155';
        label = isCenter ? '★' : '';
      }

      // Drop shadow
      ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pinR, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.lineWidth = isCenter ? 2.5 : 1.75;
      ctx.strokeStyle = border;
      ctx.stroke();

      if (label) {
        ctx.fillStyle = textColor;
        const fontSize = label.length >= 3 ? Math.max(9, pinR - 7) : Math.max(11, pinR - 5);
        ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, pt.x, pt.y + 0.5);
      }

      ctx.restore();
    }

    // 4. Map Attribution watermark
    ctx.save();
    const attr =
      this.layer === 'carto'
        ? '© OpenStreetMap contributors © CARTO'
        : 'Map data © Google';
    ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const tw = ctx.measureText(attr).width + 12;
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillRect(this.width - tw - 8, this.height - 22, tw, 18);
    ctx.fillStyle = '#334155';
    ctx.fillText(attr, this.width - tw - 2, this.height - 9);
    ctx.restore();
  }

  /**
   * Render a crisp client-ready PNG report combining header KPIs + geo-grid map.
   * @param {object} summary
   * @returns {string} dataURL
   */
  exportReportPng(summary) {
    const headerH = 74;
    const out = document.createElement('canvas');
    out.width = this.canvas.width;
    out.height = this.canvas.height + headerH * (window.devicePixelRatio || 1);
    const dpr = window.devicePixelRatio || 1;
    const ctx = out.getContext('2d');
    ctx.scale(dpr, dpr);

    // Header bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, this.width, headerH);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(summary.businessName || 'Geo-Grid Report', 18, 28);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(
      `Keyword: "${summary.keyword || ''}"  •  ${summary.gridLabel || ''}  •  ${new Date().toLocaleDateString()}`,
      18,
      50
    );

    // Right-aligned Local Falcon KPIs
    const kpis = [
      { label: 'SoLV', value: `${summary.solv ?? 0}%`, color: '#4ade80' },
      { label: 'ARP', value: summary.arp ?? 'N/A', color: '#f8fafc' },
      { label: 'ATRP', value: summary.atrp ?? '21.00', color: '#f8fafc' },
    ];
    let rx = this.width - 20;
    for (let i = kpis.length - 1; i >= 0; i--) {
      const k = kpis[i];
      ctx.textAlign = 'right';
      ctx.fillStyle = k.color;
      ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(String(k.value), rx, 32);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(k.label, rx, 50);
      rx -= 88;
    }

    // Draw map below header
    ctx.drawImage(this.canvas, 0, headerH, this.width, this.height);
    return out.toDataURL('image/png');
  }
}
