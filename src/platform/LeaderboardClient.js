const SYNC_INTERVAL_MS = 30_000;

export function getLeaderboardScore(state) {
  return {
    gold: Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(Number(state.totalGoldEarned) || 0), Math.floor(Number(state.gold) || 0))),
    species: Object.keys(state.caughtSpecies || {}).length,
  };
}

export class LeaderboardClient {
  constructor(platform, apiUrl = import.meta.env?.VITE_RIFTWATER_LEADERBOARD_API) {
    this.platform = platform;
    this.apiUrl = apiUrl;
    this.lastAttemptAt = 0;
    this.lastPublished = null;
  }

  async sync(state) {
    if (!this.apiUrl || this.syncing) return;
    const player = this.platform.getPlatformPlayer();
    if (!player?.isAuthorized) return;
    const now = Date.now();
    const score = getLeaderboardScore(state);
    const key = JSON.stringify([player.id, score.gold, score.species]);
    if (key === this.lastPublished || now - this.lastAttemptAt < SYNC_INTERVAL_MS) return;

    this.lastAttemptAt = now;
    this.syncing = true;
    try {
      const signedData = await this.platform.getSignedLeaderboardPlayer(player.id);
      if (!signedData) return;
      await this.request({ signedData, ...score });
      this.lastPublished = key;
    } catch {
      // Retry from a later game save or when players open the leaderboard.
    } finally {
      this.syncing = false;
    }
  }

  async load(mode, state) {
    if (!this.apiUrl) return { status: 'unavailable' };
    const player = this.platform.getPlatformPlayer();
    try {
      const signedData = player?.isAuthorized && await this.platform.getSignedLeaderboardPlayer(player.id);
      const response = await this.request(signedData ? { signedData, ...getLeaderboardScore(state) } : null, mode);
      return { ...(await response.json()), status: 'ready', isAuthorized: Boolean(signedData) };
    } catch {
      return { status: 'error' };
    }
  }

  async request(score, mode) {
    const url = new URL(this.apiUrl);
    if (mode) url.searchParams.set('mode', mode);
    const response = await fetch(url, {
      method: score ? 'POST' : 'GET',
      headers: score ? { 'Content-Type': 'application/json' } : undefined,
      body: score ? JSON.stringify(score) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Leaderboard request failed (${response.status})`);
    return response;
  }
}
