/**
 * Pure LRC (`.lrc`) parser — no `chrome.*` and no DOM.
 *
 * Handles the shapes found in LRCLIB `syncedLyrics`:
 *  - multi-timestamp lines (`[00:12.34][00:45.67]Chorus`)
 *  - `[offset:±ms]` (integer or decimal; positive shifts every timestamp later)
 *  - enhanced word-level tags (`<00:12.34>`) — stripped from text, used as a
 *    fallback start when a line carries no bracket timestamp
 *  - empty timestamp tags (`[00:18.00]`) that close the preceding line during an
 *    instrumental break (BR-005)
 *
 * Output is sorted by `startMs` with overlaps clamped, so the renderer can pick
 * a single active cue per `video.currentTime`. The final line is capped at
 * `startMs + 6000` when no end boundary follows it (BR-005).
 */

/** Maximum lifetime of the last, open-ended line (matches the overlay hold). */
export const MAX_LAST_LINE_MS = 6000;

const TIMESTAMP_RE = /\[(\d{1,3}):(\d{1,2}(?:\.\d{1,3})?)\]/g;
const ENHANCED_RE = /<(\d{1,3}):(\d{1,2}(?:\.\d{1,3})?)>/g;
const METADATA_TAG_RE = /\[[a-zA-Z]+:[^\]]*\]/g;
const OFFSET_RE = /\[offset:\s*([+-]?\d+(?:\.\d+)?)\s*\]/i;

function tagTimeToMs(minutes, seconds) {
  const secondsValue = Number.parseFloat(seconds);
  if (!Number.isFinite(secondsValue)) return null;
  return Math.round(Number.parseInt(minutes, 10) * 60000 + secondsValue * 1000);
}

/**
 * Parse an LRC document into timestamped cues.
 * @param {string} raw
 * @returns {Array<{ startMs: number, endMs: number, text: string }>}
 */
export function parseLrc(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return [];

  const offsetMatch = raw.match(OFFSET_RE);
  const offsetMs = offsetMatch ? Math.round(Number.parseFloat(offsetMatch[1])) || 0 : 0;

  const starts = [];
  const boundaries = [];

  for (const rawLine of raw.split(/\r?\n/)) {
    const lineStarts = [];
    let match;
    TIMESTAMP_RE.lastIndex = 0;
    while ((match = TIMESTAMP_RE.exec(rawLine)) !== null) {
      const ms = tagTimeToMs(match[1], match[2]);
      if (ms !== null) lineStarts.push(ms);
    }
    if (lineStarts.length === 0) {
      // Enhanced tags are word-level timings; without a bracket timestamp the
      // first one marks the line start.
      ENHANCED_RE.lastIndex = 0;
      const enhanced = ENHANCED_RE.exec(rawLine);
      if (enhanced) {
        const ms = tagTimeToMs(enhanced[1], enhanced[2]);
        if (ms !== null) lineStarts.push(ms);
      }
    }

    const text = rawLine
      .replace(TIMESTAMP_RE, '')
      .replace(ENHANCED_RE, '')
      .replace(METADATA_TAG_RE, '')
      .replace(/\s+/g, ' ')
      .trim();

    for (const startMs of lineStarts) {
      if (text) starts.push({ startMs: startMs + offsetMs, text });
      else boundaries.push(startMs + offsetMs);
    }
  }

  if (starts.length === 0) return [];

  starts.sort((a, b) => a.startMs - b.startMs);
  boundaries.sort((a, b) => a - b);

  const cues = [];
  for (let i = 0; i < starts.length; i += 1) {
    const cue = starts[i];
    const nextStart = i + 1 < starts.length ? starts[i + 1].startMs : cue.startMs + MAX_LAST_LINE_MS;

    let endMs = nextStart;
    // The earliest empty tag inside this line's window closes it early.
    const boundary = firstGreater(boundaries, cue.startMs);
    if (boundary !== null && boundary < endMs) endMs = boundary;
    if (endMs < cue.startMs) endMs = cue.startMs;

    cues.push({ startMs: cue.startMs, endMs, text: cue.text });
  }
  return cues;
}

function firstGreater(sorted, value) {
  let lo = 0;
  let hi = sorted.length - 1;
  let answer = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] > value) {
      answer = sorted[mid];
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return answer;
}

export default parseLrc;
