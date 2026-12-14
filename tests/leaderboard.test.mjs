import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createLeaderboardHandler } from '../server/leaderboard.js';

const secret = 'fixture-signing-key';
const origin = 'https://kvazisss.github.io';
const endpoint = 'https://example.test/leaderboard';

function signPlayer(player, key = secret) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const data = `${encode({ typ: 'JWT', alg: 'HS256' })}.${encode(player)}`;
  return `${data}.${createHmac('sha256', key).update(data).digest('base64url')}`;
}

test('Pikabu leaderboard shares real scores, deduplicates users and computes both global ranks', async (t) => {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  const handler = createLeaderboardHandler(database, { signingKey: secret, origin });
  const call = (path, body) => handler(new Request(`${endpoint}${path}`, {
    method: body ? 'POST' : 'GET',
    body: body && JSON.stringify(body),
  }));
  const player = (id) => ({ id, name: 'Одинаковый ник', isAuthorized: true });
  const submit = (id, gold, species, mode = 'gold') => call(`?mode=${mode}`, {
    signedData: signPlayer(player(id)), gold, species,
  });

  const empty = await call('?mode=gold');
  assert.equal(empty.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(await empty.json(), { entries: [], myRank: null });
  assert.equal((await call('', { signedData: signPlayer(player('fake'), 'wrong'), gold: 900, species: 9 })).status, 401);
  assert.equal((await call('', { signedData: signPlayer({ ...player('guest'), isAuthorized: false }), gold: 900, species: 9 })).status, 401);
  assert.equal((await call('', { signedData: signPlayer(player('broken')), gold: -1, species: 1 })).status, 400);

  await submit('a', 100, 4);
  await submit('b', 200, 1);
  const updated = await (await submit('a', 50, 0)).json();
  assert.deepEqual(updated, {
    entries: [
      { name: 'Одинаковый ник', gold: 200, species: 1, rank: 1, isMe: false },
      { name: 'Одинаковый ник', gold: 100, species: 4, rank: 2, isMe: true },
    ],
    myRank: 2,
  });
  const collection = await (await submit('a', 100, 4, 'collection')).json();
  assert.equal(collection.entries[0].isMe, true);
  assert.equal(collection.myRank, 1);

  for (let index = 0; index < 12; index += 1) await submit(`leader-${index}`, 1000, 3);
  const outsideTop = await (await submit('a', 100, 4)).json();
  assert.equal(outsideTop.entries.length, 12);
  assert.equal(outsideTop.myRank, 14);
  const guest = await (await call('?mode=collection')).json();
  assert.equal(guest.entries[0].species, 4);
  assert.equal(guest.entries.some((entry) => entry.isMe), false);
  assert.equal(guest.myRank, null);
});
