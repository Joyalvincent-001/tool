/**
 * NameGram Linguistic Name Generation Engine (Universal: Browser + Node.js)
 * Generates Namelix-style brandable business names across multiple naming styles,
 * randomness tiers, and length targets, plus social-safe handles and smart alternatives.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NameGramEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const BRANDABLE_SUFFIXES = [
    'ly', 'ify', 'io', 'ia', 'ix', 'ex', 'ox', 'ux', 'ora', 'ara', 'era', 'ova',
    'iva', 'alo', 'elo', 'ilo', 'ulo', 'ino', 'ano', 'eno', 'zy', 'sy', 'vy',
    'fy', 'ry', 'ny', 'ta', 'ra', 'la', 'na', 'za', 'xa', 'is', 'os', 'us', 'as',
    'eo', 'ai', 'on', 'en', 'an', 'in', 'um', 'ium', 'iq', 'ic', 'ax', 'az'
  ];

  const BRANDABLE_PREFIXES = [
    've', 'zo', 'ka', 'lu', 'mi', 'no', 'ra', 'so', 'ta', 'va', 'xa', 'zi',
    'ae', 'au', 'eu', 'nu', 're', 'co', 'de', 'el', 'in', 'or', 'un', 'vi',
    'zy', 'ky', 'ny', 'ry', 'sy', 'vy', 'al', 'ar', 'av', 'ev', 'iv', 'ov'
  ];

  const COMPOUND_MODIFIERS = {
    prefixes: [
      'bright', 'swift', 'pure', 'true', 'bold', 'clear', 'peak', 'prime', 'spark',
      'craft', 'mint', 'nova', 'aura', 'pulse', 'vivid', 'crisp', 'core', 'next',
      'open', 'kind', 'wild', 'warm', 'deep', 'high', 'blue', 'gold', 'sage', 'fern',
      'velvet', 'amber', 'cedar', 'lunar', 'solar', 'urban', 'north', 'ever', 'good'
    ],
    suffixes: [
      'labs', 'hub', 'flow', 'nest', 'mint', 'craft', 'works', 'loom', 'forge',
      'wave', 'bloom', 'spark', 'pulse', 'grid', 'base', 'dock', 'house', 'studio',
      'lane', 'path', 'mark', 'leaf', 'root', 'stone', 'ridge', 'cove', 'field',
      'yard', 'club', 'co', 'box', 'kit', 'deck', 'loop', 'shift', 'scale', 'space',
      'line', 'ware', 'mode', 'drop', 'spot', 'vault', 'press', 'room', 'bench'
    ]
  };

  const EVOCATIVE_WORDS = [
    'solstice', 'velvet', 'kestrel', 'halcyon', 'meridian', 'canopy', 'ember',
    'zephyr', 'atelier', 'mosaic', 'prism', 'harbor', 'summit', 'meadow', 'horizon',
    'cobalt', 'saffron', 'juniper', 'indigo', 'cypress', 'quartz', 'monarch',
    'cascade', 'verve', 'kinship', 'lumen', 'solace', 'haven', 'vanguard', 'origin',
    'orbit', 'drift', 'tide', 'glint', 'crest', 'hearth', 'spire', 'flint', 'grove'
  ];

  const NON_ENGLISH_ROOTS = [
    { word: 'luma', hint: 'light' },
    { word: 'vera', hint: 'truth' },
    { word: 'sora', hint: 'sky' },
    { word: 'kora', hint: 'heart' },
    { word: 'nexo', hint: 'link' },
    { word: 'velo', hint: 'swift' },
    { word: 'mira', hint: 'wonder' },
    { word: 'sana', hint: 'pure' },
    { word: 'zara', hint: 'bloom' },
    { word: 'tala', hint: 'star' },
    { word: 'viva', hint: 'alive' },
    { word: 'kasa', hint: 'home' },
    { word: 'faro', hint: 'beacon' },
    { word: 'alba', hint: 'dawn' },
    { word: 'alto', hint: 'peak' },
    { word: 'brava', hint: 'bold' },
    { word: 'calma', hint: 'calm' },
    { word: 'dora', hint: 'gift' },
    { word: 'fiori', hint: 'floral' },
    { word: 'kibo', hint: 'hope' },
    { word: 'nori', hint: 'rule' },
    { word: 'puro', hint: 'clean' },
    { word: 'rivo', hint: 'stream' },
    { word: 'solis', hint: 'sun' },
    { word: 'terra', hint: 'earth' },
    { word: 'viento', hint: 'wind' }
  ];

  const STOP_WORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'for', 'with', 'that', 'this', 'from',
    'your', 'our', 'we', 'you', 'to', 'of', 'in', 'on', 'at', 'by', 'is', 'are',
    'be', 'as', 'it', 'into', 'about', 'make', 'making', 'build', 'building',
    'business', 'company', 'brand', 'app', 'site', 'store', 'shop', 'online'
  ]);

  const BRAND_PALETTES = [
    { bg: '#0F172A', fg: '#F8FAFC', accent: '#38BDF8', font: 'Space Grotesk' },
    { bg: '#18181B', fg: '#FAFAFA', accent: '#F43F5E', font: 'Plus Jakarta Sans' },
    { bg: '#1E1B4B', fg: '#EEF2FF', accent: '#A78BFA', font: 'Outfit' },
    { bg: '#064E3B', fg: '#ECFDF5', accent: '#34D399', font: 'DM Sans' },
    { bg: '#7C2D12', fg: '#FFF7ED', accent: '#FB923C', font: 'Playfair Display' },
    { bg: '#F8FAFC', fg: '#0F172A', accent: '#2563EB', font: 'Space Grotesk' },
    { bg: '#FEFCE8', fg: '#422006', accent: '#CA8A04', font: 'Fraunces' },
    { bg: '#FDF2F8', fg: '#500724', accent: '#DB2777', font: 'Outfit' },
    { bg: '#ECFEFF', fg: '#083344', accent: '#0891B2', font: 'Plus Jakarta Sans' },
    { bg: '#F5F3FF', fg: '#2E1065', accent: '#7C3AED', font: 'Syne' },
    { bg: '#14532D', fg: '#F0FDF4', accent: '#4ADE80', font: 'Space Grotesk' },
    { bg: '#312E81', fg: '#FFFFFF', accent: '#FBBF24', font: 'Outfit' },
    { bg: '#FFF1F2', fg: '#881337', accent: '#E11D48', font: 'Playfair Display' },
    { bg: '#111827', fg: '#F9FAFB', accent: '#10B981', font: 'Syne' },
    { bg: '#EFF6FF', fg: '#1E3A8A', accent: '#3B82F6', font: 'DM Sans' },
    { bg: '#FAF5FF', fg: '#3B0764', accent: '#9333EA', font: 'Fraunces' }
  ];

  const ICON_SHAPES = [
    'spark', 'rings', 'prism', 'wave', 'leaf', 'orbit', 'hex', 'bolt', 'arch', 'dots'
  ];

  function cleanWords(text) {
    if (!text) return [];
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/[\s-]+/)
      .map(w => w.trim())
      .filter(w => w.length >= 2 && !STOP_WORDS.has(w));
  }

  function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
  }

  function titleCase(str) {
    return str.split(' ').map(capitalize).join(' ');
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getStem(word, minLen = 3, maxLen = 5) {
    if (word.length <= minLen) return word;
    const cut = Math.min(maxLen, Math.max(minLen, Math.ceil(word.length * 0.65)));
    let stem = word.slice(0, cut);
    if (stem.length > 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      stem = stem.slice(0, -1);
    }
    return stem;
  }

  function toInstagramHandle(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9._]/g, '')
      .replace(/^\.+|\.+$/g, '')
      .replace(/\.{2,}/g, '.')
      .slice(0, 30);
  }

  function generateAlternativeHandles(baseName, keywords = []) {
    const clean = toInstagramHandle(baseName);
    const kw = keywords[0] ? toInstagramHandle(keywords[0]).slice(0, 8) : '';
    const candidates = [
      `${clean}hq`,
      `get${clean}`,
      `${clean}.co`,
      `try${clean}`,
      `${clean}app`,
      `the${clean}`,
      `${clean}official`,
      `${clean}studio`,
      `${clean}.hq`,
      `hello${clean}`,
      `use${clean}`,
      `${clean}labs`,
      `weare${clean}`,
      `${clean}_co`
    ];
    if (kw && !clean.includes(kw)) {
      candidates.splice(3, 0, `${clean}${kw}`, `${clean}.${kw}`);
    }
    const seen = new Set([clean]);
    const result = [];
    for (const c of candidates) {
      const h = toInstagramHandle(c);
      if (h.length >= 3 && h.length <= 30 && !seen.has(h)) {
        seen.add(h);
        result.push(h);
      }
    }
    return result;
  }

  function makeBrandable(seeds, randomness) {
    const results = [];
    for (const word of seeds) {
      const stem = getStem(word, 3, 5);
      const shortStem = getStem(word, 2, 4);
      const suffixes = shuffle(BRANDABLE_SUFFIXES).slice(0, randomness === 'high' ? 8 : 5);
      for (const suf of suffixes) {
        const joined =
          /[aeiou]$/.test(stem) && /^[aeiou]/.test(suf)
            ? stem.slice(0, -1) + suf
            : stem + suf;
        results.push({ name: capitalize(joined), style: 'brandable' });
      }
      const prefixes = shuffle(BRANDABLE_PREFIXES).slice(0, 3);
      for (const pre of prefixes) {
        results.push({ name: capitalize(pre + shortStem), style: 'brandable' });
      }
    }
    if (seeds.length >= 2) {
      for (let i = 0; i < seeds.length; i++) {
        for (let j = 0; j < seeds.length; j++) {
          if (i === j) continue;
          const a = getStem(seeds[i], 2, 4);
          const b = seeds[j].slice(-Math.min(4, Math.max(3, Math.ceil(seeds[j].length / 2))));
          results.push({ name: capitalize(a + b), style: 'brandable' });
        }
      }
    }
    if (randomness !== 'low') {
      const consonants = 'bcdfghjklmnprstvwxz';
      const vowels = 'aeiou';
      for (let i = 0; i < (randomness === 'high' ? 10 : 4); i++) {
        const c1 = consonants[Math.floor(Math.random() * consonants.length)];
        const v1 = vowels[Math.floor(Math.random() * vowels.length)];
        const c2 = consonants[Math.floor(Math.random() * consonants.length)];
        const suf = pickRandom(BRANDABLE_SUFFIXES);
        results.push({ name: capitalize(c1 + v1 + c2 + suf), style: 'brandable' });
      }
    }
    return results;
  }

  function makeCompound(seeds, randomness) {
    const results = [];
    const prefs = shuffle(COMPOUND_MODIFIERS.prefixes);
    const sufs = shuffle(COMPOUND_MODIFIERS.suffixes);

    for (const word of seeds) {
      const cap = capitalize(word);
      for (const suf of sufs.slice(0, 6)) {
        if (suf !== word) results.push({ name: cap + capitalize(suf), style: 'compound' });
      }
      for (const pre of prefs.slice(0, 5)) {
        if (pre !== word) results.push({ name: capitalize(pre) + cap, style: 'compound' });
      }
    }
    if (seeds.length >= 2) {
      for (let i = 0; i < seeds.length; i++) {
        for (let j = 0; j < seeds.length; j++) {
          if (i !== j) {
            results.push({
              name: capitalize(seeds[i]) + capitalize(seeds[j]),
              style: 'compound'
            });
          }
        }
      }
    }
    if (randomness === 'high') {
      for (let i = 0; i < 6; i++) {
        results.push({
          name: capitalize(pickRandom(prefs)) + capitalize(pickRandom(sufs)),
          style: 'compound'
        });
      }
    }
    return results;
  }

  function makeAlternateSpelling(seeds) {
    const results = [];
    const rules = [
      w => w.replace(/i/g, 'y'),
      w => w.replace(/c(?=[aou])/g, 'k'),
      w => w.replace(/ph/g, 'f'),
      w => w.replace(/er$/, 'r'),
      w => w.replace(/ee/g, 'i'),
      w => w.replace(/oo/g, 'u'),
      w => w.replace(/s$/, 'z'),
      w => w.replace(/x/g, 'ks'),
      w => (w.length > 4 ? w.replace(/[aeiou]([^aeiou]+)$/, '$1') : w + 'r'),
      w => w.replace(/ck/g, 'k'),
      w => w + 'r',
      w => w + 'ly'
    ];
    for (const word of seeds) {
      for (const rule of rules) {
        const transformed = rule(word);
        if (transformed !== word && transformed.length >= 3) {
          results.push({ name: capitalize(transformed), style: 'alternate' });
        }
      }
      const stem = getStem(word, 3, 5);
      results.push({ name: capitalize(stem + 'r'), style: 'alternate' });
      results.push({ name: capitalize(stem + 'ly'), style: 'alternate' });
      results.push({ name: capitalize(stem + 'fy'), style: 'alternate' });
      results.push({ name: capitalize(stem + 'zr'), style: 'alternate' });
    }
    return results;
  }

  function makeNonEnglish(seeds, randomness) {
    const results = [];
    const roots = shuffle(NON_ENGLISH_ROOTS);
    for (const r of roots.slice(0, randomness === 'high' ? 12 : 8)) {
      results.push({ name: capitalize(r.word), style: 'non-english' });
      if (seeds[0]) {
        const stem = getStem(seeds[0], 3, 4);
        results.push({ name: capitalize(r.word + stem), style: 'non-english' });
        results.push({ name: capitalize(stem + r.word), style: 'non-english' });
      }
    }
    return results;
  }

  function makeRealWords(seeds, randomness) {
    const results = [];
    const pool = shuffle(EVOCATIVE_WORDS);
    for (const w of pool.slice(0, randomness === 'high' ? 14 : 9)) {
      results.push({ name: capitalize(w), style: 'real-words' });
    }
    for (const s of seeds) {
      results.push({ name: capitalize(s), style: 'real-words' });
    }
    return results;
  }

  function makeShortPhrases(seeds) {
    const results = [];
    const adjs = shuffle(COMPOUND_MODIFIERS.prefixes);
    const nouns = shuffle(COMPOUND_MODIFIERS.suffixes);
    for (const s of seeds) {
      for (const adj of adjs.slice(0, 4)) {
        if (adj !== s) results.push({ name: titleCase(`${adj} ${s}`), style: 'short-phrase' });
      }
      for (const n of nouns.slice(0, 4)) {
        if (n !== s) results.push({ name: titleCase(`${s} ${n}`), style: 'short-phrase' });
      }
    }
    return results;
  }

  function matchesLength(name, lengthPref) {
    const len = name.replace(/\s+/g, '').length;
    if (lengthPref === 'short') return len >= 3 && len <= 7;
    if (lengthPref === 'medium') return len >= 6 && len <= 11;
    if (lengthPref === 'long') return len >= 10 && len <= 22;
    return len >= 3 && len <= 22;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function attachVisualCard(item, keywords) {
    const h = hashString(item.name);
    const palette = BRAND_PALETTES[h % BRAND_PALETTES.length];
    const icon = ICON_SHAPES[(h >> 3) % ICON_SHAPES.length];
    const handle = toInstagramHandle(item.name);
    return {
      id: `${handle}-${h.toString(36).slice(0, 5)}`,
      name: item.name,
      style: item.style,
      instagramHandle: handle,
      alternativeHandles: generateAlternativeHandles(item.name, keywords),
      domain: `${handle.replace(/[._]/g, '')}.com`,
      visual: {
        bg: palette.bg,
        fg: palette.fg,
        accent: palette.accent,
        font: palette.font,
        icon
      }
    };
  }

  function generateNames({
    keywords = '',
    description = '',
    style = 'auto',
    randomness = 'medium',
    length = 'any',
    count = 18,
    excludeNames = []
  } = {}) {
    const kwWords = cleanWords(keywords);
    const descWords = cleanWords(description).slice(0, 4);
    const seeds = [...new Set([...kwWords, ...descWords])];
    if (seeds.length === 0) seeds.push('nova', 'spark', 'craft');

    let pool = [];
    if (style === 'brandable') pool = makeBrandable(seeds, randomness);
    else if (style === 'compound') pool = makeCompound(seeds, randomness);
    else if (style === 'alternate') pool = makeAlternateSpelling(seeds);
    else if (style === 'non-english') pool = makeNonEnglish(seeds, randomness);
    else if (style === 'real-words') pool = makeRealWords(seeds, randomness);
    else if (style === 'short-phrase') pool = makeShortPhrases(seeds);
    else {
      pool = [
        ...makeBrandable(seeds, randomness),
        ...makeCompound(seeds, randomness),
        ...makeAlternateSpelling(seeds),
        ...makeNonEnglish(seeds, randomness),
        ...makeRealWords(seeds, randomness),
        ...makeShortPhrases(seeds)
      ];
    }

    const excluded = new Set(excludeNames.map(n => toInstagramHandle(n)));
    const seen = new Set();
    const filtered = [];

    for (const item of shuffle(pool)) {
      const handle = toInstagramHandle(item.name);
      if (!handle || handle.length < 3 || seen.has(handle) || excluded.has(handle)) continue;
      if (!matchesLength(item.name, length)) continue;
      seen.add(handle);
      filtered.push(attachVisualCard(item, kwWords));
      if (filtered.length >= count) break;
    }

    if (filtered.length < count) {
      for (const item of shuffle(pool)) {
        const handle = toInstagramHandle(item.name);
        if (!handle || handle.length < 3 || seen.has(handle) || excluded.has(handle)) continue;
        seen.add(handle);
        filtered.push(attachVisualCard(item, kwWords));
        if (filtered.length >= count) break;
      }
    }

    return filtered;
  }

  return {
    generateNames,
    generateAlternativeHandles,
    toInstagramHandle
  };
});
