import { describe, expect, it } from 'vitest';

import { validateMediaFile } from './videos.schemas';

describe('validateMediaFile', () => {
  it('uses the limit reported by the server', () => {
    const file = new File([new Uint8Array(2 * 1024 * 1024)], 'clip.mp4', {
      type: 'video/mp4',
    });

    expect(validateMediaFile(file, 1)).toMatch(/1 MB/);
    expect(validateMediaFile(file, 3)).toBeNull();
  });

  it('rejects a file with an unsupported extension before the size check', () => {
    const file = new File([new Uint8Array(8)], 'payload.exe');

    expect(validateMediaFile(file, 2048)).toMatch(/Unsupported file format/);
  });
});
