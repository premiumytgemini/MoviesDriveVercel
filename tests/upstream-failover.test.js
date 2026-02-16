import test from 'node:test';
import assert from 'node:assert/strict';
import MoviesDriveScraper from '../src/scrapers/moviesdrive.js';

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

test('search failover: first base non-JSON, second base success', async () => {
  await withEnv(
    {
      MOVIESDRIVE_API: 'https://primary.example',
      MOVIESDRIVE_API_FALLBACKS: 'https://fallback.example',
      API_CONFIG_URL: '',
    },
    async () => {
      const scraper = new MoviesDriveScraper();

      scraper.http.get = async (url) => {
        if (url === 'https://primary.example/searchapi.php?q=tt0000001') {
          return {
            text: '<html><body>Just a moment...</body></html>',
            status: 503,
            headers: { 'content-type': 'text/html' },
          };
        }

        if (url === 'https://fallback.example/searchapi.php?q=tt0000001') {
          return {
            text: JSON.stringify({
              hits: [
                {
                  document: {
                    imdb_id: 'tt0000001',
                    permalink: '/movie-ok/',
                  },
                },
              ],
            }),
            status: 200,
            headers: { 'content-type': 'application/json' },
          };
        }

        if (url === 'https://fallback.example/movie-ok/') {
          return {
            text: '<html><body><h1>OK</h1></body></html>',
            status: 200,
            headers: { 'content-type': 'text/html' },
          };
        }

        throw new Error(`Unexpected URL: ${url}`);
      };

      const result = await scraper.searchAndGetDocument('tt0000001');
      assert.ok(result);
      assert.equal(result.document.permalink, '/movie-ok/');

      const diagnostics = scraper.getUpstreamDiagnostics('tt0000001');
      assert.ok(diagnostics);
      assert.equal(diagnostics.selectedBase, 'https://fallback.example');
      assert.equal(diagnostics.attempts.length, 2);
      assert.equal(diagnostics.attempts[0].classification, 'non_json_or_challenge');
      assert.equal(diagnostics.attempts[1].classification, 'valid_json_with_hits');
    },
  );
});

test('search failover: first base no hits, second base success', async () => {
  await withEnv(
    {
      MOVIESDRIVE_API: 'https://primary.example',
      MOVIESDRIVE_API_FALLBACKS: 'https://fallback.example',
      API_CONFIG_URL: '',
    },
    async () => {
      const scraper = new MoviesDriveScraper();

      scraper.http.get = async (url) => {
        if (url === 'https://primary.example/searchapi.php?q=tt0000002') {
          return {
            text: JSON.stringify({ hits: [] }),
            status: 200,
            headers: { 'content-type': 'application/json' },
          };
        }

        if (url === 'https://fallback.example/searchapi.php?q=tt0000002') {
          return {
            text: JSON.stringify({
              hits: [
                {
                  document: {
                    imdb_id: 'tt0000002',
                    permalink: '/series-ok/',
                  },
                },
              ],
            }),
            status: 200,
            headers: { 'content-type': 'application/json' },
          };
        }

        if (url === 'https://fallback.example/series-ok/') {
          return {
            text: '<html><body><h1>Series</h1></body></html>',
            status: 200,
            headers: { 'content-type': 'text/html' },
          };
        }

        throw new Error(`Unexpected URL: ${url}`);
      };

      const result = await scraper.searchAndGetDocument('tt0000002');
      assert.ok(result);
      assert.equal(result.document.permalink, '/series-ok/');

      const diagnostics = scraper.getUpstreamDiagnostics('tt0000002');
      assert.ok(diagnostics);
      assert.equal(diagnostics.selectedBase, 'https://fallback.example');
      assert.equal(diagnostics.attempts.length, 2);
      assert.equal(diagnostics.attempts[0].classification, 'valid_json_no_hits');
      assert.equal(diagnostics.attempts[1].classification, 'valid_json_with_hits');
    },
  );
});

test('search failover: all bases fail and diagnostics are captured', async () => {
  await withEnv(
    {
      MOVIESDRIVE_API: 'https://primary.example',
      MOVIESDRIVE_API_FALLBACKS: 'https://fallback.example',
      API_CONFIG_URL: '',
    },
    async () => {
      const scraper = new MoviesDriveScraper();

      scraper.http.get = async (url) => {
        if (url === 'https://primary.example/searchapi.php?q=tt0000003') {
          throw new Error('connect ETIMEDOUT primary.example');
        }

        if (url === 'https://fallback.example/searchapi.php?q=tt0000003') {
          return {
            text: '<html><body>Access denied</body></html>',
            status: 403,
            headers: { 'content-type': 'text/html' },
          };
        }

        throw new Error(`Unexpected URL: ${url}`);
      };

      const result = await scraper.searchAndGetDocument('tt0000003');
      assert.equal(result, null);

      const diagnostics = scraper.getUpstreamDiagnostics('tt0000003');
      assert.ok(diagnostics);
      assert.equal(diagnostics.selectedBase, null);
      assert.equal(diagnostics.attempts.length, 2);
      assert.equal(diagnostics.attempts[0].classification, 'transport_error');
      assert.equal(diagnostics.attempts[1].classification, 'non_json_or_challenge');
      assert.equal(diagnostics.finalReason, 'no_usable_search_response');
      assert.ok(diagnostics.firstFailureReason);
    },
  );
});
