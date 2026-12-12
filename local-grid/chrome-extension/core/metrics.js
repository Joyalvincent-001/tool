/**
 * Local Falcon Metrics Engine
 *
 * Implements Local Falcon's core geo-grid scoring formulas:
 * - SoLV (Share of Local Voice): % of scanned pins ranking in Top 3 (Local 3-Pack)
 * - ARP  (Average Rank Position): Average rank across pins where business ranked 1-20
 * - ATRP (Average Total Rank Position): Average rank across ALL scanned pins, counting 20+/missing as 21
 * - Competitor Leaderboard: Computes SoLV, ARP, ATRP for every business seen across the grid
 */

import { getCompetitorKey, isTargetBusinessMatch } from './matcher.js';

export const NOT_FOUND_PENALTY_RANK = 21;

/**
 * Return Local Falcon color styling for a given rank.
 * @param {number|null} rank
 * @returns {{ bg: string, border: string, text: string, tier: string, label: string }}
 */
export function getRankStyle(rank) {
  if (rank === null || rank === undefined || rank > 20) {
    return {
      bg: '#b91c1c',
      border: '#7f1d1d',
      text: '#ffffff',
      tier: 'not-found',
      label: '20+',
    };
  }
  if (rank <= 3) {
    return {
      bg: '#16a34a',
      border: '#14532d',
      text: '#ffffff',
      tier: 'top-3',
      label: String(rank),
    };
  }
  if (rank <= 7) {
    return {
      bg: '#84cc16',
      border: '#3f6212',
      text: '#0f172a',
      tier: 'tier-2',
      label: String(rank),
    };
  }
  if (rank <= 12) {
    return {
      bg: '#f59e0b',
      border: '#92400e',
      text: '#0f172a',
      tier: 'tier-3',
      label: String(rank),
    };
  }
  return {
    bg: '#ea580c',
    border: '#7c2d12',
    text: '#ffffff',
    tier: 'tier-4',
    label: String(rank),
  };
}

/**
 * Compute Local Falcon metrics from an array of pin ranks (number 1..20 or null).
 *
 * @param {Array<number|null>} ranks - One entry per completed/scanned pin
 * @returns {{
 *   scannedCount: number,
 *   top3Count: number,
 *   foundCount: number,
 *   notFoundCount: number,
 *   solv: number,
 *   arp: number|null,
 *   atrp: number,
 *   foundRate: number,
 *   distribution: {
 *     rank1: number,
 *     rank2to3: number,
 *     rank4to10: number,
 *     rank11to20: number,
 *     notFound: number
 *   }
 * }}
 */
export function computeMetricsFromRanks(ranks) {
  const scannedCount = ranks.length;
  if (scannedCount === 0) {
    return {
      scannedCount: 0,
      top3Count: 0,
      foundCount: 0,
      notFoundCount: 0,
      solv: 0,
      arp: null,
      atrp: NOT_FOUND_PENALTY_RANK,
      foundRate: 0,
      distribution: {
        rank1: 0,
        rank2to3: 0,
        rank4to10: 0,
        rank11to20: 0,
        notFound: 0,
      },
    };
  }

  let top3Count = 0;
  let foundCount = 0;
  let foundRankSum = 0;
  let totalRankSum = 0;

  const distribution = {
    rank1: 0,
    rank2to3: 0,
    rank4to10: 0,
    rank11to20: 0,
    notFound: 0,
  };

  for (const r of ranks) {
    const validRank =
      typeof r === 'number' && Number.isFinite(r) && r >= 1 && r <= 20
        ? r
        : null;

    if (validRank !== null) {
      foundCount++;
      foundRankSum += validRank;
      totalRankSum += validRank;

      if (validRank === 1) {
        top3Count++;
        distribution.rank1++;
      } else if (validRank <= 3) {
        top3Count++;
        distribution.rank2to3++;
      } else if (validRank <= 10) {
        distribution.rank4to10++;
      } else {
        distribution.rank11to20++;
      }
    } else {
      totalRankSum += NOT_FOUND_PENALTY_RANK;
      distribution.notFound++;
    }
  }

  const solv = Number(((top3Count / scannedCount) * 100).toFixed(1));
  const arp =
    foundCount > 0 ? Number((foundRankSum / foundCount).toFixed(2)) : null;
  const atrp = Number((totalRankSum / scannedCount).toFixed(2));
  const foundRate = Number(((foundCount / scannedCount) * 100).toFixed(1));

  return {
    scannedCount,
    top3Count,
    foundCount,
    notFoundCount: scannedCount - foundCount,
    solv,
    arp,
    atrp,
    foundRate,
    distribution,
  };
}

/**
 * Compute metrics for the target business (or an alternate competitor perspective)
 * over the scan's pins.
 *
 * @param {Array<object>} pins
 * @param {object|null} [perspectiveBusiness] - Optional competitor { key, name, ftid } to view the grid as
 */
export function computeScanMetrics(pins, perspectiveBusiness = null) {
  const completedPins = pins.filter((p) => p.enabled && p.status === 'done');

  const ranks = completedPins.map((pin) => {
    if (!perspectiveBusiness) {
      return pin.rank;
    }
    const results = Array.isArray(pin.results) ? pin.results.slice(0, 20) : [];
    for (let i = 0; i < results.length; i++) {
      const item = results[i];
      if (
        (perspectiveBusiness.key &&
          getCompetitorKey(item) === perspectiveBusiness.key) ||
        isTargetBusinessMatch(perspectiveBusiness, item)
      ) {
        return item.rank ?? i + 1;
      }
    }
    return null;
  });

  return computeMetricsFromRanks(ranks);
}

/**
 * Build the Local Falcon Competitor Report across all completed pins.
 * Ranks competitors by SoLV (desc), then ATRP (asc), then ARP (asc).
 *
 * @param {Array<object>} pins
 * @param {object} targetBusiness
 * @returns {Array<{
 *   key: string,
 *   name: string,
 *   ftid: string|null,
 *   url: string|null,
 *   rating: number|null,
 *   reviews: number|null,
 *   category: string|null,
 *   isTarget: boolean,
 *   solv: number,
 *   arp: number|null,
 *   atrp: number,
 *   foundRate: number,
 *   top3Count: number,
 *   foundCount: number,
 *   scannedCount: number
 * }>}
 */
export function buildCompetitorLeaderboard(pins, targetBusiness) {
  const completedPins = pins.filter((p) => p.enabled && p.status === 'done');
  const scannedCount = completedPins.length;
  if (scannedCount === 0) return [];

  const map = new Map();

  for (const pin of completedPins) {
    const seenOnThisPin = new Set();
    const top20 = Array.isArray(pin.results) ? pin.results.slice(0, 20) : [];

    for (let i = 0; i < top20.length; i++) {
      const item = top20[i];
      const rank = item.rank ?? i + 1;
      const key = getCompetitorKey(item);
      if (seenOnThisPin.has(key)) continue;
      seenOnThisPin.add(key);

      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          name: item.name || 'Unknown Business',
          ftid: item.ftid || null,
          url: item.url || null,
          rating: item.rating ?? null,
          reviews: item.reviews ?? null,
          category: item.category || null,
          isTarget: isTargetBusinessMatch(targetBusiness, item),
          ranksByPin: new Map(),
        };
        map.set(key, entry);
      } else {
        // Fill missing metadata if a later pin captured it
        if (entry.rating === null && item.rating != null) entry.rating = item.rating;
        if (entry.reviews === null && item.reviews != null) entry.reviews = item.reviews;
        if (!entry.category && item.category) entry.category = item.category;
        if (!entry.isTarget && isTargetBusinessMatch(targetBusiness, item)) {
          entry.isTarget = true;
        }
      }

      entry.ranksByPin.set(pin.id, rank);
    }
  }

  const leaderboard = [];
  for (const entry of map.values()) {
    const ranks = completedPins.map((p) => entry.ranksByPin.get(p.id) ?? null);
    const metrics = computeMetricsFromRanks(ranks);
    leaderboard.push({
      key: entry.key,
      name: entry.name,
      ftid: entry.ftid,
      url: entry.url,
      rating: entry.rating,
      reviews: entry.reviews,
      category: entry.category,
      isTarget: entry.isTarget,
      ...metrics,
    });
  }

  leaderboard.sort((a, b) => {
    if (b.solv !== a.solv) return b.solv - a.solv;
    if (a.atrp !== b.atrp) return a.atrp - b.atrp;
    const aArp = a.arp ?? 99;
    const bArp = b.arp ?? 99;
    if (aArp !== bArp) return aArp - bArp;
    return b.foundCount - a.foundCount;
  });

  return leaderboard;
}
