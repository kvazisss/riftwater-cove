export const MAX_BODY_BYTES = 8192;
const MAX_SPECIES = 1024;
const LEADERBOARD_SIZE = 12;

function fromBase64Url(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (character) => character.charCodeAt(0));
}

async function verifyPlayer(token, secret) {
  if (typeof token !== 'string' || token.length > 4096 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const [header, payload, signature] = token.split('.');

  try {
    const decoder = new TextDecoder();
    if (JSON.parse(decoder.decode(fromBase64Url(header))).alg !== 'HS256') return null;
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (!await crypto.subtle.verify('HMAC', key, fromBase64Url(signature), encoder.encode(`${header}.${payload}`))) return null;

    const player = JSON.parse(decoder.decode(fromBase64Url(payload)));
    if (player.isAuthorized !== true || typeof player.id !== 'string' || !player.id || player.id.length > 128 ||
        typeof player.name !== 'string' || !player.name.trim()) return null;
    return { id: player.id, name: Array.from(player.name.trim()).slice(0, 40).join('') };
  } catch {
    return null;
  }
}

export function createLeaderboardHandler(database, { signingKey, origin }) {
  const board = new Leaderboard(database, signingKey);
  return async (request) => {
    if (new URL(request.url).pathname !== '/leaderboard') return new Response(null, { status: 404 });
    const headers = {
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      const response = await board.fetch(request);
      const result = new Response(response.body, response);
      for (const [name, value] of Object.entries(headers)) result.headers.set(name, value);
      return result;
    } catch {
      return Response.json({ error: 'unavailable' }, { status: 503, headers });
    }
  };
}

class Leaderboard {
  constructor(database, signingKey) {
    this.signingKey = signingKey;
    database.exec(`
      CREATE TABLE IF NOT EXISTS scores (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        gold INTEGER NOT NULL,
        species INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS gold_rank ON scores (gold DESC, species DESC, id);
      CREATE INDEX IF NOT EXISTS species_rank ON scores (species DESC, gold DESC, id);
    `);
    this.upsert = database.prepare(`
      INSERT INTO scores (id, name, gold, species) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, gold = MAX(scores.gold, excluded.gold), species = MAX(scores.species, excluded.species)
      WHERE scores.name <> excluded.name OR scores.gold < excluded.gold OR scores.species < excluded.species
    `);
    this.queries = Object.fromEntries([['gold', 'gold', 'species'], ['collection', 'species', 'gold']].map(([mode, first, second]) => [mode, {
      leaders: database.prepare(`
        SELECT id, name, gold, species FROM scores
        ORDER BY ${first} DESC, ${second} DESC, id ASC LIMIT ?
      `),
      rank: database.prepare(`
        SELECT 1 + (
          SELECT COUNT(*) FROM scores AS rival
          WHERE rival.${first} > player.${first}
            OR (rival.${first} = player.${first} AND rival.${second} > player.${second})
            OR (rival.${first} = player.${first} AND rival.${second} = player.${second} AND rival.id < player.id)
        ) AS rank FROM scores AS player WHERE player.id = ?
      `),
    }]));
  }

  async fetch(request) {
    const mode = new URL(request.url).searchParams.get('mode');
    if (mode !== null && mode !== 'gold' && mode !== 'collection') {
      return Response.json({ error: 'invalid_mode' }, { status: 400 });
    }
    if (request.method === 'GET') return this.readBoard(mode);
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    if (!this.signingKey) return Response.json({ error: 'unavailable' }, { status: 503 });

    let score;
    try {
      if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) return new Response(null, { status: 413 });
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return new Response(null, { status: 413 });
      score = JSON.parse(text);
    } catch {
      return Response.json({ error: 'invalid_score' }, { status: 400 });
    }
    if (!Number.isSafeInteger(score?.gold) || score.gold < 0 ||
        !Number.isSafeInteger(score.species) || score.species < 0 || score.species > MAX_SPECIES) {
      return Response.json({ error: 'invalid_score' }, { status: 400 });
    }
    const player = await verifyPlayer(score.signedData, this.signingKey);
    if (!player) return Response.json({ error: 'invalid_player' }, { status: 401 });

    this.upsert.run(player.id, player.name, score.gold, score.species);
    return mode ? this.readBoard(mode, player.id) : new Response(null, { status: 204 });
  }

  readBoard(mode, playerId = null) {
    const query = this.queries[mode ?? 'gold'];
    const rows = query.leaders.all(LEADERBOARD_SIZE);
    const entries = rows.map(({ id, ...score }, index) => ({ ...score, rank: index + 1, isMe: id === playerId }));
    let myRank = entries.find((entry) => entry.isMe)?.rank ?? null;
    if (playerId !== null && myRank === null) {
      myRank = query.rank.get(playerId)?.rank ?? null;
    }
    return Response.json({ entries, myRank });
  }
}
