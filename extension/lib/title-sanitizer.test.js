import { describe, expect, it } from 'vitest';
import {
  normalizeText,
  sanitizeTitle,
  tokenOverlapScore,
  tokenize,
  unwrapCjkQuotes,
  withinDurationTolerance,
} from './title-sanitizer.js';

describe('sanitizeTitle', () => {
  it('strips [Vietsub + Pinyin + Lyrics] and (Official M/V) metadata groups', () => {
    const result = sanitizeTitle(
      'Biển Đảo - Em [Vietsub + Pinyin + Lyrics] (Official M/V)',
    );
    expect(result.artist).toBe('Biển Đảo');
    expect(result.title).toBe('Em');
  });

  it('keeps a group that is not pure metadata', () => {
    const result = sanitizeTitle('Song (feat. Guest)');
    expect(result.title).toBe('Song (feat. Guest)');
  });

  it('strips multi-word metadata groups like (Official Music Video)', () => {
    const result = sanitizeTitle('Artist - Song (Official Music Video)');
    expect(result.artist).toBe('Artist');
    expect(result.title).toBe('Song');
  });

  it('unwraps wrapping CJK quotes', () => {
    expect(sanitizeTitle('「晴天」').title).toBe('晴天');
    expect(sanitizeTitle('《夜曲》').title).toBe('夜曲');
  });

  it('normalizes full-width characters and whitespace', () => {
    expect(sanitizeTitle('  ＡＢＣ   ＤＥＦ  ').title).toBe('ABC DEF');
  });

  it('falls back to the author when the title has no separator', () => {
    const result = sanitizeTitle('晴天', '周杰倫 - Topic');
    expect(result.title).toBe('晴天');
    expect(result.artist).toBe('周杰倫');
  });

  it('splits "Artist - Title" and derives tokens', () => {
    const result = sanitizeTitle('周杰倫 - 晴天');
    expect(result.artist).toBe('周杰倫');
    expect(result.title).toBe('晴天');
    expect(result.tokens).toEqual(expect.arrayContaining(['周', '杰', '倫', '晴', '天']));
  });

  it('rhymes the token set with case and width normalized', () => {
    const a = sanitizeTitle('Hello World');
    const b = sanitizeTitle('ｈｅｌｌｏ   ｗｏｒｌｄ');
    expect(b.tokens).toEqual(a.tokens);
  });
});

describe('normalizeText / unwrapCjkQuotes / tokenize', () => {
  it('collapses whitespace and full-width forms', () => {
    expect(normalizeText('　a　　b　')).toBe('a b');
  });

  it('unwraps only the outermost matching quotes', () => {
    expect(unwrapCjkQuotes('「a「b」」')).toBe('a「b」');
    expect(unwrapCjkQuotes('no quotes')).toBe('no quotes');
  });

  it('splits CJK into single tokens and keeps latin words whole', () => {
    expect(tokenize('Hello 世界')).toEqual(['hello', '世', '界']);
  });
});

describe('withinDurationTolerance (BR-004 ±5 s)', () => {
  it('accepts a delta within 5 s and rejects beyond it', () => {
    expect(withinDurationTolerance(200, 204)).toBe(true);
    expect(withinDurationTolerance(200, 205)).toBe(true);
    expect(withinDurationTolerance(200, 206)).toBe(false);
    expect(withinDurationTolerance(200, 190)).toBe(false);
  });

  it('rejects non-finite durations', () => {
    expect(withinDurationTolerance(200, Number.NaN)).toBe(false);
    expect(withinDurationTolerance(undefined, 200)).toBe(false);
  });

  it('honours a custom tolerance', () => {
    expect(withinDurationTolerance(200, 210, 10)).toBe(true);
  });
});

describe('tokenOverlapScore', () => {
  it('measures the fraction of query tokens present in the candidate', () => {
    expect(tokenOverlapScore(['hello', 'world'], ['hello', 'there'])).toBe(0.5);
    expect(tokenOverlapScore(['hello'], ['hello', 'world'])).toBe(1);
  });

  it('returns 0 when either side has no tokens', () => {
    expect(tokenOverlapScore([], ['a'])).toBe(0);
    expect(tokenOverlapScore(['a'], [])).toBe(0);
  });
});
