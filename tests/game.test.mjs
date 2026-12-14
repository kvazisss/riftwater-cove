import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  RARITY_TIERS,
  BIOMES,
  UNIQUE_RODS,
  CRAFTABLE_REELS,
  CRAFTABLE_LINES,
  CRAFTABLE_BAITS,
  DONATE_PACK_PRICE_RUB,
  DONATE_PACK_PREVIOUS_PRICE_RUB,
  DONATE_PACK_GOLD_BONUS,
  DONATE_PACK_ITEMS,
  QUEST_TEMPLATES,
  BIOME_THEMED_FISH_LOOT,
  BIOME_UNIQUE_FISH_LOOT,
  COSMIC_TRANSCENDENT_LOOT,
  BOSS_LEVIATHANS_LOOT,
  getFishBiomeId,
} from '../src/data/gameData.js';
import {
  normalizeWinchSlotState,
  getBiomeWinchCosts,
  getAutoRodUpgradeCost,
} from '../src/entities/AutoFisherSystem.js';
import {
  normalizeRarityId,
  setLang,
  t,
  tRarity,
  tBiome,
  tRod,
  tGear,
  tQuest,
  tDonatShowcase,
} from '../src/i18n.js';
import { AdManager, INTERSTITIAL_COOLDOWN_MS, BOOST_DURATION_MS } from '../src/ads/AdManager.js';

const ROOT = process.cwd();

test('Exactly 7 rarity tiers exist with contiguous indices and valid RU/EN localization', () => {
  const expectedIds = ['junk', 'common', 'uncommon', 'rare', 'epic', 'mythic', 'legendary'];
  assert.equal(RARITY_TIERS.length, 7);
  assert.deepEqual(RARITY_TIERS.map((r) => r.id), expectedIds);

  for (const r of RARITY_TIERS) {
    assert.match(r.color, /^#[0-9a-f]{6}$/i);
    assert.ok(r.difficulty > 0 && r.difficulty <= 1);
    assert.ok(r.fightTime > 0 && r.valueMult > 0);
  }

  // Legacy saved rarity IDs map cleanly onto the 7 canonical tiers
  assert.equal(normalizeRarityId('artifact'), 'rare');
  assert.equal(normalizeRarityId('relic'), 'epic');
  assert.equal(normalizeRarityId('ancient'), 'mythic');
  assert.equal(normalizeRarityId('eldritch'), 'legendary');
  assert.equal(normalizeRarityId('mythic'), 'mythic');
  assert.equal(normalizeRarityId('unknown_foo'), 'common');

  for (const lang of ['ru', 'en']) {
    setLang(lang);
    for (const r of RARITY_TIERS) {
      const label = tRarity(r.id, r.name);
      assert.ok(label && label.length >= 3, `Missing ${lang} translation for rarity ${r.id}`);
    }
  }
  setLang('ru');
});

test('All 6 biomes, loot tables, rods, tackle, recipes, and quests are structurally valid', () => {
  assert.equal(BIOMES.length, 6);
  const biomeIds = new Set(BIOMES.map((b) => b.id));

  BIOMES.forEach((b, i) => {
    assert.equal(b.index, i);
    for (const lang of ['ru', 'en']) {
      setLang(lang);
      const loc = tBiome(b);
      assert.ok(loc.name && !loc.name.includes('undefined'));
      assert.ok(loc.description && loc.description.length > 5);
    }
  });

  // Every biome-specific / unique / cosmic / boss fish resolves to a known biome
  for (const row of [...BIOME_UNIQUE_FISH_LOOT, ...COSMIC_TRANSCENDENT_LOOT, ...BOSS_LEVIATHANS_LOOT]) {
    const [id, name, , , rarityId] = row;
    const bId = getFishBiomeId({ id, name, rarityId, category: 'fish' });
    assert.ok(biomeIds.has(bId), `Fish ${id} (${name}) mapped to unknown biome ${bId}`);
  }
  for (const row of BIOME_THEMED_FISH_LOOT) {
    assert.ok(biomeIds.has(row[5]), `Biome-themed fish ${row[0]} has unknown biome ${row[5]}`);
  }

  // Every rod & gear item has unique id and localized copy
  assert.equal(new Set(UNIQUE_RODS.map((r) => r.id)).size, UNIQUE_RODS.length);
  for (const rod of UNIQUE_RODS) {
    assert.ok(rod.bonuses && typeof rod.bonuses === 'object');
    setLang('ru');
    assert.ok(tRod(rod).name.length > 0);
    setLang('en');
    assert.ok(tRod(rod).name.length > 0);
  }

  for (const piece of [...CRAFTABLE_REELS, ...CRAFTABLE_LINES, ...CRAFTABLE_BAITS]) {
    assert.ok(piece.id && piece.bonuses);
    setLang('ru');
    assert.ok(tGear(piece).name.length > 0);
    setLang('en');
    assert.ok(tGear(piece).name.length > 0);
  }

  for (const q of QUEST_TEMPLATES) {
    assert.ok(q.target > 0 && q.rewardGold > 0);
    setLang('ru');
    assert.ok(tQuest(q).title.length > 0);
    setLang('en');
    assert.ok(tQuest(q).title.length > 0);
  }

  setLang('ru');
  // Spot check Ad / Signpost i18n keys
  assert.ok(t('ad_boost_btn').length > 2);
  assert.ok(t('lm_chest_buy', { c: '1,000' }).includes('1,000'));
});

test('Biome Winch state normalization & cost curves work monotonically', () => {
  const fresh = normalizeWinchSlotState(null);
  assert.equal(fresh.built, false);
  assert.deepEqual(Object.keys(fresh.upgrades).sort(), ['crateCap', 'multiCatch', 'offlineSpeed', 'offlineTime', 'quality', 'speed']);

  for (const b of BIOMES) {
    const costs = getBiomeWinchCosts(b.id);
    assert.ok(costs.buildCost >= 100);
    const c1 = getAutoRodUpgradeCost(b.id, 'speed', 0);
    const c2 = getAutoRodUpgradeCost(b.id, 'speed', 2);
    assert.ok(c2 > c1, `Expected monotonic cost growth in ${b.id}`);
  }
});

test('AdManager enforces ~240s interstitial cadence, busy guard, rewarded boost & cancellation', async () => {
  assert.equal(INTERSTITIAL_COOLDOWN_MS, 240_000);
  assert.equal(BOOST_DURATION_MS, 180_000);

  let now = 1_000_000;
  let nextOverlayResult = true;
  const shownLog = [];

  const ads = new AdManager({
    nowFn: () => now,
    overlayRenderer: async (opts) => {
      shownLog.push(opts);
      return nextOverlayResult;
    },
  });

  // 1. Before 240s, interstitial must stay on cooldown
  assert.equal(ads.canShowInterstitial(), false);
  const early = await ads.tryShowInterstitial('biome_shift');
  assert.equal(early.shown, false);
  assert.equal(early.reason, 'cooldown');

  // 2. Advance 240s -> can show when not busy, blocked when busy (mid-minigame)
  now += 240_000;
  assert.equal(ads.canShowInterstitial(true), false);
  assert.equal(ads.canShowInterstitial(false), true);

  const busyAttempt = await ads.tryShowInterstitial('exit_cabin', { isBusy: true });
  assert.equal(busyAttempt.shown, false);

  const okAttempt = await ads.tryShowInterstitial('biome_shift', { isBusy: false });
  assert.equal(okAttempt.shown, true);
  assert.equal(ads.interstitialsShown, 1);

  // Immediately after showing, cooldown resets for another 240s
  assert.equal(ads.canShowInterstitial(), false);
  assert.equal(ads.getInterstitialCooldownRemainingSec(), 240);

  // 3. Cancelled rewarded ad must NOT extend cooldown or increment rewarded counter
  nextOverlayResult = false;
  const cancelled = await ads.showRewarded('lucky_boost');
  assert.equal(cancelled.rewarded, false);
  assert.equal(ads.rewardedShown, 0);

  // 4. Completed rewarded ad + 3-min lucky boost activation
  nextOverlayResult = true;
  now += 10_000;
  const completed = await ads.showRewarded('lucky_boost');
  assert.equal(completed.rewarded, true);
  assert.equal(ads.rewardedShown, 1);

  ads.activateLuckBoost();
  assert.equal(ads.isLuckBoostActive(), true);
  assert.equal(ads.getLuckBoostRemainingSec(), 180);

  now += 181_000;
  assert.equal(ads.isLuckBoostActive(), false);
  assert.equal(ads.getLuckBoostRemainingSec(), 0);
});

test('Signposts use question marks (?) and chestUnlocked syncs across biomes', () => {
  const worldSrc = fs.readFileSync(path.join(ROOT, 'src/world/WorldBuilder.js'), 'utf8');
  const autoSrc = fs.readFileSync(path.join(ROOT, 'src/entities/AutoFisherSystem.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');

  // Signposts use '?' helpers rather than exclamation marks or arrow overlays
  assert.match(worldSrc, /createSignQuestionTexture\(/);
  assert.match(worldSrc, /getQuestionSignBoardSprite\(/);
  assert.match(autoSrc, /getQuestionOverlayTexture\(/);
  assert.doesNotMatch(worldSrc, /autoOverlays\?\.\[2\]/);

  // Both biome rebuild paths & chest unlock pass/sync chestUnlocked seamlessly across biomes
  const biomeBuildCalls = [...mainSrc.matchAll(/buildBiome\([\s\S]{0,180}chestUnlocked:/g)];
  assert.ok(biomeBuildCalls.length >= 2, 'Expected exitCabinInterior and applyBiomeWorld to forward chestUnlocked');
  assert.match(mainSrc, /this\.world\.setChestUnlocked\(true\);\s*this\.world\.setChestOpen\(true\);/);
});

test('Mobile responsive adaptation: touch controls, collapsible quests, camera framing & media rules exist', () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'src/style.css'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
  const playerSrc = fs.readFileSync(path.join(ROOT, 'src/entities/PlayerController.js'), 'utf8');

  assert.match(htmlSrc, /id="mobile-touch-controls"/);
  assert.match(htmlSrc, /id="touch-joystick"/);
  assert.match(htmlSrc, /id="touch-action-btn"/);
  assert.match(htmlSrc, /id="btn-hud-menu"/);
  assert.match(htmlSrc, /id="btn-hqt-toggle"/);

  assert.match(playerSrc, /this\.touchMoveX\s*=\s*0/);
  assert.match(playerSrc, /this\.touchMoveZ\s*=\s*0/);
  assert.match(mainSrc, /has-touch-controls/);
  assert.match(mainSrc, /aspect < 1\.0/);

  assert.match(cssSrc, /@media \(max-width:\s*900px\)/);
  assert.match(cssSrc, /@media \(max-height:\s*500px\)/);
  assert.match(cssSrc, /touch-action:\s*none/);
});

test('Donate / Supporter Pack defines all 8 custom items, i18n, and UI modal', () => {
  assert.equal(DONATE_PACK_PRICE_RUB, 99);
  assert.equal(DONATE_PACK_PREVIOUS_PRICE_RUB, 199);
  assert.equal(DONATE_PACK_GOLD_BONUS, 5000);
  assert.equal(DONATE_PACK_ITEMS.length, 8);

  for (const it of DONATE_PACK_ITEMS) {
    for (const lang of ['ru', 'en']) {
      setLang(lang);
      const info = tDonatShowcase(it.key);
      assert.ok(info.name && info.name.length > 2);
      assert.ok(info.stats && info.stats.length > 4);
    }
  }
  setLang('ru');

  const htmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(htmlSrc, /https:\/\/games\.pikabu\.ru\/sdk\/sdk\.js/);
  assert.doesNotMatch(htmlSrc, /id="btn-hud-donate"/);
  assert.doesNotMatch(htmlSrc, /id="btn-qa-tester"/);
  assert.doesNotMatch(htmlSrc, /id="btn-mm-qa"/);
  assert.match(htmlSrc, /class="hud-tools-row"[\s\S]{0,400}id="btn-hud-menu"[\s\S]{0,400}id="btn-lang-toggle"/);
  assert.match(htmlSrc, /id="modal-donate-pack"/);
  assert.match(htmlSrc, /id="btn-mm-donate"/);
  assert.match(htmlSrc, /id="btn-mm-boost"/);
  assert.match(htmlSrc, /id="btn-mm-music"/);
  assert.match(htmlSrc, /id="btn-mm-leaderboard"/);
  assert.match(htmlSrc, /id="donate-discount" hidden/);
});

test('Pikabu donate pack displays the actual catalog price', async (t) => {
  const ads = new AdManager();
  const pack = { id: 'imperial_leviathan_pack_100rub', price: 9900 };
  const getProducts = t.mock.fn(async () => [{ id: 'other', price: 100 }, pack]);
  t.mock.method(ads, 'getGlobalSdk', () => ({ store: { getProducts } }));

  assert.equal(await ads.getDonatePackPrice(), 9900);
  pack.price = 10000;
  pack.currencyCode = 'RUB';
  assert.equal(await ads.getDonatePackPrice(), 10000);
  pack.currencyCode = 'USD';
  assert.equal(await ads.getDonatePackPrice(), null);
  getProducts.mock.mockImplementationOnce(async () => { throw new Error('SDK connection lost'); });
  assert.equal(await ads.getDonatePackPrice(), null);
});

test('Pikabu payment uses the initialized store, accepts only the confirmed product, and can be retried', async (t) => {
  const productId = 'imperial_leviathan_pack_100rub';
  const paymentStates = [];
  const ads = new AdManager({ onAdStateChange: ({ active }) => paymentStates.push(active) });
  assert.deepEqual(await ads.purchaseDonatePack(), { purchased: false, reason: 'UNAVAILABLE' });

  let initializeSdk;
  const init = t.mock.fn(() => new Promise((resolve) => { initializeSdk = resolve; }));
  const previousWindow = globalThis.window;
  globalThis.window = { PkbSDK: { init } };
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });

  assert.equal(await ads.initPlatformSdk(0), null);
  ads.notifyGameReady();
  const gameStarted = t.mock.fn();
  let finishPurchase;
  const purchase = t.mock.fn(() => new Promise((resolve) => { finishPurchase = resolve; }));
  const sdk = { gameStarted, store: { purchase } };
  initializeSdk(sdk);
  assert.equal(await ads.initPlatformSdk(), sdk);
  assert.equal(init.mock.callCount(), 1);
  assert.equal(gameStarted.mock.callCount(), 1);

  const pending = ads.purchaseDonatePack();
  assert.deepEqual(purchase.mock.calls[0].arguments, [{ productId }]);
  assert.deepEqual(await ads.purchaseDonatePack(), { purchased: false, reason: 'IN_PROGRESS' });
  finishPurchase({ success: false, reason: 'USER_CANCELLED' });
  assert.deepEqual(await pending, { purchased: false, reason: 'USER_CANCELLED' });

  purchase.mock.mockImplementationOnce(async () => { throw new Error('SDK connection lost'); });
  assert.deepEqual(await ads.purchaseDonatePack(), { purchased: false, reason: 'UNKNOWN' });
  purchase.mock.mockImplementationOnce(async () => ({ success: true, purchase: { productId: 'other' } }));
  assert.deepEqual(await ads.purchaseDonatePack(), { purchased: false, reason: 'UNKNOWN' });
  purchase.mock.mockImplementationOnce(async () => ({ success: true, purchase: { productId } }));
  assert.deepEqual(await ads.purchaseDonatePack(), { purchased: true });
  assert.deepEqual(paymentStates, [true, false, true, false, true, false, true, false]);
});

test('Pikabu restores the exact donate pack for the current authorized player', async (t) => {
  const ads = new AdManager();
  const donatePack = { productId: 'imperial_leviathan_pack_100rub' };
  const player = { id: 'player-1', isAuthorized: false };
  const getPurchases = t.mock.fn(async () => [donatePack]);
  t.mock.method(ads, 'getGlobalSdk', () => ({ player, store: { getPurchases } }));

  assert.equal(await ads.hasDonatePackPurchase(), false);
  assert.equal(getPurchases.mock.callCount(), 0);

  player.isAuthorized = true;
  getPurchases.mock.mockImplementationOnce(async () => [{ productId: 'other' }]);
  assert.equal(await ads.hasDonatePackPurchase(), false);
  getPurchases.mock.mockImplementationOnce(async () => { throw new Error('SDK connection lost'); });
  assert.equal(await ads.hasDonatePackPurchase(), false);
  assert.equal(await ads.hasDonatePackPurchase(), true);

  getPurchases.mock.mockImplementationOnce(async () => {
    player.id = 'player-2';
    return [donatePack];
  });
  assert.equal(await ads.hasDonatePackPurchase(), false);
});

test('Pikabu cloud saves write and read a single progress key', async (t) => {
  const ads = new AdManager();
  const entries = new Map();
  const storage = {
    getAll: () => Object.fromEntries(entries),
    set: t.mock.fn((key, value) => entries.set(key, value)),
    get: t.mock.fn((key) => entries.get(key)),
  };
  t.mock.method(ads, 'getGlobalSdk', () => ({ storage }));

  const progress = '{"gold":50}';
  assert.equal(await ads.loadCloudData('progress'), null);
  assert.equal(await ads.saveCloudData('progress', progress), true);
  assert.equal(await ads.loadCloudData('progress'), progress);
  assert.deepEqual(storage.set.mock.calls[0].arguments, ['progress', progress]);
  assert.deepEqual(storage.get.mock.calls[1].arguments, ['progress']);
});

test('Pikabu rewarded ads require full viewing and resume after closing', async (t) => {
  const states = [];
  const ads = new AdManager({ onAdStateChange: ({ active }) => states.push(active) });
  const rewarded = {
    isSupported: true,
    canShow: t.mock.fn(async () => true),
    show: t.mock.fn(async () => ({ rendered: true, reward: false })),
  };
  t.mock.method(ads, 'getGlobalSdk', () => ({ ads: { rewarded } }));

  assert.equal((await ads.showRewarded()).rewarded, false);
  rewarded.show.mock.mockImplementationOnce(async () => ({ rendered: true, reward: true }));
  assert.equal((await ads.showRewarded()).rewarded, true);
  rewarded.canShow.mock.mockImplementationOnce(async () => false);
  assert.equal((await ads.showRewarded()).rewarded, false);
  assert.equal(rewarded.show.mock.callCount(), 2);
  assert.deepEqual(states, [true, false, true, false, true, false]);
});

test('GitHub Pages & Pikabu Games moderation checks: relative base, PkbSDK, auto-pause, RU default', () => {
  const viteCfg = fs.readFileSync(path.join(ROOT, 'vite.config.js'), 'utf8');
  const adSrc = fs.readFileSync(path.join(ROOT, 'src/ads/AdManager.js'), 'utf8');
  const sfxSrc = fs.readFileSync(path.join(ROOT, 'src/audio/SoundFX.js'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');

  assert.match(viteCfg, /base:\s*['"]\.\/['"]/);
  assert.match(adSrc, /PkbSDK/);
  assert.match(adSrc, /gameStarted/);
  assert.match(sfxSrc, /setSystemPaused/);
  assert.match(mainSrc, /setSystemPaused/);
  assert.match(mainSrc, /visibilitychange/);
});
