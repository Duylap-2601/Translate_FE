import { describe, expect, it } from 'vitest';
import { MAX_LAST_LINE_MS, parseLrc } from './lrc-parser.js';

describe('parseLrc', () => {
  it('expands a multi-timestamp chorus into one cue per timestamp', () => {
    const cues = parseLrc('[00:10.00][00:20.00]Chorus');
    expect(cues).toEqual([
      { startMs: 10000, endMs: 20000, text: 'Chorus' },
      { startMs: 20000, endMs: 26000, text: 'Chorus' },
    ]);
  });

  it('applies an integer [offset] to every timestamp', () => {
    const cues = parseLrc('[offset:+500]\n[00:10.00]A\n[00:20.00]B');
    expect(cues.map((c) => c.startMs)).toEqual([10500, 20500]);
    expect(cues[0].endMs).toBe(20500);
  });

  it('applies a decimal [offset] (rounded to ms)', () => {
    const cues = parseLrc('[offset:12.5]\n[00:10.00]A');
    expect(cues).toEqual([{ startMs: 10013, endMs: 16013, text: 'A' }]);
  });

  it('uses the first enhanced <mm:ss.xx> tag as the line start and strips the rest', () => {
    const cues = parseLrc('[00:05.00]<00:05.00>Hello <00:06.00>world');
    expect(cues).toEqual([
      { startMs: 5000, endMs: 11000, text: 'Hello world' },
    ]);
  });

  it('starts a line from an enhanced tag when no bracket timestamp exists', () => {
    const cues = parseLrc('<00:07.50>Only enhanced');
    expect(cues).toEqual([
      { startMs: 7500, endMs: 13500, text: 'Only enhanced' },
    ]);
  });

  it('closes the preceding line at an empty timestamp tag (BR-005)', () => {
    const cues = parseLrc('[00:10.00]Verse\n[00:15.00]\n[00:20.00]Next');
    expect(cues).toEqual([
      { startMs: 10000, endMs: 15000, text: 'Verse' },
      { startMs: 20000, endMs: 26000, text: 'Next' },
    ]);
  });

  it('caps the final line at startMs + 6000', () => {
    const cues = parseLrc('[00:10.00]Only line');
    expect(cues).toEqual([
      { startMs: 10000, endMs: 10000 + MAX_LAST_LINE_MS, text: 'Only line' },
    ]);
  });

  it('clamps endMs so cues never overlap the next start', () => {
    const cues = parseLrc('[00:20.00]A\n[00:20.00]B');
    expect(cues[0].endMs).toBeLessThanOrEqual(cues[1].startMs);
    expect(cues[0].endMs).toBe(20000);
  });

  it('sorts shuffled timestamps and ignores metadata tags', () => {
    const cues = parseLrc('[ar:Artist]\n[00:30.00]Later\n[00:10.00]Earlier');
    expect(cues.map((c) => c.text)).toEqual(['Earlier', 'Later']);
    expect(cues[0].startMs).toBe(10000);
  });

  it('returns [] for empty or non-string input', () => {
    expect(parseLrc('')).toEqual([]);
    expect(parseLrc(null)).toEqual([]);
    expect(parseLrc('[ar:Only tags]')).toEqual([]);
  });
});
