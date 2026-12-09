/**
 * Pure YouTube caption helpers — no `chrome.*`, no DOM.
 *
 * - `selectCaptionTrack` implements the BR-006 / D-005 track matrix: manual CC
 *   (`kind !== 'asr'`) is always eligible, `music` mode skips auto-generated
 *   `asr` entirely, and `auto` on a Music-category video defers to Tier 2
 *   LRCLIB first while keeping the `asr` track as a gated fallback.
 * - `parseJson3` turns a `timedtext?fmt=json3` payload into sorted cues with
 *   clamped overlaps.
 * - `isAcceptableAsrCues` rejects `asr` tracks dominated by `[Music]` / `[♪]`
 *   placeholders or carrying fewer than three usable cues.
 * - `shouldSkipLlm` reports when a track's language already matches the target
 *   language, so translation can be skipped.
 */

/** Maximum lifetime of the last, open-ended cue (mirrors the LRC parser). */
export const MAX_LAST_CUE_MS = 6000;

const PLACEHOLDER_ONLY_RE = /^\s*[♪♫♬\u266a-\u266d\s.·•]+$/;
const BRACKET_ONLY_RE = /^\s*\[[^\]]*\]\s*$/;

function isPlaceholder(text) {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (!trimmed) return true;
  if (PLACEHOLDER_ONLY_RE.test(trimmed)) return true;
  return BRACKET_ONLY_RE.test(trimmed);
}

function normalizeLang(value) {
  return typeof value === 'string' ? value.trim().toLowerCase().replace(/_/g, '-') : '';
}

/**
 * Choose a caption track for the requested mode/category.
 * @param {object} input
 * @param {Array<{ baseUrl?: string, kind?: string, languageCode?: string, vssId?: string, name?: object }>} [input.captionTracks]
 * @param {'auto'|'speech'|'music'} [input.mode]
 * @param {string} [input.category] player microformat category (e.g. `'Music'`)
 * @returns {{ track: object|null, kind: 'manual'|'asr'|null, deferToLyrics: boolean, asrFallback: object|null }}
 */
export function selectCaptionTrack({ captionTracks, mode = 'auto', category } = {}) {
  const tracks = (Array.isArray(captionTracks) ? captionTracks : []).filter(
    (track) => track && track.baseUrl,
  );

  // Manual CC (kind !== 'asr') is always eligible — BR-006.
  const manual = tracks.find((track) => track.kind !== 'asr');
  if (manual) {
    return { track: manual, kind: 'manual', deferToLyrics: false, asrFallback: null };
  }

  const asr = tracks.find((track) => track.kind === 'asr') || null;

  // Music mode never uses garbled singing ASR.
  if (mode === 'music') {
    return { track: null, kind: null, deferToLyrics: true, asrFallback: null };
  }

  // Auto on Music-category videos prefers Tier 2 LRCLIB, keeping the asr track
  // as a quality-gated fallback (D-005).
  if (mode === 'auto' && category === 'Music' && asr) {
    return { track: null, kind: 'asr', deferToLyrics: true, asrFallback: asr };
  }

  if (asr) {
    return { track: asr, kind: 'asr', deferToLyrics: false, asrFallback: null };
  }

  return { track: null, kind: null, deferToLyrics: true, asrFallback: null };
}

/**
 * Parse a YouTube `json3` caption payload into cues with clamped overlaps.
 * @param {object|string} json parsed payload or raw JSON string
 * @returns {Array<{ startMs: number, endMs: number, text: string }>}
 */
export function parseJson3(json) {
  let payload = json;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      return [];
    }
  }
  const events = payload && Array.isArray(payload.events) ? payload.events : [];

  const cues = [];
  for (const event of events) {
    if (!event || typeof event.tStartMs !== 'number' || !Array.isArray(event.segs)) continue;
    const text = event.segs
      .map((seg) => (seg && typeof seg.utf8 === 'string' ? seg.utf8 : ''))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    const startMs = event.tStartMs;
    const declared =
      typeof event.dDurationMs === 'number' && event.dDurationMs > 0
        ? startMs + event.dDurationMs
        : null;
    cues.push({ startMs, endMs: declared, text });
  }

  cues.sort((a, b) => a.startMs - b.startMs);

  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    const nextStart =
      i + 1 < cues.length ? cues[i + 1].startMs : cue.startMs + MAX_LAST_CUE_MS;
    let endMs = cue.endMs === null ? nextStart : Math.min(cue.endMs, nextStart);
    if (endMs < cue.startMs) endMs = cue.startMs;
    cue.endMs = endMs;
  }
  return cues;
}

/**
 * BR-006 ASR quality gate: reject a track dominated by `[Music]` / `[♪]`
 * placeholders (>= 50%) or carrying fewer than three usable cues.
 * @param {Array<{ text?: string }>} cues
 */
export function isAcceptableAsrCues(cues) {
  if (!Array.isArray(cues) || cues.length === 0) return false;
  const usable = cues.filter((cue) => !isPlaceholder(cue?.text));
  if (usable.length < 3) return false;
  const placeholderRatio = (cues.length - usable.length) / cues.length;
  return placeholderRatio < 0.5;
}

/**
 * Whether translation can be skipped because the caption track already carries
 * the target language (exact match, or same primary subtag: `zh` ~ `zh-Hans`).
 * @param {string} trackLang
 * @param {string} targetLanguage
 */
export function shouldSkipLlm(trackLang, targetLanguage) {
  const track = normalizeLang(trackLang);
  const target = normalizeLang(targetLanguage);
  if (!track || !target) return false;
  if (track === target) return true;
  return track.startsWith(`${target}-`) || target.startsWith(`${track}-`);
}

export { isPlaceholder };
export default selectCaptionTrack;
