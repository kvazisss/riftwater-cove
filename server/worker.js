import { DurableObject } from 'cloudflare:workers';
import { createLeaderboardHandler } from './leaderboard.js';

export class LeaderboardStorage extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    const database = {
      exec: (query) => sql.exec(query),
      prepare: (query) => ({
        run: (...params) => sql.exec(query, ...params),
        all: (...params) => sql.exec(query, ...params).toArray(),
        get: (...params) => sql.exec(query, ...params).next().value,
      }),
    };
    this.handle = createLeaderboardHandler(database, {
      signingKey: env.PIKABU_SIGNING_KEY,
      origin: env.LEADERBOARD_ORIGIN,
    });
  }

  fetch(request) {
    return this.handle(request);
  }
}

export default {
  fetch(request, env) {
    if (new URL(request.url).pathname !== '/leaderboard') return new Response(null, { status: 404 });
    return env.LEADERBOARD.getByName('pikabu').fetch(request);
  },
};
