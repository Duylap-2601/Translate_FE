import { beforeAll, describe, expect, it, vi } from 'vitest';

// The content script is a classic (non-module) script with top-level side
// effects, so we install the minimal `chrome` surface it touches, import it,
// then drive its `LF_FETCH_YT_CAPTION` handler directly.
let listener = null;

beforeAll(async () => {
  globalThis.chrome = {
    runtime: {
      onMessage: {
        addListener: (fn) => {
          listener = fn;
        },
      },
      sendMessage: () => Promise.resolve(),
      getURL: (p) => `chrome-extension://test/${p}`,
    },
  };
  await import('./content-script.js');
});

function requestCaption(baseUrl, fetchImpl) {
  globalThis.fetch = fetchImpl;
  return new Promise((resolve) => {
    listener({ type: 'LF_FETCH_YT_CAPTION', baseUrl }, {}, resolve);
  });
}

describe('content-script fetchYtCaption', () => {
  it('requests the json3 caption format', async () => {
    const fetchImpl = vi.fn(() => Promise.resolve({ ok: true, text: () => Promise.resolve('{"events":[]}') }));
    const result = await requestCaption(
      'https://www.youtube.com/api/timedtext?v=abc123&lang=en',
      fetchImpl,
    );

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const sentUrl = new URL(fetchImpl.mock.calls[0][0]);
    expect(sentUrl.searchParams.get('fmt')).toBe('json3');
    expect(result).toEqual({ ok: true, text: '{"events":[]}' });
  });

  it('reports a miss for a 200 non-JSON (srv3 XML) body', async () => {
    const fetchImpl = vi.fn(() =>
      Promise.resolve({
        ok: true,
        text: () => Promise.resolve('<?xml version="1.0" encoding="utf-8"?><transcript></transcript>'),
      }),
    );
    const result = await requestCaption(
      'https://www.youtube.com/api/timedtext?v=abc123&lang=en',
      fetchImpl,
    );
    expect(result).toEqual({ ok: false, error: 'not-json' });
  });

  it('rejects a body over the 3 MB cap', async () => {
    const fetchImpl = vi.fn(() =>
      Promise.resolve({ ok: true, text: () => Promise.resolve(`{${'x'.repeat(3 * 1024 * 1024)}`) }),
    );
    const result = await requestCaption(
      'https://www.youtube.com/api/timedtext?v=abc123&lang=en',
      fetchImpl,
    );
    expect(result).toEqual({ ok: false, error: 'too-large' });
  });
});
