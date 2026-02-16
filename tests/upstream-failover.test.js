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

test('search failover: searchapi challenge, wp-json fallback succeeds', async () => {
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
            text: '<html><body>Blocked</body></html>',
            status: 403,
            headers: { 'content-type': 'text/html' },
          };
        }

        if (url.startsWith('https://primary.example/wp-json/wp/v2/posts?search=tt0000001')) {
          return {
            text: JSON.stringify([]),
            status: 200,
            headers: { 'content-type': 'application/json' },
          };
        }

        if (url.startsWith('https://fallback.example/wp-json/wp/v2/posts?search=tt0000001')) {
          return {
            text: JSON.stringify([
              {
                id: 11,
                link: 'https://fallback.example/movie-ok/',
                title: { rendered: 'Fallback&#8217;s Movie' },
                date: '2026-02-10T00:00:00',
              },
            ]),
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
      assert.match(result.document.post_title, /Fallback.?s Movie/);

      const diagnostics = scraper.getUpstreamDiagnostics('tt0000001');
      assert.ok(diagnostics);
      assert.equal(diagnostics.selectedBase, 'https://fallback.example');
      assert.equal(diagnostics.selectedClassification, 'wp_json_with_hits');
      assert.equal(diagnostics.selectedSearchStrategy, 'wp-json');
      assert.equal(diagnostics.attempts.length, 4);
      assert.equal(diagnostics.attempts[0].classification, 'non_json_or_challenge');
      assert.equal(diagnostics.attempts[1].classification, 'non_json_or_challenge');
      assert.equal(diagnostics.attempts[2].classification, 'wp_json_no_hits');
      assert.equal(diagnostics.attempts[3].classification, 'wp_json_with_hits');
    },
  );
});

test('search failover: searchapi no hits, wp-json fallback succeeds', async () => {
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
            text: JSON.stringify({ hits: [] }),
            status: 200,
            headers: { 'content-type': 'application/json' },
          };
        }

        if (url.startsWith('https://primary.example/wp-json/wp/v2/posts?search=tt0000002')) {
          return {
            text: JSON.stringify([
              {
                id: 22,
                link: 'https://primary.example/series-ok/',
                title: { rendered: 'Series (Season 1)' },
                date: '2026-02-11T00:00:00',
              },
            ]),
            status: 200,
            headers: { 'content-type': 'application/json' },
          };
        }

        if (url === 'https://primary.example/series-ok/') {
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
      assert.equal(diagnostics.selectedBase, 'https://primary.example');
      assert.equal(diagnostics.selectedClassification, 'wp_json_with_hits');
      assert.equal(diagnostics.selectedSearchStrategy, 'wp-json');
      assert.equal(diagnostics.attempts.length, 3);
      assert.equal(diagnostics.attempts[0].classification, 'valid_json_no_hits');
      assert.equal(diagnostics.attempts[1].classification, 'valid_json_no_hits');
      assert.equal(diagnostics.attempts[2].classification, 'wp_json_with_hits');
    },
  );
});

test('search failover: all stages fail and diagnostics are captured', async () => {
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

        if (url.startsWith('https://primary.example/wp-json/wp/v2/posts?search=tt0000003')) {
          throw new Error('connect ETIMEDOUT wp-json primary');
        }

        if (url.startsWith('https://fallback.example/wp-json/wp/v2/posts?search=tt0000003')) {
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
      assert.equal(diagnostics.selectedSearchStrategy, null);
      assert.equal(diagnostics.attempts.length, 4);
      assert.equal(diagnostics.attempts[0].classification, 'transport_error');
      assert.equal(diagnostics.attempts[1].classification, 'non_json_or_challenge');
      assert.equal(diagnostics.attempts[2].classification, 'wp_json_transport_error');
      assert.equal(diagnostics.attempts[3].classification, 'wp_json_non_json_or_challenge');
      assert.equal(diagnostics.finalReason, 'no_usable_search_response');
      assert.ok(diagnostics.firstFailureReason);
    },
  );
});

test('extractMovieStreams uses wp-json fallback permalink and keeps extraction flow intact', async () => {
  await withEnv(
    {
      MOVIESDRIVE_API: 'https://primary.example',
      MOVIESDRIVE_API_FALLBACKS: '',
      API_CONFIG_URL: '',
    },
    async () => {
      const scraper = new MoviesDriveScraper();

      scraper.http.get = async (url) => {
        if (url === 'https://primary.example/searchapi.php?q=tt0000004') {
          return {
            text: JSON.stringify({ hits: [] }),
            status: 200,
            headers: { 'content-type': 'application/json' },
          };
        }

        if (url.startsWith('https://primary.example/wp-json/wp/v2/posts?search=tt0000004')) {
          return {
            text: JSON.stringify([
              {
                id: 44,
                link: 'https://primary.example/fallback-movie/',
                title: { rendered: 'Fallback Movie (2026)' },
                date: '2026-02-12T00:00:00',
              },
            ]),
            status: 200,
            headers: { 'content-type': 'application/json' },
          };
        }

        if (url === 'https://primary.example/fallback-movie/') {
          return {
            text: `
              <main>
                <h5>Fallback Movie (2026) 720p [1.2 GB]</h5>
                <h5><a href="https://mdrive.lol/archives/fallback720">720p [1.2 GB]</a></h5>
              </main>
            `,
            status: 200,
            headers: { 'content-type': 'text/html' },
          };
        }

        if (url === 'https://mdrive.lol/archives/fallback720') {
          return {
            text: '<h4><a href="https://hubcloud.foo/drive/fallback-wrapper">HubCloud</a></h4>',
            status: 200,
            headers: { 'content-type': 'text/html' },
          };
        }

        throw new Error(`Unexpected URL: ${url}`);
      };

      scraper.extractors.extractFromUrl = async () => ([
        {
          url: 'https://hub.cooldown.buzz/final-fallback?token=1',
          source: 'FSL Server',
        },
      ]);

      const streams = await scraper.extractMovieStreams('tt0000004');

      assert.equal(streams.length, 1);
      assert.equal(streams[0].url, 'https://hub.cooldown.buzz/final-fallback?token=1');
      assert.equal(streams[0].quality, 720);
      assert.equal(streams[0].source, 'FSL');
      assert.equal(streams[0].title, 'Fallback Movie (2026) 720p [1.2 GB] [FSL]');

      const diagnostics = scraper.getUpstreamDiagnostics('tt0000004');
      assert.equal(diagnostics.selectedSearchStrategy, 'wp-json');
      assert.equal(diagnostics.selectedClassification, 'wp_json_with_hits');
    },
  );
});
