/**
 * Pure YouTube-title sanitizer and LRCLIB match helpers — no `chrome.*`, no DOM.
 *
 * YouTube music titles are noisy (`Artist - Song [Vietsub + Pinyin + Lyrics]
 * (Official M/V)`). To query LRCLIB we strip bracketed metadata groups, unwrap
 * CJK/curly quotes, normalize Unicode width and whitespace, then split
 * `Artist - Title`. The duration gate and token-overlap scoring are exported as
 * pure helpers so the service worker can rank LRCLIB candidates (BR-004).
 */

const FULL_WIDTH_OFFSET = 0xfee0;

const NOISE_TOKENS = new Set([
  'vietsub',
  'viet sub',
  'phien am',
  'pinyin',
  'lyrics',
  'lyric',
  'lyric video',
  'karaoke',
  'official',
  'music video',
  'video',
  'audio',
  'mv',
  'm/v',
  'hd',
  '4k',
  '8k',
  '1080p',
  '720p',
  'engsub',
  'eng sub',
  'sub',
  'subs',
  'subtitle',
  'subtitles',
  'romanized',
  'romaji',
  'kanji',
  'hanzi',
  'color coded',
  'color-coded',
  'av',
  'ver',
  'version',
]);

const QUOTE_PAIRS = [
  ['「', '」'],
  ['『', '』'],
  ['《', '》'],
  ['〈', '〉'],
  ['【', '】'],
  ['“', '”'],
  ['‘', '’'],
  ['"', '"'],
  ["'", "'"],
];

const CJK_CHAR_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff66-\uff9f]/;
const LETTER_OR_DIGIT_RE = /[\p{L}\p{N}]/u;

/** Convert full-width forms to half-width and collapse whitespace. */
export function normalizeText(input) {
  if (typeof input !== 'string') return '';
  const halfWidth = input
    .replace(/[\uff01-\uff5e]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - FULL_WIDTH_OFFSET))
    .replace(/\u3000/g, ' ');
  return halfWidth.normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Strip paired CJK/curly quotation marks that wrap the whole string. */
export function unwrapCjkQuotes(input) {
  let out = typeof input === 'string' ? input.trim() : '';
  let changed = true;
  while (changed) {
    changed = false;
    for (const [open, close] of QUOTE_PAIRS) {
      if (out.length >= 2 && out.startsWith(open) && out.endsWith(close)) {
        out = out.slice(open.length, out.length - close.length).trim();
        changed = true;
        break;
      }
    }
  }
  return out;
}

/**
 * Split text into comparable tokens. CJK characters become single tokens (they
 * carry no spaces); latin/other letters and digits form word tokens.
 * @param {string} input
 * @returns {string[]}
 */
export function tokenize(input) {
  const text = normalizeText(input).toLowerCase();
  const tokens = [];
  let buffer = '';
  for (const ch of text) {
    if (CJK_CHAR_RE.test(ch)) {
      if (buffer) {
        tokens.push(buffer);
        buffer = '';
      }
      tokens.push(ch);
    } else if (LETTER_OR_DIGIT_RE.test(ch)) {
      buffer += ch;
    } else if (buffer) {
      tokens.push(buffer);
      buffer = '';
    }
  }
  if (buffer) tokens.push(buffer);
  return tokens;
}

function isNoiseGroup(content) {
  // Compare the whole normalized group against the table before tokenising:
  // multi-word entries like `music video` / `viet sub` would otherwise be split
  // into single tokens that can never match. Also strip those phrases out of
  // the group so `Official Music Video` (tokens: official + music video) is
  // recognised as pure metadata.
  const normalized = normalizeText(content).toLowerCase().replace(/\./g, ' ').trim();
  if (normalized === '' || NOISE_TOKENS.has(normalized)) return true;
  let rest = normalized;
  for (const entry of NOISE_TOKENS) {
    if (entry.includes(' ')) rest = rest.split(entry).join(' ');
  }
  const tokens = rest.split(/[\s+|,·•\-–—]+/).filter(Boolean);
  if (tokens.length === 0) return true;
  return tokens.every((token) => NOISE_TOKENS.has(token));
}

function stripNoiseGroups(input) {
  let out = input;
  const bracketPairs = [
    [/\[([^\]]*)\]/g, '[]'],
    [/\(([^)]*)\)/g, '()'],
    [/\{([^}]*)\}/g, '{}'],
    [/【([^】]*)】/g, '【】'],
  ];
  for (const [re] of bracketPairs) {
    out = out.replace(re, (full, content) => (isNoiseGroup(content) ? ' ' : full));
  }
  return normalizeText(out);
}

function cleanArtistName(input) {
  return normalizeText(input).replace(/\s*[-–—]\s*topic\s*$/i, '').trim();
}

function splitArtistTitle(text, fallbackArtist) {
  const parts = text.split(/\s+[-–—|｜]\s+|\s*[|｜]\s*/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const artist = cleanArtistName(parts[0]);
    const title = parts.slice(1).join(' - ').trim();
    if (artist && title && artist.toLowerCase() !== title.toLowerCase()) {
      return { artist, title };
    }
  }
  return { artist: cleanArtistName(fallbackArtist || ''), title: text.trim() };
}

/**
 * Derive `{ title, artist, tokens }` for an LRCLIB query from a raw YouTube
 * title (and optional channel/author name).
 * @param {string} rawTitle
 * @param {string} [author]
 */
export function sanitizeTitle(rawTitle, author) {
  const stripped = stripNoiseGroups(normalizeText(rawTitle));
  const unwrapped = unwrapCjkQuotes(stripped);
  const { artist, title } = splitArtistTitle(unwrapped, normalizeText(author));
  const cleanTitle = unwrapCjkQuotes(title);
  const cleanArtist = cleanArtistName(unwrapCjkQuotes(artist));
  return {
    title: cleanTitle,
    artist: cleanArtist,
    tokens: tokenize(`${cleanTitle} ${cleanArtist}`),
  };
}

/**
 * BR-004 duration gate: a candidate is only usable when its duration is within
 * ±`toleranceSec` of the video duration.
 * @param {number} videoDurationSec
 * @param {number} candidateDurationSec
 * @param {number} [toleranceSec]
 */
export function withinDurationTolerance(videoDurationSec, candidateDurationSec, toleranceSec = 5) {
  if (!Number.isFinite(videoDurationSec) || !Number.isFinite(candidateDurationSec)) return false;
  return Math.abs(videoDurationSec - candidateDurationSec) <= toleranceSec;
}

/**
 * BR-004 token overlap: fraction of the query tokens present in the candidate
 * (0 when either side has no tokens).
 * @param {string[]} queryTokens
 * @param {string[]} candidateTokens
 * @returns {number} 0..1
 */
export function tokenOverlapScore(queryTokens, candidateTokens) {
  const query = new Set(Array.isArray(queryTokens) ? queryTokens : []);
  if (query.size === 0) return 0;
  const candidate = new Set(Array.isArray(candidateTokens) ? candidateTokens : []);
  if (candidate.size === 0) return 0;
  let hits = 0;
  for (const token of query) {
    if (candidate.has(token)) hits += 1;
  }
  return hits / query.size;
}

export default sanitizeTitle;
