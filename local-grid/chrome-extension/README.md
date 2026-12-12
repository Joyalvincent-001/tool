# LocalGrid — Free Local Falcon-Style Geo-Grid Chrome Extension

A Chrome Manifest V3 extension that implements **Local Falcon's Geo-Grid local rank tracking logic** directly in your browser using live Google Maps tab scanning — **no paid API keys required**.

## Features

- **Geo-Grid Coordinate Engine**: Generate `3×3`, `5×5`, `7×7`, `9×9`, `11×11`, or `13×13` grids in **Square** or **Circle** shapes using miles (`mi`) or kilometers (`km`), plus click-to-disable individual pins (e.g. water/parks) before scanning.
- **Exact Local Falcon Metrics**:
  - **SoLV (Share of Local Voice)**: `%` of scanned grid pins ranking in the Local 3-Pack (positions 1–3).
  - **ARP (Average Rank Position)**: Average rank across pins where your business appeared in the Top 20.
  - **ATRP (Average Total Rank Position)**: Average rank across *all* scanned pins, counting `20+` / not-found pins as `21`.
  - **Found Rate & Rank Distribution** (`#1`, `#2–3`, `#4–10`, `#11–20`, `20+`).
- **Free Live Google Maps Tab Scanner**:
  - One-click **Detect from Google Maps Tab** auto-fills your business name, Place FTID, and exact coordinates.
  - Reuses a single background Google Maps tab to query each `(lat, lng)` pin from the center outward, scrolling to capture up to 20 organic listings while filtering out Sponsored ads.
  - Built-in Pause / Resume / Stop and graceful pause if Google shows a cookie consent or verification prompt.
- **Competitor Leaderboard & Perspective Switching**:
  - Computes SoLV, ARP, and ATRP for every competitor seen across the grid.
  - Click any competitor to **re-render the entire Geo-Grid Map from that competitor's perspective**.
- **Pin SERP Inspector, History & Exports**:
  - Click any ranked pin on the map to inspect the Top 20 organic results at that coordinate.
  - Compare saved scans in History (SoLV & ATRP deltas).
  - Export reports as **PNG**, **CSV**, or **JSON**.

## Installation (Chrome / Brave / Edge / Arc)

1. Open `chrome://extensions` in your browser.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder:
   `local-falcon-extension`
4. Click the **LocalGrid** toolbar icon and choose **Open Geo-Grid Dashboard** (or open a business on Google Maps first and click **Detect Active Google Maps Business**).

## Running Unit Tests

```bash
node --test tests/core.test.mjs
```
