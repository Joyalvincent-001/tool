/**
 * NameGram Semantic & Phonetic Business Name Engine (Universal: Browser + Node.js)
 *
 * Replaces blind syllable gluing with:
 *  1. Industry / niche semantic detection & curated domain vocabulary
 *  2. True overlap portmanteau blending & clean phonetic suffix joining
 *  3. Pronounceability & brand-quality scoring (rejects awkward clusters)
 *  4. Relevance-ranked results with a short brand angle/tagline per name
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NameGramEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  // Curated industry semantic graphs: triggers -> on-brand roots, modifiers, suffixes, taglines
  const NICHES = [
    {
      id: 'coffee',
      triggers: ['coffee', 'cafe', 'espresso', 'latte', 'brew', 'roast', 'bean', 'barista', 'tea', 'matcha', 'bakery', 'drink'],
      nouns: ['roast', 'brew', 'bean', 'crema', 'cup', 'pour', 'drip', 'steam', 'aroma', 'grind', 'kettle', 'leaf', 'mug', 'press'],
      adjs: ['velvet', 'amber', 'morning', 'golden', 'roasted', 'daily', 'warm', 'slow', 'copper', 'wild', 'kind', 'ritual', 'first'],
      suffixes: ['house', 'bar', 'folk', 'club', 'roasters', 'co', 'craft', 'room', 'lab', 'press', 'table', 'guild', 'works'],
      tagline: 'Warm, memorable food & beverage brand'
    },
    {
      id: 'fashion',
      triggers: ['fashion', 'clothing', 'streetwear', 'apparel', 'wear', 'shirt', 'hoodie', 'sneaker', 'shoe', 'dress', 'boutique', 'style', 'luxury', 'jewelry', 'bag', 'garment', 'textile'],
      nouns: ['thread', 'stitch', 'loom', 'cloth', 'cut', 'drape', 'form', 'wear', 'label', 'archive', 'atelier', 'wardrobe', 'silhouette', 'fabric'],
      adjs: ['raw', 'mono', 'noir', 'velvet', 'pure', 'urban', 'tailored', 'fine', 'bold', 'crisp', 'modern', 'atelier', 'quiet'],
      suffixes: ['club', 'studio', 'house', 'label', 'co', 'wear', 'supply', 'goods', 'collective', 'district', 'edit', 'form'],
      tagline: 'Editorial apparel & lifestyle label'
    },
    {
      id: 'tech',
      triggers: ['tech', 'ai', 'saas', 'software', 'app', 'cloud', 'code', 'dev', 'data', 'cyber', 'bot', 'agent', 'auto', 'api', 'platform', 'tool', 'digital', 'web', 'startup', 'analytics', 'sync'],
      nouns: ['stack', 'grid', 'pulse', 'node', 'flow', 'spark', 'core', 'shift', 'logic', 'pilot', 'mesh', 'vector', 'signal', 'forge', 'layer', 'beam'],
      adjs: ['swift', 'clear', 'hyper', 'open', 'smart', 'rapid', 'prime', 'next', 'linear', 'bright', 'metric', 'true', 'instant'],
      suffixes: ['labs', 'hq', 'io', 'ai', 'base', 'hub', 'deck', 'works', 'kit', 'os', 'cloud', 'scale', 'pilot', 'sync'],
      tagline: 'Clean, scalable tech & SaaS identity'
    },
    {
      id: 'agency',
      triggers: ['agency', 'marketing', 'brand', 'design', 'creative', 'media', 'social', 'ads', 'seo', 'content', 'video', 'film', 'studio', 'growth', 'pr', 'copy', 'creator', 'podcast'],
      nouns: ['story', 'frame', 'signal', 'spark', 'voice', 'craft', 'canvas', 'motion', 'reel', 'orbit', 'echo', 'impact', 'prism', 'brief'],
      adjs: ['bold', 'vivid', 'sharp', 'loud', 'bright', 'clever', 'fresh', 'prime', 'modern', 'kinetic', 'native', 'north'],
      suffixes: ['studio', 'agency', 'media', 'collective', 'works', 'house', 'lab', 'group', 'co', 'craft', 'room', 'dept'],
      tagline: 'Distinctive creative & growth agency name'
    },
    {
      id: 'fitness',
      triggers: ['fitness', 'gym', 'workout', 'health', 'wellness', 'yoga', 'pilates', 'run', 'sport', 'athlete', 'nutrition', 'protein', 'supplement', 'coach', 'train', 'active'],
      nouns: ['stride', 'peak', 'pulse', 'pace', 'core', 'form', 'lift', 'tempo', 'grit', 'vital', 'kinetic', 'stance', 'sprint', 'vigor'],
      adjs: ['active', 'prime', 'pure', 'swift', 'iron', 'elevated', 'daily', 'true', 'bold', 'strong', 'vital', 'peak'],
      suffixes: ['club', 'lab', 'fit', 'athletics', 'haus', 'co', 'house', 'crew', 'method', 'hub', 'collective'],
      tagline: 'Energetic health & performance brand'
    },
    {
      id: 'beauty',
      triggers: ['beauty', 'skin', 'skincare', 'cosmetic', 'makeup', 'glow', 'hair', 'salon', 'spa', 'perfume', 'fragrance', 'serum', 'care', 'organic', 'natural'],
      nouns: ['glow', 'dew', 'petal', 'silk', 'aura', 'balm', 'bloom', 'mist', 'veil', 'radiance', 'botanical', 'nectar', 'velvet'],
      adjs: ['pure', 'luminous', 'bare', 'soft', 'clean', 'calm', 'kind', 'botanic', 'golden', 'sheer', 'fresh', 'dewy'],
      suffixes: ['skin', 'beauty', 'care', 'lab', 'atelier', 'co', 'rituals', 'botanicals', 'house', 'studio', 'bar'],
      tagline: 'Refined skincare & beauty identity'
    },
    {
      id: 'finance',
      triggers: ['finance', 'fintech', 'money', 'bank', 'pay', 'payment', 'invest', 'wealth', 'crypto', 'trade', 'tax', 'accounting', 'capital', 'fund', 'credit', 'budget'],
      nouns: ['ledger', 'vault', 'mint', 'capital', 'crest', 'yield', 'harbor', 'summit', 'meridian', 'tally', 'coin', 'bridge', 'anchor'],
      adjs: ['clear', 'true', 'steady', 'prime', 'bright', 'noble', 'open', 'swift', 'solid', 'fair', 'north'],
      suffixes: ['pay', 'fi', 'capital', 'vault', 'hq', 'wealth', 'mint', 'base', 'flow', 'bridge', 'co'],
      tagline: 'Trustworthy modern finance brand'
    },
    {
      id: 'commerce',
      triggers: ['shop', 'store', 'ecommerce', 'mart', 'retail', 'product', 'goods', 'market', 'craft', 'gift', 'home', 'decor', 'furniture', 'candle', 'ceramic'],
      nouns: ['goods', 'hearth', 'haven', 'grove', 'craft', 'market', 'pantry', 'corner', 'parcel', 'nest', 'shelf', 'porch', 'loom'],
      adjs: ['kind', 'warm', 'modern', 'honest', 'simple', 'good', 'crafted', 'everyday', 'coastal', 'linen', 'cedar'],
      suffixes: ['goods', 'co', 'house', 'market', 'shop', 'supply', 'home', 'collective', 'studio', 'store', 'cart'],
      tagline: 'Approachable retail & D2C brand'
    },
    {
      id: 'travel',
      triggers: ['travel', 'trip', 'tour', 'hotel', 'stay', 'flight', 'explore', 'adventure', 'camp', 'outdoor', 'resort', 'nomad', 'auto', 'car', 'garage', 'ride', 'drive'],
      nouns: ['compass', 'horizon', 'trail', 'roam', 'atlas', 'drift', 'voyage', 'wayfare', 'ridge', 'coast', 'route', 'trek', 'torque', 'motor'],
      adjs: ['wild', 'far', 'open', 'free', 'north', 'coastal', 'roaming', 'swift', 'grand', 'wander', 'nomad'],
      suffixes: ['co', 'club', 'ways', 'trails', 'stays', 'expeditions', 'collective', 'guide', 'garage', 'works'],
      tagline: 'Evocative travel & lifestyle brand'
    },
    {
      id: 'education',
      triggers: ['learn', 'edu', 'education', 'course', 'school', 'academy', 'tutor', 'study', 'book', 'read', 'skill', 'mentor', 'career', 'job', 'hire'],
      nouns: ['spark', 'quest', 'path', 'mentor', 'craft', 'bridge', 'campus', 'folio', 'atlas', 'beacon', 'guild', 'ladder'],
      adjs: ['bright', 'clear', 'next', 'open', 'clever', 'sharp', 'wise', 'forward', 'elevate'],
      suffixes: ['academy', 'lab', 'path', 'hub', 'school', 'prep', 'hq', 'guild', 'works', 'ly'],
      tagline: 'Clear, credible learning brand'
    }
  ];

  // Fallback high-taste general brand vocabulary (used only when no specific niche matches)
  const GENERAL_VOCAB = {
    nouns: ['craft', 'spark', 'pulse', 'loom', 'forge', 'haven', 'crest', 'grove', 'beacon', 'harbor', 'prism', 'summit'],
    adjs: ['bright', 'swift', 'pure', 'bold', 'clear', 'prime', 'kind', 'modern', 'true', 'vivid', 'crisp', 'north'],
    suffixes: ['co', 'labs', 'studio', 'works', 'hub', 'house', 'club', 'craft', 'base', 'hq', 'collective'],
    tagline: 'Clean, modern brand identity'
  };

  // Smooth, real-brandable suffixes (only applied when phonetic seam is clean)
  const CLEAN_SUFFIXES = [
    { suf: 'ly', needsConsonantEnd: true, tag: 'Modern SaaS / consumer style' },
    { suf: 'ify', needsConsonantEnd: true, tag: 'Action-oriented brandable' },
    { suf: 'io', needsConsonantEnd: true, tag: 'Crisp tech-forward name' },
    { suf: 'ia', needsConsonantEnd: true, tag: 'Smooth, memorable brandable' },
    { suf: 'ora', needsConsonantEnd: true, tag: 'Warm, premium brandable' },
    { suf: 'era', needsConsonantEnd: true, tag: 'Editorial, timeless feel' },
    { suf: 'iva', needsConsonantEnd: true, tag: 'Energetic, distinctive name' },
    { suf: 'ix', needsConsonantEnd: true, tag: 'Short, punchy brandable' },
    { suf: 'sy', needsConsonantEnd: true, tag: 'Friendly, approachable brand' },
    { suf: 'ry', needsConsonantEnd: true, tag: 'Craft-focused brandable' },
    { suf: 'hq', needsConsonantEnd: false, tag: 'Authority hub naming' },
    { suf: 'co', needsConsonantEnd: false, tag: 'Clean modern company name' }
  ];

  const STOP_WORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'for', 'with', 'that', 'this', 'from',
    'your', 'our', 'we', 'you', 'to', 'of', 'in', 'on', 'at', 'by', 'is', 'are',
    'be', 'as', 'it', 'into', 'about', 'make', 'making', 'build', 'building',
    'business', 'company', 'brand', 'name', 'names', 'online', 'best', 'good',
    'new', 'my', 'get', 'want', 'need', 'help', 'service', 'services'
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
    return String(text)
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
    return str.split(/\s+/).map(capitalize).join(' ');
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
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
      `the${clean}`,
      `${clean}studio`,
      `${clean}official`,
      `hello${clean}`,
      `${clean}.hq`,
      `use${clean}`,
      `${clean}labs`,
      `weare${clean}`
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

  /**
   * Detect matching niches from user keywords + description.
   * Uses exact word or >=4-char prefix matching so "app" never falsely matches "apparel".
   */
  function detectContext(seeds) {
    const matched = [];
    for (const niche of NICHES) {
      let hits = 0;
      for (const s of seeds) {
        if (
          niche.triggers.some(
            t => s === t || (s.length >= 4 && (t.startsWith(s) || s.startsWith(t)))
          )
        ) {
          // Domain-specific keywords (e.g. "fitness", "coffee") outweigh generic ones ("app", "tool")
          hits += GENERIC_CATEGORY_WORDS.has(s) ? 0.35 : 1;
        }
      }
      if (hits > 0) matched.push({ niche, hits });
    }
    matched.sort((a, b) => b.hits - a.hits);

    if (matched.length === 0) {
      return {
        matchedNiche: null,
        nouns: GENERAL_VOCAB.nouns,
        adjs: GENERAL_VOCAB.adjs,
        suffixes: GENERAL_VOCAB.suffixes,
        tagline: GENERAL_VOCAB.tagline
      };
    }

    const primary = matched[0].niche;
    return {
      matchedNiche: primary.id,
      nouns: [...primary.nouns],
      adjs: [...primary.adjs],
      suffixes: [...primary.suffixes],
      tagline: primary.tagline
    };
  }

  /**
   * Phonetic & Brand-Quality Scorer (0-100).
   * Rejects ugly consonant piles, gibberish seams, and overly long strings.
   */
  function scoreBrandName(name, seeds, context) {
    const compact = name.toLowerCase().replace(/\s+/g, '');
    if (compact.length < 4 || compact.length > 20) return 0;
    if (!/[aeiouy]/.test(compact)) return 0;

    let score = 68;

    // Penalize harsh consonant runs (e.g. "cofnr", "ftrz")
    if (/[bcdfghjklmnpqrstvwxz]{4,}/.test(compact)) score -= 40;
    else if (/[bcdfghjklmnpqrstvwxz]{3}/.test(compact) && !/(str|spr|thr|chr|ght|tch|ndr|ntr|rst|lth|nch|rth|ckl|mpl|ntr|fty|bly|ply)/.test(compact)) {
      score -= 16;
    }

    // Penalize awkward vowel pileups
    if (/[aeiou]{3,}/.test(compact) && !/(eau|iou)/.test(compact)) score -= 22;
    if (/(aa|ii|uu|yy)/.test(compact)) score -= 25;

    // Sweet-spot length bonus (5–12 chars reads like a real startup/brand)
    if (compact.length >= 5 && compact.length <= 10) score += 14;
    else if (compact.length <= 13) score += 8;
    else if (compact.length > 16) score -= 10;

    // Relevance bonus: contains a user keyword or a matched niche word
    const hasSeed = seeds.some(s => compact.includes(s) || (s.length >= 4 && compact.includes(s.slice(0, 4))));
    if (hasSeed) score += 12;

    const hasNicheWord =
      context.matchedNiche &&
      (context.nouns.some(n => compact.includes(n)) || context.adjs.some(a => compact.includes(a)));
    if (hasNicheWord) score += 8;

    // Bonus for clean word boundary (CamelCase or two-word)
    if (name.includes(' ') || /[a-z][A-Z]/.test(name)) score += 4;

    return Math.max(0, Math.min(100, score));
  }

  /**
   * True overlap portmanteau blend between two words.
   * Example: ("brew", "wave") -> "Brewave", ("roast", "story") -> "Roastory"
   */
  function smartBlend(a, b) {
    if (!a || !b || a === b) return null;
    // Check 2-letter or 1-letter overlap at seam
    for (let overlap = 3; overlap >= 1; overlap--) {
      if (a.length > overlap + 1 && b.length > overlap + 1) {
        if (a.slice(-overlap) === b.slice(0, overlap)) {
          return a + b.slice(overlap);
        }
      }
    }
    return null;
  }

  /**
   * Join a short root word (3-6 chars) with a clean brandable suffix without ugly seams.
   */
  function smoothSuffixJoin(word, sufObj) {
    let base = word.toLowerCase();
    // Never glue brandable suffixes onto long/compound words like "streetwear" or "marketing"
    if (base.length < 3 || base.length > 6) return null;
    if (/e$/.test(base) && /^[aeiouy]/.test(sufObj.suf) && base.length >= 4) {
      base = base.slice(0, -1);
    }
    if (/y$/.test(base) && /^[iy]/.test(sufObj.suf) && base.length >= 4) {
      base = base.slice(0, -1);
    }
    const endsVowel = /[aeiou]$/.test(base);
    if (sufObj.needsConsonantEnd && endsVowel) return null;
    if (base.endsWith(sufObj.suf)) return null;
    const joined = base + sufObj.suf;
    if (joined.length < 5 || joined.length > 10) return null;
    return capitalize(joined);
  }

  // Generic format words that shouldn't outweigh actual niche words (e.g. "fitness app" -> fitness, not tech)
  const GENERIC_CATEGORY_WORDS = new Set(['app', 'tool', 'software', 'platform', 'website', 'site', 'online', 'digital', 'brand', 'company']);

  function buildCandidates(seeds, context, style, randomness) {
    const candidates = [];
    const usableSeeds = seeds.filter(s => !GENERIC_CATEGORY_WORDS.has(s) && s.length <= 7);
    const primarySeeds = usableSeeds.length > 0 ? usableSeeds.slice(0, 3) : seeds.slice(0, 2);
    const nicheNouns = shuffle(context.nouns);
    const nicheAdjs = shuffle(context.adjs);
    const nicheSufs = shuffle(context.suffixes);

    const add = (name, candStyle, tagline, rootKey) => {
      if (!name || name.length < 4) return;
      candidates.push({
        name,
        style: candStyle,
        tagline: tagline || context.tagline,
        rootKey: rootKey || name.toLowerCase().slice(0, 4)
      });
    };

    // 1. COMPOUND WORDS (Curated niche-native combinations like VelvetRoast, RawThread, SignalCraft, StrideClub)
    if (style === 'auto' || style === 'compound') {
      if (context.matchedNiche) {
        // High-taste Adjective + Niche Noun (VelvetRoast, UrbanLoom, DailyCrema, IronStride)
        for (let i = 0; i < Math.min(12, nicheAdjs.length); i++) {
          const adj = nicheAdjs[i];
          const noun = nicheNouns[i % nicheNouns.length];
          if (adj && noun && adj !== noun && adj.length + noun.length <= 13) {
            add(capitalize(adj) + capitalize(noun), 'compound', context.tagline, noun);
          }
        }
        // High-taste Niche Noun + Niche Suffix (RoastFolk, ThreadClub, PulseLab, StrideHaus)
        for (let i = 0; i < Math.min(12, nicheNouns.length); i++) {
          const noun = nicheNouns[i];
          const suf = nicheSufs[i % nicheSufs.length];
          if (noun && suf && noun !== suf && noun.length + suf.length <= 13) {
            add(capitalize(noun) + capitalize(suf), 'compound', context.tagline, noun);
          }
        }
      }
      // Include a few direct keyword compounds when keyword is concise & non-generic
      for (const kw of usableSeeds.slice(0, 2)) {
        const capKw = capitalize(kw);
        for (const suf of nicheSufs.slice(0, 3)) {
          if (suf !== kw && kw.length + suf.length <= 13) {
            add(capKw + capitalize(suf), 'compound', `${capKw} ${suf} brand`, kw);
          }
        }
        for (const adj of nicheAdjs.slice(0, 2)) {
          if (adj !== kw && adj.length + kw.length <= 13) {
            add(capitalize(adj) + capKw, 'compound', `${capitalize(adj)} ${kw} brand`, kw);
          }
        }
      }
    }

    // 2. BRANDABLE (only short 3-6 char niche nouns & clean overlap blends like Roastory, Brewly, Loomia)
    if (style === 'auto' || style === 'brandable') {
      const shortBases = [...usableSeeds.filter(w => w.length <= 6), ...nicheNouns.filter(w => w.length <= 6).slice(0, 8)];
      for (const word of shortBases) {
        for (const sufObj of shuffle(CLEAN_SUFFIXES).slice(0, 3)) {
          const made = smoothSuffixJoin(word, sufObj);
          if (made) add(made, 'brandable', sufObj.tag, word);
        }
      }
      const blendPoolA = [...nicheNouns.slice(0, 10), ...nicheAdjs.slice(0, 8)];
      const blendPoolB = [...nicheNouns.slice(0, 10), ...nicheSufs.slice(0, 8)];
      for (const a of blendPoolA) {
        for (const b of blendPoolB) {
          const blended = smartBlend(a, b);
          if (blended && blended.length >= 5 && blended.length <= 11) {
            add(capitalize(blended), 'brandable', `Blend of ${a} + ${b}`, a);
          }
        }
      }
    }

    // 3. SHORT PHRASES (2-word editorial brands like Slow Pour, Raw Cut, Loud Signal, Peak Form)
    if (style === 'auto' || style === 'short-phrase') {
      for (let i = 0; i < Math.min(8, nicheAdjs.length); i++) {
        const adj = nicheAdjs[(i + 2) % nicheAdjs.length];
        const noun = nicheNouns[(i + 1) % nicheNouns.length];
        if (adj && noun && adj !== noun) {
          add(titleCase(`${adj} ${noun}`), 'short-phrase', context.tagline, noun);
        }
      }
      for (const kw of usableSeeds.slice(0, 2)) {
        const suf = nicheSufs[0];
        if (suf && suf !== kw) add(titleCase(`${kw} ${suf}`), 'short-phrase', context.tagline, kw);
      }
    }

    // 4. ALTERNATE SPELLING (crisp tweaks on short niche nouns only)
    if (style === 'auto' || style === 'alternate') {
      const altBases = [...usableSeeds.filter(w => w.length >= 4 && w.length <= 7), ...nicheNouns.filter(w => w.length >= 4 && w.length <= 7).slice(0, 5)];
      for (const w of altBases) {
        const variants = [
          w.replace(/er$/, 'r'),
          w.replace(/or$/, 'r'),
          w.replace(/c(?=[aou])/, 'k'),
          w.replace(/ck/, 'k'),
          w.replace(/i(?=[a-z]{2})/, 'y')
        ];
        for (const v of variants) {
          if (v !== w && v.length >= 4 && v.length <= 8) {
            add(capitalize(v), 'alternate', 'Modern alternate spelling', w);
          }
        }
      }
    }

    // 5. REAL WORDS (niche-curated evocative single words)
    if (style === 'auto' || style === 'real-words') {
      for (const noun of nicheNouns.slice(0, 8)) {
        add(capitalize(noun), 'real-words', 'Minimal single-word brand', noun);
      }
    }

    // 6. NON-ENGLISH / LATIN-INSPIRED (only when explicitly selected or high randomness)
    if (style === 'non-english' || (style === 'auto' && randomness === 'high')) {
      const roots = ['kasa', 'luma', 'vera', 'sora', 'velo', 'nexo', 'solis', 'alba', 'puro', 'mira', 'terra', 'viva'];
      for (const r of shuffle(roots).slice(0, 6)) {
        add(capitalize(r), 'non-english', 'Short international brandable', r);
      }
    }

    return candidates;
  }

  function matchesLength(name, lengthPref) {
    const len = name.replace(/\s+/g, '').length;
    if (lengthPref === 'short') return len >= 4 && len <= 7;
    if (lengthPref === 'medium') return len >= 6 && len <= 11;
    if (lengthPref === 'long') return len >= 10 && len <= 20;
    return len >= 4 && len <= 20;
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
      tagline: item.tagline || '',
      score: item.score || 80,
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
    const descWords = cleanWords(description).slice(0, 5);
    const seeds = [...new Set([...kwWords, ...descWords])];
    if (seeds.length === 0) seeds.push('craft', 'studio');

    const context = detectContext(seeds);
    const rawPool = buildCandidates(seeds, context, style, randomness);

    const excluded = new Set(excludeNames.map(n => toInstagramHandle(n)));
    const seen = new Set();
    const scored = [];

    for (const item of rawPool) {
      const handle = toInstagramHandle(item.name);
      if (!handle || handle.length < 4 || seen.has(handle) || excluded.has(handle)) continue;
      if (!matchesLength(item.name, length)) continue;
      const score = scoreBrandName(item.name, seeds, context);
      if (score < 62) continue; // Reject low-quality / unpronounceable names
      seen.add(handle);
      // Slight jitter scaled by randomness so "Generate More" stays fresh while keeping quality high
      const jitter = randomness === 'high' ? Math.random() * 14 : randomness === 'medium' ? Math.random() * 8 : Math.random() * 3;
      scored.push({ ...item, score, rank: score + jitter });
    }

    scored.sort((a, b) => b.rank - a.rank);

    // Ensure both style diversity AND root diversity (max 2 names sharing the same root word)
    const picked = [];
    const styleCounts = {};
    const rootCounts = {};
    for (const item of scored) {
      const sc = styleCounts[item.style] || 0;
      const rc = rootCounts[item.rootKey] || 0;
      if (style === 'auto' && sc >= Math.ceil(count / 2.5)) continue;
      if (rc >= 2) continue;
      styleCounts[item.style] = sc + 1;
      rootCounts[item.rootKey] = rc + 1;
      picked.push(attachVisualCard(item, kwWords));
      if (picked.length >= count) break;
    }

    if (picked.length < count) {
      const pickedHandles = new Set(picked.map(p => p.instagramHandle));
      for (const item of scored) {
        const h = toInstagramHandle(item.name);
        if (pickedHandles.has(h)) continue;
        pickedHandles.add(h);
        picked.push(attachVisualCard(item, kwWords));
        if (picked.length >= count) break;
      }
    }

    return picked;
  }

  return {
    generateNames,
    generateAlternativeHandles,
    toInstagramHandle,
    attachVisualCard
  };
});
