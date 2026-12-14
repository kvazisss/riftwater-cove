import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createLeaderboardHandler, MAX_BODY_BYTES } from './leaderboard.js';

const {
  HOST = '127.0.0.1',
  PORT = '8080',
  LEADERBOARD_DB_PATH,
  LEADERBOARD_ORIGIN = 'https://kvazisss.github.io',
  PIKABU_SIGNING_KEY,
} = process.env;

if (!PIKABU_SIGNING_KEY || !LEADERBOARD_DB_PATH) {
  throw new Error('Set PIKABU_SIGNING_KEY and LEADERBOARD_DB_PATH before starting the leaderboard.');
}

const database = new DatabaseSync(LEADERBOARD_DB_PATH);
database.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
const handleLeaderboard = createLeaderboardHandler(database, {
  signingKey: PIKABU_SIGNING_KEY,
  origin: LEADERBOARD_ORIGIN,
});

const server = createServer({ requestTimeout: 15_000 }, async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    let body;
    if (url.pathname === '/leaderboard' && request.method === 'POST') {
      const chunks = [];
      let size = 0;
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
          request.resume();
          response.writeHead(413, { 'Access-Control-Allow-Origin': LEADERBOARD_ORIGIN }).end();
          return;
        }
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks);
    }

    const result = await handleLeaderboard(new Request(url, {
      method: request.method,
      headers: request.headers,
      body,
    }));
    response.writeHead(result.status, Object.fromEntries(result.headers));
    response.end(Buffer.from(await result.arrayBuffer()));
  } catch {
    if (!response.headersSent) response.writeHead(503, { 'Access-Control-Allow-Origin': LEADERBOARD_ORIGIN });
    response.end();
  }
});

server.listen(Number(PORT), HOST, () => console.log(`Leaderboard listening on ${HOST}:${server.address().port}`));
