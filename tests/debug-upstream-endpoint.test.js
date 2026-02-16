import test from 'node:test';
import assert from 'node:assert/strict';
import app, { __internal } from '../src/index.js';

async function withServer(fn) {
  let server;
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve(server));
  });

  try {
    const { port } = server.address();
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

async function withEnv(overrides, fn) {
  const previous = {};

  for (const [key, value] of Object.entries(overrides)) {
    previous[key] = process.env[key];
    if (value === undefined || value === null) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  try {
    await fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

test('debug endpoint returns 401 when token is missing', async () => {
  await withEnv({ DEBUG_TOKEN: 'debug-secret' }, async () => {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/debug/upstream/tt14186672?season=1&refresh=0`);
      assert.equal(response.status, 401);

      const body = await response.json();
      assert.equal(body.error, 'Unauthorized');
    });
  });
});

test('debug endpoint returns 404 when DEBUG_TOKEN is not configured', async () => {
  await withEnv({ DEBUG_TOKEN: undefined }, async () => {
    await withServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/debug/upstream/tt14186672?season=1&refresh=0`);
      assert.equal(response.status, 404);

      const body = await response.json();
      assert.equal(body.error, 'Not found');
    });
  });
});

test('debug endpoint returns diagnostics with valid token', async () => {
  await withEnv({ DEBUG_TOKEN: 'debug-secret' }, async () => {
    const originalProbe = __internal.scraper.probeUpstream;
    const originalGetDiagnostics = __internal.scraper.getUpstreamDiagnostics;

    let probeCalled = false;

    __internal.scraper.probeUpstream = async (imdbId, season) => {
      probeCalled = imdbId === 'tt14186672' && season === 1;
      return {
        selectedBase: 'https://fallback.example',
      };
    };

    __internal.scraper.getUpstreamDiagnostics = (imdbId, season) => {
      assert.equal(imdbId, 'tt14186672');
      assert.equal(season, 1);
      return {
        candidateBases: ['https://blocked.example', 'https://fallback.example'],
        attempts: [
          { base: 'https://blocked.example', classification: 'non_json_or_challenge' },
          { base: 'https://fallback.example', classification: 'valid_json_with_hits' },
        ],
        selectedBase: 'https://fallback.example',
        finalReason: 'search_hits_found',
      };
    };

    try {
      await withServer(async (baseUrl) => {
        const response = await fetch(`${baseUrl}/debug/upstream/tt14186672?season=1`, {
          headers: {
            'x-debug-token': 'debug-secret',
          },
        });

        assert.equal(response.status, 200);
        const body = await response.json();

        assert.equal(body.imdbId, 'tt14186672');
        assert.equal(body.season, 1);
        assert.equal(body.refreshed, true);
        assert.ok(body.diagnostics);
        assert.equal(body.diagnostics.selectedBase, 'https://fallback.example');
        assert.equal(probeCalled, true);
      });
    } finally {
      __internal.scraper.probeUpstream = originalProbe;
      __internal.scraper.getUpstreamDiagnostics = originalGetDiagnostics;
    }
  });
});
