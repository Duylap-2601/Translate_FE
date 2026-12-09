import { describe, expect, it } from 'vitest';
import {
  isAcceptableAsrCues,
  parseJson3,
  selectCaptionTrack,
  shouldSkipLlm,
} from './yt-captions.js';

const asrTrack = (baseUrl = 'https://www.youtube.com/api/timedtext?x=asr') => ({
  baseUrl,
  kind: 'asr',
  languageCode: 'en',
});
const manualTrack = (baseUrl = 'https://www.youtube.com/api/timedtext?x=manual') => ({
  baseUrl,
  kind: '',
  languageCode: 'vi',
});

describe('selectCaptionTrack (BR-006 / D-005)', () => {
  it('always prefers manual CC (kind !== asr), even in music mode', () => {
    const manual = manualTrack();
    const result = selectCaptionTrack({
      captionTracks: [asrTrack(), manual],
      mode: 'music',
      category: 'Music',
    });
    expect(result.track).toBe(manual);
    expect(result.kind).toBe('manual');
    expect(result.deferToLyrics).toBe(false);
    expect(result.asrFallback).toBeNull();
  });

  it('skips asr entirely in music mode and defers to lyrics', () => {
    const result = selectCaptionTrack({ captionTracks: [asrTrack()], mode: 'music' });
    expect(result.track).toBeNull();
    expect(result.deferToLyrics).toBe(true);
    expect(result.asrFallback).toBeNull();
  });

  it('defers to lyrics on a Music-category auto video but keeps asr as fallback', () => {
    const asr = asrTrack();
    const result = selectCaptionTrack({
      captionTracks: [asr],
      mode: 'auto',
      category: 'Music',
    });
    expect(result.track).toBeNull();
    expect(result.deferToLyrics).toBe(true);
    expect(result.asrFallback).toBe(asr);
  });

  it('uses asr directly in auto mode on a non-Music video', () => {
    const asr = asrTrack();
    const result = selectCaptionTrack({
      captionTracks: [asr],
      mode: 'auto',
      category: 'Education',
    });
    expect(result.track).toBe(asr);
    expect(result.deferToLyrics).toBe(false);
  });

  it('uses asr directly in speech mode', () => {
    const asr = asrTrack();
    const result = selectCaptionTrack({ captionTracks: [asr], mode: 'speech' });
    expect(result.track).toBe(asr);
    expect(result.deferToLyrics).toBe(false);
  });

  it('defers to lyrics when no usable track exists', () => {
    const result = selectCaptionTrack({ captionTracks: [], mode: 'auto' });
    expect(result.track).toBeNull();
    expect(result.kind).toBeNull();
    expect(result.deferToLyrics).toBe(true);
  });

  it('ignores tracks without a baseUrl', () => {
    const result = selectCaptionTrack({
      captionTracks: [{ kind: '' }, { kind: 'asr' }],
      mode: 'speech',
    });
    expect(result.track).toBeNull();
    expect(result.deferToLyrics).toBe(true);
  });
});

describe('parseJson3', () => {
  it('parses events into cues and clamps overlaps to the next start', () => {
    const cues = parseJson3({
      events: [
        { tStartMs: 0, dDurationMs: 5000, segs: [{ utf8: 'Hello' }] },
        { tStartMs: 3000, dDurationMs: 1000, segs: [{ utf8: 'world' }] },
      ],
    });
    expect(cues).toEqual([
      { startMs: 0, endMs: 3000, text: 'Hello' },
      { startMs: 3000, endMs: 4000, text: 'world' },
    ]);
  });

  it('joins segments and caps the final open cue at startMs + 6000', () => {
    const cues = parseJson3({
      events: [{ tStartMs: 1000, segs: [{ utf8: 'foo' }, { utf8: '\nbar' }] }],
    });
    expect(cues).toEqual([{ startMs: 1000, endMs: 7000, text: 'foo bar' }]);
  });

  it('skips events without segments or with blank text', () => {
    const cues = parseJson3({
      events: [
        { tStartMs: 0, dDurationMs: 1000 },
        { tStartMs: 1000, dDurationMs: 1000, segs: [{ utf8: '   ' }] },
        { tStartMs: 2000, dDurationMs: 1000, segs: [{ utf8: 'real' }] },
      ],
    });
    expect(cues).toEqual([{ startMs: 2000, endMs: 3000, text: 'real' }]);
  });

  it('accepts a raw JSON string and tolerates invalid input', () => {
    expect(parseJson3('{"events":[{"tStartMs":0,"dDurationMs":1000,"segs":[{"utf8":"a"}]}]}')).toEqual([
      { startMs: 0, endMs: 1000, text: 'a' },
    ]);
    expect(parseJson3('{not json')).toEqual([]);
    expect(parseJson3(null)).toEqual([]);
  });
});

describe('isAcceptableAsrCues (BR-006 quality gate)', () => {
  const cue = (text) => ({ startMs: 0, endMs: 1, text });

  it('rejects fewer than three usable cues', () => {
    expect(isAcceptableAsrCues([cue('a'), cue('b')])).toBe(false);
    expect(isAcceptableAsrCues([])).toBe(false);
  });

  it('rejects when [Music]/lyric placeholders are >= 50%', () => {
    expect(
      isAcceptableAsrCues([cue('a'), cue('b'), cue('[Music]'), cue('♪♪♪')]),
    ).toBe(false);
  });

  it('accepts a track that is mostly usable', () => {
    expect(
      isAcceptableAsrCues([cue('a'), cue('b'), cue('c'), cue('[Music]')]),
    ).toBe(true);
  });

  it('treats a fully bracketed cue as a placeholder', () => {
    expect(isAcceptableAsrCues([cue('[Applause]'), cue('a'), cue('b')])).toBe(false);
  });
});

describe('shouldSkipLlm', () => {
  it('skips when track and target languages match', () => {
    expect(shouldSkipLlm('vi', 'vi')).toBe(true);
    expect(shouldSkipLlm('zh-Hans', 'zh')).toBe(true);
    expect(shouldSkipLlm('en', 'en-US')).toBe(true);
  });

  it('does not skip across different languages', () => {
    expect(shouldSkipLlm('en', 'vi')).toBe(false);
    expect(shouldSkipLlm('', 'vi')).toBe(false);
    expect(shouldSkipLlm('zh-Hant', 'zh-Hans')).toBe(false);
  });
});
