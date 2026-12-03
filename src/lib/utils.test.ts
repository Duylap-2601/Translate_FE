import { describe, expect, it } from 'vitest';
import { validateMediaFile } from '@/features/video-translator/videos.schemas';
import { formatCurrencyUsd, formatFileSize, formatTimestampMs } from './utils';

describe('formatTimestampMs', () => {
  it('formats mm:ss and hh:mm:ss timestamps cleanly', () => {
    expect(formatTimestampMs(0)).toBe('00:00');
    expect(formatTimestampMs(65_000)).toBe('01:05');
    expect(formatTimestampMs(3_661_000)).toBe('01:01:01');
  });
});

describe('formatFileSize', () => {
  it('formats bytes into human-readable units', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize('1048576')).toBe('1.0 MB');
    expect(formatFileSize(null)).toBe('—');
  });
});

describe('formatCurrencyUsd', () => {
  it('formats small USD amounts with 5 decimals', () => {
    expect(formatCurrencyUsd(0.00123)).toBe('$0.00123');
    expect(formatCurrencyUsd(1.25)).toBe('$1.2500');
  });
});

describe('validateMediaFile', () => {
  it('accepts valid video extensions and rejects unsupported formats', () => {
    const valid = new File(['abc'], 'demo.mp4', { type: 'video/mp4' });
    const invalid = new File(['abc'], 'notes.pdf', { type: 'application/pdf' });

    expect(validateMediaFile(valid)).toBeNull();
    expect(validateMediaFile(invalid)).toContain('Unsupported file format');
  });
});
