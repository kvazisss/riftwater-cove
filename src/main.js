import * as THREE from 'three';
import {
  BIOMES,
  BAIT_TYPES,
  RARITY_TIERS,
  QUEST_TEMPLATES,
  UNIQUE_RODS,
  CRAFTABLE_REELS,
  CRAFTABLE_LINES,
  CRAFTABLE_BAITS,
  DONATE_PACK_GOLD_BONUS,
  evaluateCraftRecipe,
  getWorkbenchStatus,
} from './data/gameData.js';
import { SoundFX } from './audio/SoundFX.js';
import { SheetAssetCatalog } from './gfx/SheetAssetCatalog.js';
import { ParticleSystem } from './world/ParticleSystem.js';
import { WorldBuilder, getLandmarksForBiome, getCabinLandmarks, getShoreX } from './world/WorldBuilder.js';
import { LakePopulation } from './entities/LakePopulation.js';
import { PlayerController, FISHING_STATES, BOAT_DOCK_POS, BOAT_PURCHASE_COST } from './entities/PlayerController.js';
import {
  AutoFisherSystem,
  WINCH_SLOT_DEFS,
  MAX_AUTO_ROD_STARS,
  getBiomeWinchCosts,
  getAutoRodUpgradeCost,
  normalizeWinchSlotState,
} from './entities/AutoFisherSystem.js';
import { UIManager } from './ui/UIManager.js';
import { AdManager } from './ads/AdManager.js';
import { t, tBiome, tWeather, tQuest, tBait, tItemName, tRod, tGear, normalizeRarityId } from './i18n.js';

const SAVE_KEY = 'riftwater_cove_v3_save';
export const CHEST_PURCHASE_COST = 1000;

class RetroFishingGame {
  constructor() {
    this.canvas = document.getElementById('three-canvas');
    this.sfx = new SoundFX();
    this.catalog = new SheetAssetCatalog();
    this.state = this.loadState();

    // Time of Day (6.0 .. 24.0, starts at sunny morning 09:30 AM!) & Dynamic Weather
    this.dayCount = 1;
    this.timeHours = 9.5;
    this.isRaining = false;
    this.weatherTimer = 52;

    this.initThree();

    this.particles = new ParticleSystem(this.scene, this.catalog);
    this.world = new WorldBuilder(this.scene, this.catalog);
    this.lake = new LakePopulation(this.scene, this.catalog);
    this.autoSystem = new AutoFisherSystem(this.scene, this.catalog, this.lake, this.particles, this.sfx);
    this.player = new PlayerController(
      this.scene,
      this.catalog,
      this.world,
      this.lake,
      this.particles,
      this.sfx
    );

    this.ui = new UIManager(this.catalog, {
      onBuyOrEquipRod: (rodId) => this.buyOrEquipRod(rodId),
      onCraftOrEquipGear: (category, itemId) => this.craftOrEquipGear(category, itemId),
      onSelectBait: (baitId) => this.selectBait(baitId),
      onSellAll: () => this.sellAllItems(1),
      onSellAll2xAd: () => this.sellAllItems2xWithAd(),
      onSellOne: (uid) => this.sellSingleItem(uid),
      onBuildWinchSlot: (slotId) => this.buildWinchSlot(slotId),
      onUpgradeWinchTrack: (slotId, trackId) => this.upgradeWinchTrack(slotId, trackId),
      onCollectCrate: () => this.openAutoCatchModal(),
      onCollectCrateToInventory: () => this.collectAutocatchCrate(false, 'inventory', 1),
      onSellAllCrate: () => this.collectAutocatchCrate(false, 'sell', 1),
      onSellAllCrate2xAd: () => this.sellAllCrate2xWithAd(),
      onActivateAdBoost: () => this.activateAdBoost(),
      getAdBoostRemainingSec: () => (this.adManager ? this.adManager.getLuckBoostRemainingSec() : 0),
      getAutoRodOdds: (qualityStars) => this.lake.computeCatchOdds({
        depthZone: qualityStars >= 3 ? 1 : 0,
        upgrades: this.state.upgrades,
        selectedBaitId: this.state.selectedBaitId,
        trophyBuffs: this.getTrophyBuffs(),
        isAutoFisher: true,
        autoQualityStars: qualityStars,
      }),
      getCrateInfo: () => ({
        count: this.autoSystem.crateItems.length,
        max: this.autoSystem.getCrateCapacity(this.state.upgrades?.autoEfficiency || 1, this.getActiveBiomeWinch()),
      }),
      onClaimQuest: (qId) => this.claimVillageQuest(qId),
      onAcceptQuest: (qId) => this.acceptFishermanQuest(qId),
      onToggleAquariumFish: (fishId) => this.toggleAquariumFish(fishId),
      onAdvanceHour: () => this.advanceTimeAndWeather(),
      onSelectBiome: (biomeId) => this.switchBiome(biomeId),
      onToggleSound: () => this.sfx.toggle(),
      onToggleMusic: () => this.sfx.toggleMusic(),
      isMusicEnabled: () => this.sfx.isMusicEnabled(),
      onLoadCustomSheets: (files) => this.handleCustomSheetsUpload(files),
      onRefreshModals: () => this.ui.renderShopAndModals(this.state),
      getTrophyBuffs: () => this.getTrophyBuffs(),
      isBiomeUnlocked: (b) => this.isBiomeUnlocked(b),
      onQaTriggerTier: (tierId) => this.qaTriggerCatchByTier(tierId),
      onQaPlayAllTiers: () => this.qaPlayAllTierAnimations(),
      onQaTriggerMinigame: () => this.qaTriggerMinigameDemo(),
      onQaFillChest: () => this.qaFillChestAllTiers(),
      onQaResetProgress: () => this.qaResetProgress(),
      onTutorialAdvance: (nextStep) => this.setTutorialStep(nextStep),
      onSavePlayerName: (name) => this.savePlayerName(name),
      onBuyDonatePack: () => this.buyDonatePack(),
      getDonatePackPrice: () => this.adManager.getDonatePackPrice(),
      onEquipDonatePack: () => this.equipDonatePack(),
      onToggleDonateBobber: () => this.toggleDonateBobber(),
    });

    this.adManager = new AdManager({
      initialBoostExpiresAt: this.state.adBoostExpiresAt || 0,
      overlayRenderer: (opts) => this.ui.showAdOverlay(opts),
      onAdStateChange: ({ active }) => {
        this._isAdBlocking = Boolean(active);
        this.sfx?.setAdDucking?.(active);
        this.setSystemPaused(Boolean(active) || document.hidden);
        if (active) {
          this._mutedBeforeAd = !this.sfx?.enabled;
          if (this.sfx && this.sfx.enabled) this.sfx.enabled = false;
        } else if (this.sfx && this._mutedBeforeAd === false) {
          this.sfx.enabled = true;
        }
      },
    });
    this._adHudTick = 0;
    this._isAdBlocking = false;
    this._isSystemPaused = false;

    this.fishingCombo = { streak: 0, mult: 1.0, timer: 0, maxTimer: 14.0 };
    this.player.onCatchComplete = (item) => this.handleItemCaught(item);
    this.player.onCatchFailed = () => this.resetFishingCombo();
    this.player.onArriveLandmark = (key) => this.interactWithTargetKey(key);
    this.player.onToast = (msg) => this.ui.showToast(msg);
    this.autoSystem.onAutoCatchStored = () => {
      this.world.refreshCrateVisual(this.autoSystem.crateItems.length > 0);
      this.ui.refreshHUD(this.state, this.autoSystem);
      if (this.ui.modalAutoCatch && !this.ui.modalAutoCatch.classList.contains('hidden')) {
        const cap = this.autoSystem.getCrateCapacity(this.state.upgrades?.autoEfficiency || 1, this.getActiveBiomeWinch());
        this.ui.renderAutoCatchModal(this.state, this.autoSystem.crateItems, cap);
      }
      this.saveState();
    };

    this._offlineProcessed = false;
    this._skipSaveOnUnload = false;
    this._lastCloudSaveAt = 0;
    window.addEventListener('beforeunload', () => {
      if (!this._skipSaveOnUnload) this.saveState(true);
    });
    window.addEventListener('pagehide', () => {
      this.setSystemPaused(true);
      if (!this._skipSaveOnUnload) this.saveState(true);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.setSystemPaused(true);
        if (!this._skipSaveOnUnload) this.saveState(true);
      } else if (!this._isAdBlocking) {
        this.setSystemPaused(false);
      }
    });
    window.addEventListener('blur', () => {
      if (document.hidden) this.setSystemPaused(true);
    });
    window.addEventListener('focus', () => {
      if (!document.hidden && !this._isAdBlocking) this.setSystemPaused(false);
    });

    this.raycaster = new THREE.Raycaster();
    this.mouseNDC = new THREE.Vector2();
    this.waterPlaneMath = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.lastClickWaterZOffset = 0;

    this.bindInputs();

    // Subtle tactile wooden/marimba UI click feedback for buttons & tabs
    document.getElementById('game-root')?.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button:not(:disabled)');
      if (!btn || !this.sound) return;
      if (btn.id === 'btn-sell-all' || btn.id === 'btn-scale-sell' || btn.classList.contains('wb-craft-btn')) return;
      if (btn.classList.contains('wood-tab') || btn.classList.contains('tab-btn')) {
        this.sound.playUiClick('tab');
      } else if (btn.id === 'btn-scale-lock') {
        this.sound.playUiClick('lock');
      } else {
        this.sound.playUiClick('tap');
      }
    });

    this.clock = new THREE.Clock();
    this.elapsedTime = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    window.__GAME__ = this;

    this.bootstrapAssets();
  }

  setSystemPaused(paused) {
    const next = Boolean(paused);
    if (this._isSystemPaused === next) return;
    this._isSystemPaused = next;
    this.sfx?.setSystemPaused?.(next);
    if (next) {
      if (this.player) this.player.holdingAction = false;
      this.adManager?.notifyGameplayStop?.();
    } else {
      this.clock?.getDelta?.();
      this.adManager?.notifyGameplayStart?.();
    }
  }

  async bootstrapAssets() {
    const [, ok] = await Promise.all([
      this.adManager?.initPlatformSdk?.(1500),
      this.catalog.loadDefaultSheets(),
    ]);
    await this.syncFromPlatformCloud();
    if (ok) {
      this.rebuildFromCatalog();
      this.ui.setLoaderStatus('Sheets 1-2-3 Active', false);
    } else {
      this.ui.setLoaderStatus('Select 1, 2, 3 Sprite Sheets (Press `)', false);
    }

    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  async syncFromPlatformCloud() {
    const pInfo = this.adManager?.getPlatformPlayer?.();
    if (pInfo?.name && !this.state.playerName) {
      this.state.playerName = pInfo.name.slice(0, 20);
    }
    const cloudJson = await this.adManager?.loadCloudData?.(SAVE_KEY);
    if (!cloudJson) return;
    try {
      const cloudParsed = JSON.parse(cloudJson);
      const localTs = Number(this.state.lastActiveAt) || 0;
      const cloudTs = Number(cloudParsed?.lastActiveAt) || 0;
      const cloudRichest = (Number(cloudParsed?.totalGoldEarned) || 0) > (Number(this.state.totalGoldEarned) || 0);
      if (cloudParsed && (cloudTs > localTs + 1500 || cloudRichest)) {
        localStorage.setItem(SAVE_KEY, cloudJson);
        this.state = this.loadState();
        this.adManager?.setBoostExpiresAt?.(this.state.adBoostExpiresAt || 0);
      }
    } catch {
      // ignore invalid cloud payload
    }
  }

  async handleCustomSheetsUpload(files) {
    try {
      const ok = await this.catalog.loadFromFiles(files);
      if (ok) {
        this.rebuildFromCatalog();
        this.ui.setLoaderStatus('Custom Sheets 1-2-3 Loaded!', false);
        this.ui.showToast('Sliced & loaded Sprite Sheets 1, 2, and 3!');
      } else {
        this.ui.showToast('Please select all three sheets (1, 2, and 3)');
      }
    } catch {
      this.ui.showToast('Could not read selected image files');
    }
  }

  rebuildFromCatalog() {
    this.particles.setCatalog(this.catalog);
    this.world.setCatalog(this.catalog);
    this.lake.setCatalog(this.catalog);
    this.autoSystem.setCatalog(this.catalog);
    this.player.setCatalog(this.catalog);
    this.ui.setCatalog(this.catalog);

    const resolveCatalogEntry = (it) => {
      const pool = this.catalog.lootCatalog || [];
      return (
        pool.find((p) => p.id === it.itemId && (!it.name || p.name === it.name)) ||
        (it.name ? pool.find((p) => p.name === it.name) : null) ||
        pool.find((p) => p.id === it.itemId) ||
        pool[0]
      );
    };

    this.state.inventory.forEach((it) => {
      const entry = resolveCatalogEntry(it);
      if (entry) {
        it.itemId = entry.id;
        it.sprite = entry.sprite;
      }
    });

    this.checkBestiaryRodUnlocks(false);
    this.syncGearLevels();
    this.applyBiomeWorld(this.state.currentBiomeId);

    if (!this._offlineProcessed) {
      this._offlineProcessed = true;
      // Restore previously stored auto-rod crate items
      if (Array.isArray(this.state.savedCrateItems) && this.state.savedCrateItems.length > 0) {
        this.autoSystem.crateItems = this.state.savedCrateItems.map((it) => {
          const entry = resolveCatalogEntry(it);
          return entry ? { ...it, itemId: entry.id, sprite: entry.sprite } : it;
        });
      }
      // Simulate offline auto-fishing while the player was away
      this.processOfflineAutoFishing();
    }

    this.world.refreshCrateVisual(this.autoSystem.crateItems.length > 0);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.updateMainMenuLabels(this.state);
    this.ui.renderTutorial(this.state.tutorialStep ?? 0);
    this.adManager?.notifyGameReady();
    this.adManager?.notifyGameplayStart();
    void this.restoreDonatePack();
  }

  processOfflineAutoFishing() {
    const slot = this.getActiveBiomeWinch();
    if (!slot || !slot.built) return;
    const lastActiveAt = Number(this.state.lastActiveAt) || Date.now();
    const elapsedSec = Math.max(0, Math.floor((Date.now() - lastActiveAt) / 1000));
    if (elapsedSec < 60) return;

    const result = this.autoSystem.simulateOfflineCatches({
      elapsedSec,
      slotState: slot,
      upgrades: this.state.upgrades,
      selectedBaitId: this.state.selectedBaitId,
      trophyBuffs: this.getTrophyBuffs(),
    });
    if (result.caughtCount > 0) {
      const hrs = Math.floor(result.effectiveSec / 3600);
      const mins = Math.floor((result.effectiveSec % 3600) / 60);
      const timeStr = hrs > 0
        ? `${hrs}${t('winch_unit_hr')} ${mins}${t('winch_unit_min')}`
        : `${mins}${t('winch_unit_min')}`;
      this.ui.showToast(t('toast_offline_caught', { c: result.caughtCount, time: timeStr }));
      this.saveState();
    }
  }

  setTutorialStep(nextStep) {
    const cur = this.state.tutorialStep ?? 0;
    if (nextStep <= cur) return;
    this.state.tutorialStep = nextStep;
    this.ui.renderHudQuestTracker(this.state);
    this.saveState();
  }

  generateQuestFromTemplate(tplIdx) {
    const tpl = QUEST_TEMPLATES[tplIdx % QUEST_TEMPLATES.length];
    return {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: tpl.type,
      title: tpl.title,
      desc: tpl.desc,
      target: tpl.target,
      progress: 0,
      accepted: false,
      rewardGold: tpl.rewardGold,
      rewardScrap: tpl.rewardScrap,
      rewardKeys: tpl.rewardKeys,
    };
  }

  loadState() {
    const defaultBiomeWinches = {
      peninsula: normalizeWinchSlotState(null),
      marsh:     normalizeWinchSlotState(null),
      fjord:     normalizeWinchSlotState(null),
      atoll:     normalizeWinchSlotState(null),
      chasm:     normalizeWinchSlotState(null),
      void:      normalizeWinchSlotState(null),
    };
    const defaults = {
      gold: 50,
      keys: 0,
      scrap: 0,
      winchTokens: 0,
      currentBiomeId: 'peninsula',
      selectedBaitId: 'worm',
      upgrades: {
        reelStrength: 1,
        castRange: 1,
        baitPotency: 1,
        autoEfficiency: 1,
      },
      biomeWinches: defaultBiomeWinches,
      activeQuests: [
        this.generateQuestFromTemplate(0),
        this.generateQuestFromTemplate(1),
        this.generateQuestFromTemplate(2),
      ],
      inventory: [],
      lockedChests: [],
      caughtSpecies: {},
      unlockedRods: ['rod_01_driftwood'],
      equippedRodId: 'rod_01_driftwood',
      unlockedReels: ['reel_1'],
      equippedReelId: 'reel_1',
      unlockedLines: ['line_1'],
      equippedLineId: 'line_1',
      unlockedBaits: ['worm'],
      aquariumFish: [],
      boatUnlocked: false,
      chestUnlocked: false,
      donatePackUnlocked: false,
      useDonatBobber: true,
      playerName: '',
      totalGoldEarned: 50,
      highestRarityCaught: 0,
      tutorialStep: 0,
      adBoostExpiresAt: 0,
      lastActiveAt: Date.now(),
      savedCrateItems: [],
    };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      const mergedWinches = { ...defaultBiomeWinches };
      if (parsed.biomeWinches && typeof parsed.biomeWinches === 'object') {
        for (const k of Object.keys(defaultBiomeWinches)) {
          if (parsed.biomeWinches[k]) mergedWinches[k] = normalizeWinchSlotState(parsed.biomeWinches[k]);
        }
      }
      const donatePackUnlocked = Boolean(parsed.donatePackUnlocked);
      const useDonatBobber = parsed.useDonatBobber !== false;
      const unlockedRods = Array.isArray(parsed.unlockedRods) && parsed.unlockedRods.length > 0
        ? Array.from(new Set(['rod_01_driftwood', ...parsed.unlockedRods, ...(donatePackUnlocked ? ['rod_21_imperial_leviathan'] : [])]))
        : ['rod_01_driftwood', ...(donatePackUnlocked ? ['rod_21_imperial_leviathan'] : [])];
      const equippedRodId = unlockedRods.includes(parsed.equippedRodId)
        ? parsed.equippedRodId
        : 'rod_01_driftwood';
      const unlockedReels = Array.isArray(parsed.unlockedReels) && parsed.unlockedReels.length > 0
        ? Array.from(new Set(['reel_1', ...parsed.unlockedReels, ...(donatePackUnlocked ? ['reel_6_royal_dragon'] : [])]))
        : ['reel_1', ...(donatePackUnlocked ? ['reel_6_royal_dragon'] : [])];
      const equippedReelId = unlockedReels.includes(parsed.equippedReelId)
        ? parsed.equippedReelId
        : 'reel_1';
      const unlockedLines = Array.isArray(parsed.unlockedLines) && parsed.unlockedLines.length > 0
        ? Array.from(new Set(['line_1', ...parsed.unlockedLines, ...(donatePackUnlocked ? ['line_6_enchanted_aether'] : [])]))
        : ['line_1', ...(donatePackUnlocked ? ['line_6_enchanted_aether'] : [])];
      const equippedLineId = unlockedLines.includes(parsed.equippedLineId)
        ? parsed.equippedLineId
        : 'line_1';
      const unlockedBaits = Array.isArray(parsed.unlockedBaits) && parsed.unlockedBaits.length > 0
        ? Array.from(new Set(['worm', ...parsed.unlockedBaits, ...(donatePackUnlocked ? ['donat_lure', 'donat_bait'] : [])]))
        : ['worm', ...(donatePackUnlocked ? ['donat_lure', 'donat_bait'] : [])];
      const selectedBaitId = unlockedBaits.includes(parsed.selectedBaitId)
        ? parsed.selectedBaitId
        : 'worm';
      const migrateSavedItem = (it) => {
        if (!it || typeof it !== 'object') return it;
        const normId = normalizeRarityId(it.rarityId);
        const tier = RARITY_TIERS.find((r) => r.id === normId) || RARITY_TIERS[1];
        const idx = Math.max(0, RARITY_TIERS.findIndex((r) => r.id === tier.id));
        return {
          ...it,
          rarityId: tier.id,
          rarityName: tier.name,
          rarityColor: tier.color,
          rarityIndex: idx,
          stars: tier.stars,
        };
      };
      const rawInventory = Array.isArray(parsed.inventory) ? parsed.inventory.map(migrateSavedItem) : [];
      const rawCrate = Array.isArray(parsed.savedCrateItems) ? parsed.savedCrateItems.map(migrateSavedItem) : [];
      return {
        ...defaults,
        ...parsed,
        selectedBaitId,
        upgrades: { ...defaults.upgrades, ...(parsed.upgrades || {}) },
        biomeWinches: mergedWinches,
        unlockedRods,
        equippedRodId,
        unlockedReels,
        equippedReelId,
        unlockedLines,
        equippedLineId,
        unlockedBaits,
        activeQuests: Array.isArray(parsed.activeQuests) && parsed.activeQuests.length > 0 ? parsed.activeQuests : defaults.activeQuests,
        inventory: rawInventory,
        savedCrateItems: rawCrate,
        highestRarityCaught: Math.min(RARITY_TIERS.length - 1, Number(parsed.highestRarityCaught) || 0),
        aquariumFish: Array.isArray(parsed.aquariumFish) ? parsed.aquariumFish.slice(0, 3) : [],
        boatUnlocked: Boolean(parsed.boatUnlocked),
        chestUnlocked: Boolean(parsed.chestUnlocked),
        donatePackUnlocked,
        useDonatBobber,
        adBoostExpiresAt: Math.max(0, Number(parsed.adBoostExpiresAt) || 0),
        playerName: typeof parsed.playerName === 'string' ? parsed.playerName : '',
        totalGoldEarned: Math.max(Number(parsed.totalGoldEarned) || 0, Number(parsed.gold) || 0),
      };
    } catch {
      return defaults;
    }
  }

  getActiveBiomeWinch() {
    const bId = this.state.currentBiomeId || 'peninsula';
    if (!this.state.biomeWinches) this.state.biomeWinches = {};
    if (!this.state.biomeWinches[bId] || !this.state.biomeWinches[bId].upgrades) {
      this.state.biomeWinches[bId] = normalizeWinchSlotState(this.state.biomeWinches[bId]);
    }
    return this.state.biomeWinches[bId];
  }

  saveState(forceCloud = false) {
    if (this._skipSaveOnUnload) return;
    try {
      const slimInventory = this.state.inventory.map(({ sprite, ...rest }) => rest);
      const slimCrate = (this.autoSystem?.crateItems || []).map(({ sprite, ...rest }) => rest);
      this.state.lastActiveAt = Date.now();
      this.state.savedCrateItems = slimCrate;
      const payload = JSON.stringify({
        ...this.state,
        inventory: slimInventory,
        savedCrateItems: slimCrate,
        lastActiveAt: this.state.lastActiveAt,
      });
      localStorage.setItem(SAVE_KEY, payload);
      const now = Date.now();
      if (forceCloud || now - (this._lastCloudSaveAt || 0) >= 12_000) {
        this._lastCloudSaveAt = now;
        this.adManager?.saveCloudData?.(SAVE_KEY, payload);
      }
    } catch {
      // Ignore storage quota issues
    }
  }

  // =========================================================================
  // DAY / SUNSET / NIGHT & RAIN WEATHER ENGINE
  // =========================================================================
  computeEnvironmentState() {
    const h = this.timeHours;
    let phaseName = 'day';
    let tintHex = '#101d3b';
    let tintOpacity = 0.0;
    let label = 'Sunny';

    if (h >= 20.5 || h < 5.5) {
      phaseName = 'night';
      tintHex = '#10224a';
      tintOpacity = 0.19;
      label = 'Starry Night';
    } else if (h >= 17.5 && h < 20.5) {
      phaseName = 'sunset';
      tintHex = '#d67432';
      const t = 1 - Math.abs(h - 19.0) / 1.5;
      tintOpacity = 0.12 * Math.max(0.2, t);
      label = 'Golden Sunset';
    } else if (h >= 5.5 && h < 7.5) {
      phaseName = 'dawn';
      tintHex = '#826cb0';
      tintOpacity = 0.10;
      label = 'Misty Dawn';
    }

    if (this.isRaining) {
      if (phaseName === 'day') {
        tintHex = '#1e4260';
        tintOpacity = 0.08;
      }
      label = phaseName === 'night' ? 'Night Rain' : 'Warm Rain';
    }

    const rawH = Math.floor(h) % 24;
    const hh = String(rawH).padStart(2, '0');
    const mm = String(Math.floor((h % 1) * 60 / 10) * 10).padStart(2, '0');

    return {
      hour: this.timeHours,
      phaseName,
      tintHex,
      tintOpacity,
      isRaining: this.isRaining,
      biomeId: this.state.currentBiomeId,
      dayNum: this.dayCount,
      clockStr: `${hh}:${mm}`,
      weatherLabel: label,
      camX: this.camFocus.x,
      camZ: this.camFocus.z,
      playerX: this.player ? this.player.x : 0,
      playerZ: this.player ? this.player.z : 0,
      bobberX: this.player?.bobber ? this.player.bobber.x : 0,
      bobberZ: this.player?.bobber ? this.player.bobber.z : 0,
      bobberActive: !!(this.player?.bobber && this.player.bobber.inWater),
    };
  }

  advanceTimeAndWeather() {
    const nextH = this.timeHours + 3.5;
    if (nextH >= 24) this.dayCount += 1;
    this.timeHours = nextH % 24;
    if (Math.random() < 0.42) {
      this.isRaining = !this.isRaining;
    }
    const env = this.computeEnvironmentState();
    this.ui.updateClockHUD(env.clockStr, env.weatherLabel, env.dayNum, env.phaseName);
    this.ui.showToast(`Day ${env.dayNum} • ${env.clockStr} (${env.weatherLabel})`);
  }

  computeFrustumHeight(aspect) {
    // Keep crisp pixel-art proportions across desktop widescreen, tablets, and portrait/landscape phones!
    if (aspect < 1.0) {
      // Portrait phone/tablet: ensure comfortable horizontal world view (~11.4 units) without shrinking sprites
      return Math.max(16.8, Math.min(22.0, 11.4 / Math.max(0.45, aspect)));
    }
    const baseH = 15.6;
    const minVisibleWidth = 24.0;
    const neededH = minVisibleWidth / Math.max(1.0, aspect);
    return Math.max(baseH, Math.min(18.6, neededH));
  }

  initThree() {
    this.scene = new THREE.Scene();
    const aspect = window.innerWidth / window.innerHeight;
    this.frustumHeight = this.computeFrustumHeight(aspect);
    const halfW = (this.frustumHeight * aspect) / 2;
    const halfH = this.frustumHeight / 2;

    this.camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 120);
    this.camFocus = new THREE.Vector3(1.85, 0, -0.35);
    this.updateCameraTransform();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    // Crisp Hybrid 32-Bit HD Buffer (up to 1080p, antialias: false, pixelRatio: 1):
    // Sprites & terrain tiles stay 100% razor-sharp via THREE.NearestFilter,
    // while smooth lighting, glows, God Rays & vignette render silk-smooth at locked 60 FPS!
    this.updatePixelBufferSize = () => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const asp = vw / vh;
      const targetH = Math.max(480, Math.min(1080, Math.round(vh * Math.min(2, window.devicePixelRatio || 1))));
      const targetW = Math.max(360, Math.round(targetH * asp));
      this.viewportAspect = asp;
      this.frustumHeight = this.computeFrustumHeight(asp);
      this.camera.left = (-this.frustumHeight * asp) / 2;
      this.camera.right = (this.frustumHeight * asp) / 2;
      this.camera.top = this.frustumHeight / 2;
      this.camera.bottom = -this.frustumHeight / 2;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(targetW, targetH, false);
    };
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.updatePixelBufferSize();

    window.addEventListener('resize', () => {
      this.updatePixelBufferSize();
    });
  }

  updateCameraTransform() {
    let sx = 0;
    let sz = 0;
    if (this.shakeTimer > 0) {
      // Crisp pixel-stepped retro camera shake
      const step = Math.floor(this.elapsedTime * 36);
      const mag = this.shakeIntensity * Math.min(1, this.shakeTimer * 4);
      sx = (step % 2 === 0 ? 1 : -1) * mag;
      sz = (step % 3 === 0 ? 0.6 : -0.6) * mag;
    }
    this.camera.position.set(this.camFocus.x + sx, 24.0, this.camFocus.z + 20.0 + sz);
    this.camera.lookAt(this.camFocus.x + sx, 0, this.camFocus.z + sz);
  }

  enterCabinInterior() {
    if (!this.catalog.loaded || this.world.isInterior) return;
    this.ui.closeAllModals();
    this.player.cancelFishing();
    this.player.autoWalkTarget = null;
    if (this.player.inBoat) this.player.toggleRowboat();

    this.lake.group.visible = false;
    this.lake.hotspotGroup.visible = false;
    this.autoSystem.group.visible = false;
    this.particles?.clearAll?.();
    this.hoveredCabinKey = null;

    if (Array.isArray(this.state.aquariumFish) && this.state.aquariumFish.length > 3) {
      this.state.aquariumFish = this.state.aquariumFish.slice(0, 3);
    }
    this.world.buildCabinInterior(this.state.aquariumFish || []);
    this.player.x = 0.0;
    this.player.z = 4.65;
    this.player.y = 0.30;
    this.player.facing = 'up';
    this.camFocus.set(0.0, 0, 0.35);
    this.updateCameraTransform();
    this.sfx.playStep();
    this.ui.showToast(t('toast_entered_cabin'));
  }

  exitCabinInterior() {
    if (!this.world.isInterior) return;
    this.ui.closeAllModals();
    this.player.autoWalkTarget = null;

    this.lake.group.visible = true;
    this.lake.hotspotGroup.visible = true;
    this.autoSystem.group.visible = true;
    this.particles?.clearAll?.();
    this.hoveredCabinKey = null;
    if (this.canvas) this.canvas.style.cursor = '';

    const biome = BIOMES.find((b) => b.id === this.state.currentBiomeId) || BIOMES[0];
    this.world.buildBiome(biome, this.autoSystem.crateItems.length > 0, {
      chestUnlocked: Boolean(this.state.chestUnlocked),
      boatUnlocked: Boolean(this.state.boatUnlocked),
    });
    this.player.x = -1.5;
    this.player.z = -2.85;
    this.player.y = 0.30;
    this.player.facing = 'down';
    this.camFocus.set(this.player.x * 0.30 + 0.25, 0, this.player.z * 0.32 - 0.55);
    this.updateCameraTransform();
    this.sfx.playStep();
    this.ui.showToast(t('toast_stepped_outside', { n: tBiome(biome).name }));
    this.maybePlayTransitionInterstitial('exit_cabin');
  }

  toggleAquariumFish(fishId) {
    if (!Array.isArray(this.state.aquariumFish)) this.state.aquariumFish = [];
    this.state.aquariumFish = this.state.aquariumFish.slice(0, 3);
    const idx = this.state.aquariumFish.indexOf(fishId);
    if (idx >= 0) {
      this.state.aquariumFish.splice(idx, 1);
    } else {
      if (this.state.aquariumFish.length >= 3) {
        this.ui.showToast(t('toast_aq_full'));
        return;
      }
      this.state.aquariumFish.push(fishId);
    }
    this.sfx.playSplash(false);
    this.world.refreshCabinAquarium(this.state.aquariumFish);
    this.ui.renderCabinAquariumModal(this.state);
    this.saveState();
  }

  applyBiomeWorld(biomeId) {
    if (!this.catalog.loaded) return;
    const biome = BIOMES.find((b) => b.id === biomeId) || BIOMES[0];
    this.state.currentBiomeId = biome.id;
    this.world.buildBiome(biome, this.autoSystem.crateItems.length > 0, {
      chestUnlocked: Boolean(this.state.chestUnlocked),
      boatUnlocked: Boolean(this.state.boatUnlocked),
    });
    this.lake.populateForBiome(biome);
    this.autoSystem.refreshShorePositions();
  }

  switchBiome(biomeId) {
    const biome = BIOMES.find((b) => b.id === biomeId);
    if (!biome || !this.isBiomeUnlocked(biome)) return;
    this.player.cancelFishing();
    this.applyBiomeWorld(biome.id);
    this.sfx.playPortal();
    this.particles.spawnLootSparkles(this.player.x, this.player.y + 1.4, this.player.z, 8, true);
    this.ui.showToast(t('toast_biome_shift', { n: tBiome(biome).name }));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
    this.maybePlayTransitionInterstitial('biome_shift');
  }

  isBiomeUnlocked(biome) {
    if (biome.index === 0) return true;
    const uniqueCount = Object.keys(this.state.caughtSpecies || {}).length;
    const totalGold = Math.max(Number(this.state.totalGoldEarned) || 0, Number(this.state.gold) || 0);
    if (uniqueCount < biome.unlockSpecies) return false;
    if (biome.unlockGold && totalGold < biome.unlockGold) return false;
    return true;
  }

  getEquippedRod() {
    const id = this.state.equippedRodId || 'rod_01_driftwood';
    return UNIQUE_RODS.find((r) => r.id === id) || UNIQUE_RODS[0];
  }

  getEquippedReel() {
    const id = this.state.equippedReelId || 'reel_1';
    return CRAFTABLE_REELS.find((r) => r.id === id) || CRAFTABLE_REELS[0];
  }

  getEquippedLine() {
    const id = this.state.equippedLineId || 'line_1';
    return CRAFTABLE_LINES.find((l) => l.id === id) || CRAFTABLE_LINES[0];
  }

  getEquippedBaitGear() {
    const id = this.state.selectedBaitId || 'worm';
    return CRAFTABLE_BAITS.find((b) => b.id === id) || CRAFTABLE_BAITS[0];
  }

  syncGearLevels() {
    if (!this.state.upgrades) this.state.upgrades = {};
    this.state.upgrades.reelStrength = this.getEquippedReel().equivLvl || 1;
    this.state.upgrades.castRange = this.getEquippedLine().equivLvl || 1;
    this.state.upgrades.baitPotency = this.getEquippedBaitGear().equivLvl || 1;
  }

  consumeCraftIngredients(recipe) {
    if (!recipe) return true;
    const check = evaluateCraftRecipe(this.state, recipe);
    if (!check.canCraft) return false;

    const removeUids = new Set();
    const reqItems = Array.isArray(recipe.items) ? recipe.items : [];
    for (const req of reqItems) {
      const need = req.count || 1;
      const matches = this.state.inventory
        .filter((it) => it.name === req.name && !removeUids.has(it.uid))
        .sort((a, b) => (a.goldValue || 0) - (b.goldValue || 0));
      for (let i = 0; i < need && i < matches.length; i++) {
        removeUids.add(matches[i].uid);
      }
    }

    this.state.inventory = this.state.inventory.filter((it) => !removeUids.has(it.uid));
    this.state.gold = Math.max(0, (this.state.gold || 0) - (recipe.gold || 0));
    return true;
  }

  craftOrEquipGear(category, itemId) {
    const map = {
      reel: { list: CRAFTABLE_REELS, unlockedKey: 'unlockedReels', equippedKey: 'equippedReelId' },
      line: { list: CRAFTABLE_LINES, unlockedKey: 'unlockedLines', equippedKey: 'equippedLineId' },
      bait: { list: CRAFTABLE_BAITS, unlockedKey: 'unlockedBaits', equippedKey: 'selectedBaitId' },
    }[category];
    if (!map) return;

    const item = map.list.find((x) => x.id === itemId);
    if (!item) return;
    if (!Array.isArray(this.state[map.unlockedKey])) this.state[map.unlockedKey] = [map.list[0].id];

    const owned = this.state[map.unlockedKey].includes(item.id);
    if (owned) {
      if (this.state[map.equippedKey] === item.id) return;
      this.state[map.equippedKey] = item.id;
      this.syncGearLevels();
      this.sfx.playCraft();
      this.ui.showToast(t('toast_gear_equipped', { n: tGear(item).name }));
      this.ui.refreshHUD(this.state, this.autoSystem);
      this.ui.renderShopAndModals(this.state);
      this.saveState();
      return;
    }

    if (!this.consumeCraftIngredients(item.recipe)) return;
    this.state[map.unlockedKey].push(item.id);
    this.state[map.equippedKey] = item.id;
    this.syncGearLevels();
    this.sfx.playCraft();
    this.particles.spawnLootSparkles(this.player.x, this.player.y + 1.4, this.player.z, 9, item.tier >= 4);
    this.ui.showToast(t('toast_gear_crafted', { n: tGear(item).name }));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  buyOrEquipRod(rodId) {
    const rod = UNIQUE_RODS.find((r) => r.id === rodId);
    if (!rod) return;
    if (!Array.isArray(this.state.unlockedRods)) this.state.unlockedRods = ['rod_01_driftwood'];
    const owned = this.state.unlockedRods.includes(rod.id);

    if (owned) {
      if (this.state.equippedRodId === rod.id) return;
      this.state.equippedRodId = rod.id;
      this.sfx.playCraft();
      this.ui.showToast(t('toast_rod_equipped', { n: tRod(rod).name }));
      this.ui.refreshHUD(this.state, this.autoSystem);
      this.ui.renderShopAndModals(this.state);
      this.saveState();
      return;
    }

    if (rod.source === 'shop') {
      if (rod.recipe) {
        if (!this.consumeCraftIngredients(rod.recipe)) return;
      } else {
        const price = rod.price || 0;
        if (this.state.gold < price) return;
        this.state.gold -= price;
      }
      this.state.unlockedRods.push(rod.id);
      this.state.equippedRodId = rod.id;
      this.sfx.playCraft();
      this.particles.spawnLootSparkles(this.player.x, this.player.y + 1.4, this.player.z, 9, true);
      this.ui.showToast(t('toast_rod_bought', { n: tRod(rod).name }));
      this.ui.refreshHUD(this.state, this.autoSystem);
      this.ui.renderShopAndModals(this.state);
      this.saveState();
    }
  }

  checkBestiaryRodUnlocks(showNotify = true) {
    if (!Array.isArray(this.state.unlockedRods)) this.state.unlockedRods = ['rod_01_driftwood'];
    const discovered = Object.keys(this.state.caughtSpecies || {}).length;
    const newlyUnlocked = [];
    for (const rod of UNIQUE_RODS) {
      if (rod.source === 'bestiary' && discovered >= (rod.bestiaryReq || 999)) {
        if (!this.state.unlockedRods.includes(rod.id)) {
          this.state.unlockedRods.push(rod.id);
          newlyUnlocked.push(rod);
        }
      }
    }
    if (showNotify && newlyUnlocked.length > 0) {
      const latest = newlyUnlocked[newlyUnlocked.length - 1];
      this.sfx.playChestOpen();
      this.ui.showToast(t('toast_rod_bestiary', { n: tRod(latest).name }));
    }
    return newlyUnlocked;
  }

  rollFishedUpRod(ctx = {}) {
    if (!Array.isArray(this.state.unlockedRods)) this.state.unlockedRods = ['rod_01_driftwood'];
    const { depthZone = 0, hotspotType = null, isNight = false } = ctx;
    const lockedDrops = UNIQUE_RODS.filter(
      (r) => r.source === 'drop' && !this.state.unlockedRods.includes(r.id)
    );
    if (lockedDrops.length === 0) return null;

    for (const rod of lockedDrops) {
      const rule = rod.dropRule || {};
      let chance = 0;
      if (rule.kind === 'shallows' && depthZone === 0) chance = rule.chance;
      else if (rule.kind === 'treasure') chance = hotspotType === 'treasure' ? rule.chance : (rule.fallbackChance || 0);
      else if (rule.kind === 'night' && isNight) chance = rule.chance;
      else if (rule.kind === 'deep' && depthZone >= (rule.minZone || 2)) chance = rule.chance;
      else if (rule.kind === 'mid_deep' && depthZone >= (rule.minZone || 1)) chance = rule.chance;
      else if (rule.kind === 'abyss' && depthZone >= (rule.minZone || 3)) chance = rule.chance;

      if (chance > 0 && Math.random() < chance) {
        this.state.unlockedRods.push(rod.id);
        this.sfx.playChestOpen();
        this.particles.spawnLootSparkles(this.player.x, this.player.y + 1.5, this.player.z, 12, true);
        this.ui.showToast(t('toast_rod_fished', { n: tRod(rod).name }));
        return rod;
      }
    }
    return null;
  }

  getTrophyBuffs() {
    const buffs = {
      goldMult: 0,
      biteSpeed: 0,
      safeZone: 0,
      autoSpeed: 0,
      luckBonus: 0,
      reelPower: 0,
      lineStrength: 0,
      castBonus: 0,
      castFlatBonus: 0,
      fishSlow: 0,
      artifactBonus: 0,
      giantBonus: 0,
      rainLuck: 0,
      nightLuck: 0,
      rarityBoost: 0,
    };
    const equippedPieces = [
      this.getEquippedRod(),
      this.getEquippedReel(),
      this.getEquippedLine(),
      this.getEquippedBaitGear(),
    ];
    for (const piece of equippedPieces) {
      const b = piece?.bonuses;
      if (!b) continue;
      if (b.goldMult)      buffs.goldMult += b.goldMult;
      if (b.biteSpeed)     buffs.biteSpeed += b.biteSpeed;
      if (b.safeZone)      buffs.safeZone += b.safeZone;
      if (b.reelPower)     buffs.reelPower += b.reelPower;
      if (b.lineStrength)  buffs.lineStrength += b.lineStrength;
      if (b.luckBonus)     buffs.luckBonus += b.luckBonus;
      if (b.castBonus)     buffs.castFlatBonus += b.castBonus;
      if (b.fishSlow)      buffs.fishSlow += b.fishSlow;
      if (b.artifactBonus) buffs.artifactBonus += b.artifactBonus;
      if (b.giantBonus)    buffs.giantBonus += b.giantBonus;
      if (b.rainLuck)      buffs.rainLuck += b.rainLuck;
      if (b.nightLuck)     buffs.nightLuck += b.nightLuck;
      if (b.rarityBoost)   buffs.rarityBoost += b.rarityBoost;
    }
    const comboMult = this.fishingCombo?.mult || 1.0;
    if (comboMult > 1.0) {
      buffs.luckBonus += (comboMult - 1.0) * 0.9;
    }
    if (this.state.donatePackUnlocked) {
      // Seafarer's Medallion + Gilded Crown Bobber + Sovereign's Tackle Box permanent passives
      buffs.goldMult += 0.35;
      buffs.luckBonus += 0.40;
      buffs.rarityBoost += 0.20;
      buffs.biteSpeed += 0.25;
      buffs.autoSpeed += 0.50;
    }
    if (this.adManager?.isLuckBoostActive()) {
      buffs.luckBonus += 1.25;
      buffs.rarityBoost += 0.35;
      buffs.biteSpeed += 0.50;
      buffs.goldMult += 0.25;
    }
    return buffs;
  }

  async buyDonatePack() {
    if (this.state.donatePackUnlocked) {
      this.equipDonatePack();
      return;
    }
    if (await this.restoreDonatePack()) return;

    const result = await this.adManager.purchaseDonatePack();
    if (!result.purchased) {
      if (result.reason === 'NON_CONSUMABLE_ALREADY_OWNED' && await this.restoreDonatePack()) return;
      if (result.reason === 'UNAVAILABLE') {
        this.ui.showToast(t('toast_donat_unavailable'));
      } else if (result.reason !== 'USER_CANCELLED' && result.reason !== 'IN_PROGRESS') {
        console.warn('Pikabu Games purchase failed', result.reason);
        this.ui.showToast(t('toast_donat_failed'));
      }
      return;
    }
    this.grantDonatePack();
  }

  async restoreDonatePack() {
    if (!this.state.donatePackUnlocked && await this.adManager.hasDonatePackPurchase()) {
      this.grantDonatePack();
    }
    return this.state.donatePackUnlocked;
  }

  grantDonatePack() {
    if (this.state.donatePackUnlocked) return;

    this.state.donatePackUnlocked = true;
    this.state.useDonatBobber = true;
    this.state.gold = (this.state.gold || 0) + DONATE_PACK_GOLD_BONUS;
    this.state.totalGoldEarned = Math.max(this.state.totalGoldEarned || 0, this.state.gold);

    const ensure = (arrKey, items) => {
      if (!Array.isArray(this.state[arrKey])) this.state[arrKey] = [];
      for (const id of items) {
        if (!this.state[arrKey].includes(id)) this.state[arrKey].push(id);
      }
    };
    ensure('unlockedRods', ['rod_21_imperial_leviathan']);
    ensure('unlockedReels', ['reel_6_royal_dragon']);
    ensure('unlockedLines', ['line_6_enchanted_aether']);
    ensure('unlockedBaits', ['donat_lure', 'donat_bait']);

    this.state.equippedRodId = 'rod_21_imperial_leviathan';
    this.state.equippedReelId = 'reel_6_royal_dragon';
    this.state.equippedLineId = 'line_6_enchanted_aether';
    this.state.selectedBaitId = 'donat_lure';
    this.saveState(true);
    this.syncGearLevels();
    if (this.autoSystem) this.autoSystem.donateCrateMult = 1.5;
    this.player?.setDonatBobberEnabled?.(true);

    this.sfx.playChestOpen();
    this.particles?.spawnLootSparkles?.(this.player.x, this.player.y + 1.4, this.player.z, 14, true);
    this.ui.showToast(t('toast_donat_unlocked'));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.ui.renderDonateModal(this.state);
  }

  equipDonatePack() {
    if (!this.state.donatePackUnlocked) return;
    this.state.equippedRodId = 'rod_21_imperial_leviathan';
    this.state.equippedReelId = 'reel_6_royal_dragon';
    this.state.equippedLineId = 'line_6_enchanted_aether';
    if (this.state.selectedBaitId !== 'donat_lure' && this.state.selectedBaitId !== 'donat_bait') {
      this.state.selectedBaitId = 'donat_lure';
    }
    this.state.useDonatBobber = true;
    this.syncGearLevels();
    this.player?.setDonatBobberEnabled?.(true);
    this.sfx.playCraft();
    this.ui.showToast(t('toast_donat_equipped'));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.ui.renderDonateModal(this.state);
    this.saveState();
  }

  toggleDonateBobber() {
    if (!this.state.donatePackUnlocked) return;
    this.state.useDonatBobber = !(this.state.useDonatBobber !== false);
    this.player?.setDonatBobberEnabled?.(this.state.useDonatBobber);
    this.sfx.playCraft();
    this.ui.renderDonateModal(this.state);
    this.saveState();
  }

  isPlayerBusyForAd() {
    const st = this.player?.state;
    return (
      Boolean(this.adManager?.isAdActive) ||
      st === FISHING_STATES.CASTING ||
      st === FISHING_STATES.NIBBLING ||
      st === FISHING_STATES.FIGHTING ||
      st === FISHING_STATES.REELING
    );
  }

  maybePlayTransitionInterstitial(reason) {
    if (!this.adManager || this.state.donatePackUnlocked) return;
    this.adManager.tryShowInterstitial(reason, { isBusy: this.isPlayerBusyForAd() });
  }

  async activateAdBoost() {
    if (!this.adManager) return;
    const res = await this.adManager.showRewarded('lucky_boost', {
      rewardLabel: t('ad_reward_boost'),
    });
    if (!res.rewarded) {
      this.ui.showToast(t('toast_ad_cancelled'));
      return;
    }
    this.state.adBoostExpiresAt = this.adManager.activateLuckBoost();
    this.sfx.playChestOpen();
    this.particles.spawnLootSparkles(this.player.x, this.player.y + 1.4, this.player.z, 10, true);
    this.ui.showToast(t('toast_ad_boost_on'));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
  }

  resetFishingCombo() {
    if (!this.fishingCombo || this.fishingCombo.streak <= 0) return;
    this.fishingCombo = { streak: 0, mult: 1.0, timer: 0, maxTimer: 14.0 };
    this.ui?.updateComboHUD(0, 1.0, { broken: true });
  }

  // =========================================================================
  // LOOT ROUTING: KEYS, LOCKED CHESTS, TREASURE MAPS, QUESTS & TROPHIES!
  // =========================================================================
  processCaughtItemRouting(item, showVerboseToast = true) {
    // Update Accepted Fisherman Quest Progress!
    (this.state.activeQuests || []).forEach((q) => {
      if (!q.accepted) return;
      const tpl = QUEST_TEMPLATES.find((t) => t.type === q.type);
      if (tpl && tpl.match(item) && q.progress < q.target) {
        q.progress += 1;
        if (q.progress === q.target && showVerboseToast) {
          this.ui.showToast(t('toast_quest_ready', { t: tQuest(q).title }));
        }
      }
    });

    // Bestiary & Trophy Check
    const prev = this.state.caughtSpecies[item.itemId];
    this.state.caughtSpecies[item.itemId] = {
      count: (prev ? prev.count : 0) + 1,
      maxWeight: Math.max(prev ? prev.maxWeight : 0, item.weightKg),
    };
    if (item.rarityIndex > this.state.highestRarityCaught) {
      this.state.highestRarityCaught = item.rarityIndex;
    }

    // Unlock Bestiary milestone rods automatically if threshold reached
    this.checkBestiaryRodUnlocks(showVerboseToast);

    // Treasure Map bottle spawns a Golden Treasure Whirlpool + bonus gold; all other relics go straight into inventory!
    if (item.artifactRole === 'map') {
      const hs = this.lake.spawnHotspot('treasure');
      const bonusMapGold = Math.round((item.goldValue || 0) * 0.5);
      this.state.gold += bonusMapGold;
      this.state.totalGoldEarned = (this.state.totalGoldEarned || 0) + bonusMapGold;
      if (showVerboseToast && hs) {
        this.ui.showToast(t('toast_found_map', { n: tItemName(item.name) }));
      }
      return 'map';
    }
    return 'basket';
  }

  handleItemCaught(item) {
    const dest = this.processCaughtItemRouting(item, true);
    if (dest === 'basket') {
      this.state.inventory.push(item);
    }

    // Balatro Fishing Streak Multiplier (steady +0.1x per catch, capped strictly at x3.0; 14s idle timer paused while fishing!)
    if (!this.fishingCombo) this.fishingCombo = { streak: 0, mult: 1.0, timer: 0, maxTimer: 14.0 };
    const isPerfect = Boolean(item._perfectHook || item._sweetCombo);
    const delta = 0.1;
    this.fishingCombo.streak += 1;
    this.fishingCombo.mult = Math.min(3.0, Math.round((this.fishingCombo.mult + delta) * 10) / 10);
    this.fishingCombo.maxTimer = 14.0;
    this.fishingCombo.timer = this.fishingCombo.maxTimer;
    this.ui?.updateComboTimerBar(1.0, true);

    let gotBonusCatch = false;
    if (
      dest === 'basket' &&
      item.category === 'fish' &&
      this.fishingCombo.mult >= 1.5 &&
      !String(item.uid || '').startsWith('qa_')
    ) {
      const bonusChance = Math.min(0.65, (this.fishingCombo.mult - 1.0) * 0.25);
      if (Math.random() < bonusChance) {
        gotBonusCatch = true;
        const extraClone = {
          ...item,
          uid: `${item.uid}_bonus_${Date.now().toString(36)}`,
        };
        this.state.inventory.push(extraClone);
        this.processCaughtItemRouting(extraClone, false);
        this.sfx.playCoin();
      }
    }

    this.ui?.updateComboHUD(this.fishingCombo.streak, this.fishingCombo.mult, {
      delta,
      perfect: isPerfect,
      gotBonusCatch,
    });

    // Tier-Scaled Retro Catch Effects: pixel confetti fountain + starbursts + stepped camera shake!
    const rIdx = item.rarityIndex || 0;
    const isRareOrHigher = rIdx >= 3;
    this.particles.spawnRetroCatchBurst(
      this.player.x,
      this.player.y + 1.35,
      this.player.z,
      rIdx,
      item.rarityColor || '#4f7a8f'
    );
    if (isRareOrHigher) {
      this.shakeTimer = rIdx >= 5 ? 0.42 : 0.24;
      this.shakeIntensity = rIdx >= 5 ? 0.24 : 0.13;
    }

    // Roll for ultra-rare fished-up unique rods on manual catches!
    if (!String(item.uid || '').startsWith('qa_')) {
      const env = this.computeEnvironmentState();
      this.rollFishedUpRod({
        depthZone: this.player?.bobber?.depthZone || 0,
        hotspotType: this.player?.bobber?.hotspotHit?.type || null,
        isNight: env.phaseName === 'night',
      });
    }

    if ((this.state.tutorialStep ?? 0) < 2) {
      this.setTutorialStep(2);
    }

    this.ui.showCatchBanner(item);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
  }

  // =========================================================================
  // QA ANIMATION TESTER HELPERS (All Rarity Catch Animations, Minigame, Chest)
  // =========================================================================
  makeQaSampleItem(tierId) {
    const pool = this.catalog?.lootCatalog || [];
    const matches = pool.filter((p) => p.rarityId === tierId);
    const base = matches.length > 0
      ? matches[Math.floor(Math.random() * matches.length)]
      : pool[0];
    if (!base) return null;
    const tier = RARITY_TIERS.find((r) => r.id === base.rarityId) || RARITY_TIERS[base.rarityIndex || 1] || RARITY_TIERS[1];
    const isHigh = (base.rarityIndex ?? 1) >= 5;
    const size = isHigh
      ? { short: 'ROYAL', weightMult: 3.2, valMult: 2.9 }
      : base.rarityIndex >= 3
        ? { short: 'GIANT', weightMult: 2.1, valMult: 1.75 }
        : { short: 'MED', weightMult: 1.0, valMult: 1.0 };
    return {
      uid: `qa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemId: base.id,
      name: base.name,
      category: base.category,
      sprite: base.sprite,
      rarityId: base.rarityId || tier.id,
      rarityName: base.rarityName || tier.name,
      rarityColor: base.rarityColor || tier.color,
      rarityIndex: base.rarityIndex ?? 1,
      stars: base.stars || tier.stars || 1,
      difficulty: base.difficulty || tier.difficulty || 0.35,
      fightTime: base.fightTime || tier.fightTime || 4.0,
      sizeShort: size.short,
      weightKg: Number((base.baseWeight * size.weightMult).toFixed(2)),
      goldValue: Math.round(base.baseGold * size.valMult),
      artifactRole: null,
      scrapYield: base.scrapYield || 0,
    };
  }

  qaTriggerCatchByTier(tierId) {
    const item = this.makeQaSampleItem(tierId);
    if (!item) return;
    if (this.sfx?.playCatch) this.sfx.playCatch(item.rarityIndex || 0);
    if (this.player?.showTriumphForItem) this.player.showTriumphForItem(item);
    this.handleItemCaught(item);
  }

  qaPlayAllTierAnimations() {
    if (this._qaReelTimers) {
      this._qaReelTimers.forEach((id) => clearTimeout(id));
    }
    const sequence = ['junk', 'common', 'uncommon', 'rare', 'epic', 'mythic', 'legendary'];
    this._qaReelTimers = sequence.map((tierId, idx) =>
      setTimeout(() => this.qaTriggerCatchByTier(tierId), idx * 2300)
    );
    this.ui.showToast(t('qa_playing_all'));
  }

  qaTriggerMinigameDemo() {
    if (this.player.state === FISHING_STATES.FIGHTING) {
      this.player.cancelFishing();
      return;
    }
    const item = this.makeQaSampleItem('legendary') || this.makeQaSampleItem('mythic') || this.makeQaSampleItem('rare');
    if (!item) return;
    this.player.pendingCatch = item;
    if (typeof this.player.enterFightingState === 'function') {
      const buffs = typeof this.getEffectiveTrophyBuffs === 'function' ? this.getEffectiveTrophyBuffs() : null;
      this.player.enterFightingState(this.state.upgrades, buffs, false);
    } else {
      this.player.state = FISHING_STATES.FIGHTING;
      this.player.reel.barPos = 0.25;
      this.player.reel.barWidth = 0.30;
      this.player.reel.fishPos = 0.42;
      this.player.reel.progress = 0.45;
      this.player.reel.comboMult = 1.0;
      this.player.reel.thrashing = false;
    }
  }

  qaFillChestAllTiers() {
    const tiers = ['junk', 'common', 'uncommon', 'rare', 'epic', 'mythic', 'legendary'];
    tiers.forEach((t) => {
      const it = this.makeQaSampleItem(t);
      if (it) this.state.inventory.push(it);
    });
    this.world.setChestOpen(true);
    this.ui.openShop('sell');
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
  }

  qaResetProgress() {
    this._skipSaveOnUnload = true;
    try {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem('riftwater_stats_mode_v1');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  }

  // =========================================================================
  // WINCHES & QUESTS
  // =========================================================================

  buildWinchSlot(slotId) {
    const bId = this.state.currentBiomeId || 'peninsula';
    const slot = this.getActiveBiomeWinch();
    const costs = getBiomeWinchCosts(bId);
    if (!slot || slot.built) return;

    if ((this.state.winchTokens || 0) > 0) {
      this.state.winchTokens -= 1;
    } else if (this.state.gold >= costs.buildCost) {
      this.state.gold -= costs.buildCost;
    } else {
      return;
    }

    slot.built = true;
    this.sfx.playCraft();
    this.particles.spawnLootSparkles(this.player.x, this.player.y + 1.2, this.player.z, 7, false);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  upgradeWinchTrack(slotId, trackId) {
    const bId = this.state.currentBiomeId || 'peninsula';
    const slot = this.getActiveBiomeWinch();
    if (!slot || !slot.built || !slot.upgrades || !(trackId in slot.upgrades)) return;
    const currentStars = slot.upgrades[trackId] || 0;
    if (currentStars >= MAX_AUTO_ROD_STARS) return;

    const cost = getAutoRodUpgradeCost(bId, trackId, currentStars);
    if ((this.state.winchTokens || 0) > 0) {
      this.state.winchTokens -= 1;
    } else if (this.state.gold >= cost) {
      this.state.gold -= cost;
    } else {
      return;
    }

    slot.upgrades[trackId] = currentStars + 1;
    this.sfx.playCoin();
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  acceptFishermanQuest(questId) {
    const q = (this.state.activeQuests || []).find((x) => x.id === questId);
    if (!q || q.accepted) return;
    q.accepted = true;
    if ((this.state.tutorialStep ?? 0) <= 3) this.setTutorialStep(4);
    this.sfx.playCraft();
    this.ui.showToast(t('toast_accepted_quest', { t: tQuest(q).title }));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderFishermanModal(this.state, this.computeEnvironmentState());
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  claimVillageQuest(questId) {
    const idx = this.state.activeQuests.findIndex((q) => q.id === questId);
    if (idx === -1) return;
    const q = this.state.activeQuests[idx];
    if (!q.accepted || q.progress < q.target) return;

    this.state.gold += q.rewardGold;
    this.state.totalGoldEarned = (this.state.totalGoldEarned || 0) + q.rewardGold;
    this.state.scrap = (this.state.scrap || 0) + (q.rewardScrap || 0);
    this.state.keys = (this.state.keys || 0) + (q.rewardKeys || 0);

    // Replace with a fresh fisherman request (unaccepted until picked up)!
    const nextTplIdx = Math.floor(Math.random() * QUEST_TEMPLATES.length);
    this.state.activeQuests[idx] = this.generateQuestFromTemplate(nextTplIdx);

    // Rare secret gift roll from Old Barnaby on quest turn-in!
    const giftedRod = this.rollNpcQuestRodGift();

    this.sfx.playChestOpen();
    this.ui.showToast(t('toast_turned_in', { t: tQuest(q).title, g: q.rewardGold }));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderFishermanModal(this.state, this.computeEnvironmentState(), true, giftedRod);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
    this.maybePlayTransitionInterstitial('quest_claim');
  }

  rollNpcQuestRodGift() {
    if (!Array.isArray(this.state.unlockedRods)) this.state.unlockedRods = ['rod_01_driftwood'];
    const lockedNpcRods = UNIQUE_RODS.filter(
      (r) => r.source === 'npc' && !this.state.unlockedRods.includes(r.id)
    );
    if (lockedNpcRods.length === 0) return null;

    for (const rod of lockedNpcRods) {
      const chance = rod.npcDropChance || 0.025;
      if (Math.random() < chance) {
        this.state.unlockedRods.push(rod.id);
        this.particles.spawnLootSparkles(this.player.x, this.player.y + 1.5, this.player.z, 12, true);
        this.ui.showToast(t('toast_rod_npc', { n: tRod(rod).name }));
        return rod;
      }
    }
    return null;
  }

  selectBait(baitId) {
    const unlocked = Array.isArray(this.state.unlockedBaits) ? this.state.unlockedBaits : ['worm'];
    const b = CRAFTABLE_BAITS.find((x) => x.id === baitId);
    if (!b || !unlocked.includes(b.id)) return;
    this.state.selectedBaitId = b.id;
    this.syncGearLevels();
    this.sfx.playCraft();
    this.ui.showToast(t('toast_equipped_bait', { n: tGear(b).name }));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  async sellAllItems2xWithAd() {
    if (!this.adManager || this.state.inventory.length === 0) return;
    if (this.ui?.syncWorkbenchAutoLocks) {
      this.ui.syncWorkbenchAutoLocks(this.state);
    }
    const locked = this.ui?.lockedFishUids || new Set();
    const hasSellable = this.state.inventory.some((f) => !locked.has(f.uid));
    if (!hasSellable) return;

    const res = await this.adManager.showRewarded('market_sell_2x', {
      rewardLabel: t('ad_reward_sell_2x'),
    });
    if (!res.rewarded) {
      this.ui.showToast(t('toast_ad_cancelled'));
      return;
    }
    this.sellAllItems(2);
  }

  sellAllItems(goldMult = 1) {
    if (this.state.inventory.length === 0) return;
    if (this.ui?.syncWorkbenchAutoLocks) {
      this.ui.syncWorkbenchAutoLocks(this.state);
    }
    const locked = this.ui?.lockedFishUids || new Set();
    const keptUids = new Set(locked);

    const toSell = this.state.inventory.filter((f) => !keptUids.has(f.uid));
    if (toSell.length === 0) return;
    const rawGold = toSell.reduce((sum, f) => sum + f.goldValue, 0);
    const totalGold = Math.round(rawGold * Math.max(1, goldMult));
    const count = toSell.length;
    this.state.gold += totalGold;
    this.state.totalGoldEarned = (this.state.totalGoldEarned || 0) + totalGold;
    this.state.inventory = this.state.inventory.filter((f) => keptUids.has(f.uid));
    this.sfx.playCoin();
    this.ui.showToast(t('toast_sold_all', { c: count, g: totalGold.toLocaleString() }));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
    if (goldMult === 1) {
      this.maybePlayTransitionInterstitial('market_sell');
    }
  }

  sellSingleItem(uid) {
    const idx = this.state.inventory.findIndex((f) => f.uid === uid);
    if (idx === -1) return;
    const [item] = this.state.inventory.splice(idx, 1);
    this.state.gold += item.goldValue;
    this.state.totalGoldEarned = (this.state.totalGoldEarned || 0) + item.goldValue;
    this.sfx.playCoin();
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  savePlayerName(name) {
    const cleaned = String(name || '').trim().slice(0, 20);
    if (!cleaned) return;
    this.state.playerName = cleaned;
    this.saveState();
    this.ui.showToast(t('toast_nick_saved', { n: cleaned }));
    this.ui.renderLeaderboardModal(this.state);
    // Optional Pikabu / Cloudflare remote leaderboard sync hook
    const apiUrl = typeof window !== 'undefined' ? window.RIFTWATER_LEADERBOARD_API : null;
    if (apiUrl) {
      fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleaned,
          gold: Math.max(this.state.gold || 0, this.state.totalGoldEarned || 0),
          species: Object.keys(this.state.caughtSpecies || {}).length,
        }),
      }).catch(() => {});
    }
  }

  openAutoCatchModal() {
    const cap = this.autoSystem.getCrateCapacity(this.state.upgrades?.autoEfficiency || 1, this.getActiveBiomeWinch());
    this.ui.openAutoCatchModal(this.state, this.autoSystem.crateItems, cap);
  }

  async sellAllCrate2xWithAd() {
    if (!this.adManager || !this.autoSystem?.crateItems?.length) return;
    const res = await this.adManager.showRewarded('crate_sell_2x', {
      rewardLabel: t('ad_reward_sell_2x'),
    });
    if (!res.rewarded) {
      this.ui.showToast(t('toast_ad_cancelled'));
      return;
    }
    this.collectAutocatchCrate(false, 'sell', 2);
  }

  collectAutocatchCrate(silentIfEmpty = false, mode = 'inventory', goldMult = 1) {
    const items = this.autoSystem.collectCrate();
    if (!items || items.length === 0) {
      if (!silentIfEmpty) {
        this.ui.showToast(t('toast_crate_empty'));
      }
      return;
    }

    let totalCoins = 0;
    const mult = Math.max(1, goldMult);
    items.forEach((it) => {
      const dest = this.processCaughtItemRouting(it, false);
      if (dest === 'map') {
        totalCoins += Math.round((Number(it.goldValue) || 0) * 0.5 * mult);
        return;
      }
      const val = Math.round((Number(it.goldValue) || 0) * (mode === 'sell' ? mult : 1));
      totalCoins += val;
      if (mode === 'sell') {
        this.state.gold += val;
        this.state.totalGoldEarned = (this.state.totalGoldEarned || 0) + val;
      } else {
        this.state.inventory.push(it);
      }
    });

    this.sfx.playCoin();
    this.world.refreshCrateVisual(false);
    const landmarks = getLandmarksForBiome(this.state.currentBiomeId);
    const chestLm = landmarks.chest || { x: 1.35, z: -0.85 };
    this.particles.spawnLootSparkles(chestLm.x, 1.3, chestLm.z, 6, false);

    if (mode === 'sell') {
      this.ui.showToast(t('toast_autocatch_sold', { c: items.length, g: totalCoins.toLocaleString() }));
    } else {
      this.ui.showToast(t('toast_autocatch_collected', { c: items.length, g: totalCoins.toLocaleString() }));
    }
    this.ui.refreshHUD(this.state, this.autoSystem);
    if (this.ui.modalAutoCatch && !this.ui.modalAutoCatch.classList.contains('hidden')) {
      const cap = this.autoSystem.getCrateCapacity(this.state.upgrades?.autoEfficiency || 1, this.getActiveBiomeWinch());
      this.ui.renderAutoCatchModal(this.state, this.autoSystem.crateItems, cap);
    }
    this.ui.renderShopAndModals(this.state);
    this.saveState();
    if (goldMult === 1 && !silentIfEmpty) {
      this.maybePlayTransitionInterstitial('crate_collect');
    }
  }

  // Finds nearest physical interactable for the active biome!
  getNearestInteractable() {
    const biomeId = this.state.currentBiomeId;
    const boatPrompt = this.player.isNearRowboatPrompt(biomeId, Boolean(this.state.boatUnlocked));
    if (this.player.inBoat) {
      if (boatPrompt) return boatPrompt;
      // Allow building/configuring the Island Auto-Rod right from the boat when sailing beside the island!
      const islandWinch = this.autoSystem.getNearestWinchSlot(this.player.x, this.player.z, biomeId, true);
      if (islandWinch) {
        const st = this.getActiveBiomeWinch();
        return {
          key: `winch_${islandWinch.id}`,
          x: islandWinch.fixedX ?? islandWinch.standX,
          z: islandWinch.z ?? islandWinch.standZ,
          promptHeight: 2.1,
          label: st?.built ? t('lm_winch_config') : t('lm_winch_build'),
        };
      }
      return null;
    }

    let best = null;
    let bestDist = Infinity;

    if (boatPrompt) {
      const targetX = this.state.boatUnlocked ? BOAT_DOCK_POS.pierStandX : 2.25;
      const targetZ = this.state.boatUnlocked ? BOAT_DOCK_POS.pierStandZ : 1.40;
      const db = Math.hypot(this.player.x - targetX, this.player.z - targetZ);
      bestDist = db;
      best = {
        ...boatPrompt,
        x: this.state.boatUnlocked ? BOAT_DOCK_POS.x : 2.25,
        z: this.state.boatUnlocked ? BOAT_DOCK_POS.z : 1.40,
        promptHeight: 1.55,
      };
    }

    const winchSlot = this.autoSystem.getNearestWinchSlot(this.player.x, this.player.z, biomeId);
    if (winchSlot) {
      const dw = Math.hypot(this.player.x - winchSlot.standX, this.player.z - winchSlot.standZ);
      if (dw < bestDist) {
        bestDist = dw;
        const st = this.getActiveBiomeWinch();
        best = {
          key: `winch_${winchSlot.id}`,
          x: winchSlot.rigX ?? winchSlot.standX,
          z: winchSlot.rigZ ?? winchSlot.standZ,
          promptHeight: 2.1,
          label: st?.built ? t('lm_winch_config') : t('lm_winch_build'),
        };
      }
    }

    if (this.world.isInterior) {
      const cabLandmarks = getCabinLandmarks();
      let cabBest = null;
      let cabDist = Infinity;
      for (const [key, lm] of Object.entries(cabLandmarks)) {
        const d = Math.hypot(this.player.x - lm.x, this.player.z - lm.z);
        if (d <= lm.interactRadius && d < cabDist) {
          cabDist = d;
          cabBest = { key, ...lm };
        }
      }
      return cabBest;
    }

    const landmarks = getLandmarksForBiome(biomeId);
    for (const [key, lm] of Object.entries(landmarks)) {
      const d = Math.hypot(this.player.x - lm.x, this.player.z - lm.z);
      if (d <= lm.interactRadius && d < bestDist) {
        bestDist = d;
        const resolvedLabel =
          key === 'chest' && !this.state.chestUnlocked
            ? t('lm_chest_buy', { c: CHEST_PURCHASE_COST.toLocaleString() })
            : lm.label;
        best = { key, ...lm, label: resolvedLabel };
      }
    }
    return best;
  }

  interactWithTargetKey(key) {
    if (key === 'boat') {
      if (this.player.inBoat) {
        this.player.toggleRowboat();
        return;
      }
      if (!this.state.boatUnlocked) {
        if ((this.state.gold || 0) < BOAT_PURCHASE_COST) {
          this.ui.showToast(t('toast_boat_need_gold', { c: BOAT_PURCHASE_COST.toLocaleString() }));
          return;
        }
        this.state.gold -= BOAT_PURCHASE_COST;
        this.state.boatUnlocked = true;
        this.world.setBoatUnlocked(true);
        this.sfx.playChestOpen();
        this.particles.spawnLootSparkles(BOAT_DOCK_POS.x, 1.0, BOAT_DOCK_POS.z, 12, true);
        this.ui.showToast(t('toast_boat_bought'));
        this.ui.refreshHUD(this.state, this.autoSystem);
        this.saveState();
        this.player.toggleRowboat();
        return;
      }
      this.player.toggleRowboat();
    } else if (key.startsWith('winch_')) {
      const slotId = Number(key.split('_')[1]);
      this.ui.openWinchModal(slotId);
    } else if (key === 'fisherman') {
      if ((this.state.tutorialStep ?? 0) === 3) this.setTutorialStep(4);
      this.ui.openFishermanModal(this.state, this.computeEnvironmentState());
    } else if (key === 'pier_sign') {
      this.ui.openCatchOddsModal({
        state: this.state,
        envState: this.computeEnvironmentState(),
        lake: this.lake,
        trophyBuffs: this.getTrophyBuffs(),
      });
    } else if (key === 'quests') {
      if ((this.state.tutorialStep ?? 0) === 3) this.setTutorialStep(4);
      this.ui.openFishermanModal(this.state, this.computeEnvironmentState(), true);
    } else if (key === 'shop') {
      if ((this.state.tutorialStep ?? 0) === 2) this.setTutorialStep(3);
      this.enterCabinInterior();
    } else if (key === 'cabin_exit') {
      this.exitCabinInterior();
    } else if (key === 'cabin_workbench') {
      this.ui.openShop('workbench');
    } else if (key === 'cabin_rods') {
      this.ui.openShop('rods');
    } else if (key === 'cabin_bestiary') {
      this.ui.openShop('codex');
    } else if (key === 'cabin_leaderboard') {
      this.ui.openLeaderboardModal(this.state);
    } else if (key === 'cabin_chest') {
      this.world.setChestOpen(true);
      this.ui.openShop('sell');
    } else if (key === 'cabin_aquarium') {
      this.ui.openCabinAquariumModal(this.state);
    } else if (key === 'cabin_tv') {
      this.ui.openCabinTvModal(this.computeEnvironmentState());
    } else if (key === 'cabin_clock') {
      this.advanceTimeAndWeather();
    } else if (key === 'cabin_window') {
      const env = this.computeEnvironmentState();
      this.ui.showToast(t('toast_window_view', { d: env.dayNum, w: tWeather(env.weatherLabel), t: env.clockStr }));
    } else if (key === 'portal') {
      this.ui.openPortalModal();
    } else if (key === 'chest' || key === 'crate') {
      if (!this.state.chestUnlocked) {
        if ((this.state.gold || 0) < CHEST_PURCHASE_COST) {
          this.ui.showToast(t('toast_chest_need_gold', { c: CHEST_PURCHASE_COST.toLocaleString() }));
          return;
        }
        this.state.gold -= CHEST_PURCHASE_COST;
        this.state.chestUnlocked = true;
        this.world.setChestUnlocked(true);
        this.world.setChestOpen(true);
        this.sfx.playChestOpen();
        this.particles.spawnLootSparkles(0.35, 1.3, -3.57, 12, true);
        this.ui.showToast(t('toast_chest_bought'));
        this.ui.openShop('sell');
        this.ui.refreshHUD(this.state, this.autoSystem);
        this.saveState();
        return;
      }
      this.world.setChestOpen(true);
      this.ui.openShop('sell');
    }
  }

  bindInputs() {
    // Enable clean touch HUD automatically on mobile/touch viewports or first touch interaction
    const syncTouchBodyClass = () => {
      const isCoarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const isMobileVw = window.innerWidth <= 900 || window.innerHeight <= 520;
      document.body.classList.toggle('has-touch-controls', Boolean(isCoarse || isMobileVw || this._sawTouchInput));
    };
    syncTouchBodyClass();
    window.addEventListener('resize', syncTouchBodyClass);
    window.addEventListener('touchstart', () => {
      if (!this._sawTouchInput) {
        this._sawTouchInput = true;
        syncTouchBodyClass();
      }
    }, { passive: true, once: true });

    // Unlock WebAudio & start cozy harbor background music on first user gesture
    const startAmbientOnGesture = () => {
      if (this.sfx?.isMusicEnabled?.()) {
        this.sfx.startMusic();
      }
    };
    window.addEventListener('pointerdown', startAmbientOnGesture, { once: true, passive: true });
    window.addEventListener('keydown', startAmbientOnGesture, { once: true, passive: true });

    // Allow holding LMB or touch directly on the fishing minigame bezel/gauge to reel smoothly!
    const minigameEl = document.getElementById('minigame-overlay');
    minigameEl?.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (this.player.state === FISHING_STATES.FIGHTING) {
        e.preventDefault();
        e.stopPropagation();
        this.player.holdingAction = true;
      }
    });

    // Multi-touch Virtual Joystick (Bottom-Left) for walking & boat steering
    const joystickEl = document.getElementById('touch-joystick');
    const stickKnobEl = document.getElementById('touch-stick-knob');
    let joyPointerId = null;
    const resetJoystick = () => {
      joyPointerId = null;
      this.player.touchMoveX = 0;
      this.player.touchMoveZ = 0;
      if (stickKnobEl) stickKnobEl.style.transform = 'translate(-50%, -50%)';
      joystickEl?.classList.remove('is-active');
    };
    const updateJoystickFromEvent = (e) => {
      if (!joystickEl) return;
      const rect = joystickEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(24, rect.width * 0.38);
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clampDist = Math.min(maxR, dist);
      const ang = dist > 0 ? Math.atan2(dy, dx) : 0;
      const kx = Math.cos(ang) * clampDist;
      const ky = Math.sin(ang) * clampDist;
      if (stickKnobEl) {
        stickKnobEl.style.transform = `translate(calc(-50% + ${Math.round(kx)}px), calc(-50% + ${Math.round(ky)}px))`;
      }
      const norm = dist / maxR;
      if (norm < 0.16) {
        this.player.touchMoveX = 0;
        this.player.touchMoveZ = 0;
      } else {
        this.player.touchMoveX = Math.cos(ang) * Math.min(1, norm);
        this.player.touchMoveZ = Math.sin(ang) * Math.min(1, norm);
      }
    };
    joystickEl?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._sawTouchInput = true;
      syncTouchBodyClass();
      if (this.ui.isAnyModalOpen()) return;
      joyPointerId = e.pointerId;
      joystickEl.classList.add('is-active');
      try { joystickEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      updateJoystickFromEvent(e);
    });
    joystickEl?.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPointerId) return;
      e.preventDefault();
      updateJoystickFromEvent(e);
    });
    joystickEl?.addEventListener('pointerup', (e) => {
      if (e.pointerId === joyPointerId) resetJoystick();
    });
    joystickEl?.addEventListener('pointercancel', (e) => {
      if (e.pointerId === joyPointerId) resetJoystick();
    });

    // Right-thumb Primary Action Pad (Cast / Hook / Hold-to-Reel) + Contextual [E] Interact Pad
    const touchActionBtn = document.getElementById('touch-action-btn');
    let actionPointerId = null;
    touchActionBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._sawTouchInput = true;
      syncTouchBodyClass();
      if (this.ui.isAnyModalOpen()) return;
      actionPointerId = e.pointerId;
      touchActionBtn.classList.add('is-pressed');
      try { touchActionBtn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      this.player.holdingAction = true;
      this.handlePrimaryActionDown(0, null);
    });
    const endTouchAction = (e) => {
      if (e.pointerId !== actionPointerId) return;
      actionPointerId = null;
      touchActionBtn?.classList.remove('is-pressed');
      this.player.holdingAction = false;
      this.handlePrimaryActionUp();
    };
    touchActionBtn?.addEventListener('pointerup', endTouchAction);
    touchActionBtn?.addEventListener('pointercancel', endTouchAction);

    const touchInteractBtn = document.getElementById('touch-interact-btn');
    touchInteractBtn?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    touchInteractBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.ui.isAnyModalOpen()) return;
      const near = this.getNearestInteractable();
      if (near) this.interactWithTargetKey(near.key);
    });

    window.addEventListener('keydown', (e) => {
      const activeTag = document.activeElement?.tagName;
      const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

      if (isTyping && e.code !== 'Escape') {
        return;
      }

      this.player.keys[e.code] = true;

      if (e.code === 'Backquote') {
        e.preventDefault();
        this.ui.toggleDevPanel();
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (this.ui.mainMenuOverlay && !this.ui.mainMenuOverlay.classList.contains('hidden')) {
          this.ui.closeMainMenu();
          this.ui.renderTutorial(this.state.tutorialStep ?? 0);
          return;
        }
        if (this.ui.cinemaFX?.active) { this.ui.cinemaFX.hide(); return; }
        if (this.ui.isAnyModalOpen()) { this.ui.closeAllModals(); return; }
        if (this.ui.qaDrawer && !this.ui.qaDrawer.classList.contains('hidden')) {
          this.ui.qaDrawer.classList.add('hidden');
          return;
        }
        if (this.ui.devPanel && !this.ui.devPanel.classList.contains('hidden')) {
          this.ui.toggleDevPanel();
          return;
        }
        if (this.player.state !== FISHING_STATES.IDLE && this.player.state !== FISHING_STATES.WALKING) {
          this.player.cancelFishing();
          return;
        }
        this.ui.openMainMenu(this.state);
        return;
      }

      if (this.ui.cinemaFX?.active) {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          this.ui.cinemaFX.hide();
        }
        return;
      }

      if (this.ui.isAnyModalOpen()) return;

      if (e.code === 'KeyE') {
        const near = this.getNearestInteractable();
        if (near) this.interactWithTargetKey(near.key);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.handlePrimaryActionDown(0, null);
        this.player.holdingAction = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.player.keys[e.code] = false;
      if (e.code === 'Space') {
        this.player.holdingAction = false;
        this.handlePrimaryActionUp();
      }
    });

    this.canvas.addEventListener('mousemove', (e) => {
      if (!this.world?.isInterior || this.ui.isAnyModalOpen()) {
        if (this.hoveredCabinKey) {
          this.hoveredCabinKey = null;
          this.canvas.style.cursor = '';
        }
        return;
      }
      const worldHit = this.screenToWaterPlane(e.clientX, e.clientY);
      let reachableHover = null;
      if (worldHit) {
        const cabLandmarks = getCabinLandmarks();
        let bestDist = 2.05;
        for (const [key, lm] of Object.entries(cabLandmarks)) {
          const clickD = Math.hypot(worldHit.x - lm.x, worldHit.z - (lm.z - 0.45));
          const playerReach = Math.hypot(this.player.x - lm.x, this.player.z - lm.z);
          if (clickD < bestDist && playerReach <= lm.interactRadius) {
            bestDist = clickD;
            reachableHover = key;
          }
        }
      }
      this.hoveredCabinKey = reachableHover;
      this.canvas.style.cursor = reachableHover ? 'pointer' : '';
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || this.ui.isAnyModalOpen()) return;
      if (e.pointerType === 'touch') {
        this._sawTouchInput = true;
      }
      this.ui.baitPopover.classList.add('hidden');

      const isTutorial = this.state.currentBiomeId === 'peninsula';
      const landmarks = getLandmarksForBiome(this.state.currentBiomeId);

      const worldHit = this.screenToWaterPlane(e.clientX, e.clientY);
      if (this.world.isInterior) {
        if (worldHit) {
          const cabLandmarks = getCabinLandmarks();
          let bestKey = null;
          let bestLm = null;
          let bestDist = 2.05;
          for (const [key, lm] of Object.entries(cabLandmarks)) {
            const d = Math.hypot(worldHit.x - lm.x, worldHit.z - (lm.z - 0.45));
            if (d < bestDist) {
              bestDist = d;
              bestKey = key;
              bestLm = lm;
            }
          }
          if (bestKey && bestLm) {
            const playerDist = Math.hypot(this.player.x - bestLm.x, this.player.z - bestLm.z);
            if (playerDist <= bestLm.interactRadius) {
              // Inside invisible reach radius -> interact immediately!
              this.player.autoWalkTarget = null;
              this.interactWithTargetKey(bestKey);
            } else {
              // Outside reach radius -> walk over to the station first (cannot open from across the room!)
              this.player.walkToPoint(bestLm.standX, bestLm.standZ, null);
            }
            return;
          }
          if (this.world.isWalkable(worldHit.x, worldHit.z)) {
            this.player.walkToPoint(worldHit.x, worldHit.z, null);
          }
        }
        return;
      }

      if (worldHit && (this.player.state === FISHING_STATES.IDLE || this.player.state === FISHING_STATES.WALKING)) {
        // Allow clicking Auto-Rod stands (including the Island Auto-Rod while rowing in the boat!)
        for (const rig of this.autoSystem.rigs) {
          if (Math.hypot(worldHit.x - rig.rigX, worldHit.z - (rig.rigZ - 0.4)) < 1.45) {
            const targetKey = `winch_${rig.def.id}`;
            if (Math.hypot(this.player.x - rig.rigX, this.player.z - rig.rigZ) <= (this.player.inBoat ? 3.2 : 2.25)) {
              this.interactWithTargetKey(targetKey);
              return;
            } else if (!this.player.inBoat) {
              this.player.walkToPoint(rig.def.standX, rig.def.standZ, targetKey);
              return;
            } else {
              this.ui.showToast(t('toast_boat_far'));
              return;
            }
          }
        }

        if (!this.player.inBoat) {
          // Check click on moored Rowboat OR side Pier Boat Signpost
          const clickedBoat =
            Math.hypot(worldHit.x - BOAT_DOCK_POS.x, worldHit.z - BOAT_DOCK_POS.z) < 1.65 ||
            (!this.state.boatUnlocked && Math.hypot(worldHit.x - 2.25, worldHit.z - 1.40) < 1.25);
          if (clickedBoat) {
            const standX = this.state.boatUnlocked ? BOAT_DOCK_POS.pierStandX : 2.25;
            const standZ = this.state.boatUnlocked ? BOAT_DOCK_POS.pierStandZ : 1.25;
            const maxClickDist = this.state.boatUnlocked ? 1.45 : 1.15;
            if (Math.hypot(this.player.x - standX, this.player.z - standZ) <= maxClickDist) {
              this.interactWithTargetKey('boat');
            } else {
              this.player.walkToPoint(standX, standZ, 'boat');
            }
            return;
          }

          // Check click on active Landmarks (Portal, Cabin, Loot Chest, plus Trophy/Quests on Biome 2+)
          // Always open reliably when clicked directly (no getting stuck on benches/lampposts!)
          for (const [key, lm] of Object.entries(landmarks)) {
            const hitRad = key === 'pier_sign' ? 1.05 : 2.45;
            const zOff = key === 'pier_sign' ? 0.35 : 0.7;
            if (Math.hypot(worldHit.x - lm.x, worldHit.z - (lm.z - zOff)) < hitRad) {
              this.player.autoWalkTarget = null;
              this.interactWithTargetKey(key);
              return;
            }
          }

          const hitInWater = worldHit.x > getShoreX(worldHit.z) - 0.2;
          if (!hitInWater && !this.player.canCastFromHere()) {
            if (this.world.isWalkable(worldHit.x, worldHit.z)) {
              this.player.walkToPoint(worldHit.x, worldHit.z, null);
            }
            return;
          }
          if (hitInWater && !this.player.canCastFromHere()) {
            this.player.walkToPoint(5.2, 0.9, null);
            this.ui.showToast(t('toast_walking_pier'));
            return;
          }
          this.lastClickWaterZOffset = hitInWater
            ? Math.max(-3.5, Math.min(3.5, worldHit.z - this.player.z))
            : 0;
        }
      }

      this.player.holdingAction = true;
      this.handlePrimaryActionDown(this.lastClickWaterZOffset, worldHit);
    });

    window.addEventListener('pointermove', (e) => {
      if (this.player.state === FISHING_STATES.CASTING && this.player.castCharging && this.player.holdingAction) {
        const hit = this.screenToWaterPlane(e.clientX, e.clientY);
        if (hit) this.player.setCastAimFromWorld(hit);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.player.holdingAction = false;
      this.handlePrimaryActionUp();
    });

    window.addEventListener('pointercancel', () => {
      this.player.holdingAction = false;
      this.player.touchMoveX = 0;
      this.player.touchMoveZ = 0;
      this.handlePrimaryActionUp();
    });

    window.addEventListener('blur', () => {
      this.player.keys = {};
      this.player.touchMoveX = 0;
      this.player.touchMoveZ = 0;
      this.player.holdingAction = false;
      this.handlePrimaryActionUp();
    });
  }

  screenToWaterPlane(clientX, clientY) {
    this.mouseNDC.x = (clientX / window.innerWidth) * 2 - 1;
    this.mouseNDC.y = -(clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(this.mouseNDC, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.waterPlaneMath, hit) ? hit : null;
  }

  handlePrimaryActionDown(zOffset = 0, aimWorldPoint = null) {
    this.lastClickWaterZOffset = zOffset;
    const st = this.player.state;
    if (st === FISHING_STATES.IDLE || st === FISHING_STATES.WALKING) {
      this.player.beginCastCharge(aimWorldPoint);
    } else if (st === FISHING_STATES.NIBBLING) {
      this.player.triggerHookAttempt(this.state.upgrades, this.getTrophyBuffs());
    }
  }

  handlePrimaryActionUp() {
    if (this.player.state === FISHING_STATES.CASTING && this.player.castCharging) {
      this.player.releaseCastCharge(
        this.state.upgrades,
        this.getTrophyBuffs(),
        this.lastClickWaterZOffset
      );
      if ((this.state.tutorialStep ?? 0) === 0) this.setTutorialStep(1);
    }
  }

  animate() {
    requestAnimationFrame(this.animate);
    if (!this.catalog.loaded) return;
    if (this._isSystemPaused || document.hidden) return;

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsedTime += dt;
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Allow gentle Day/Night & Weather progression across all biomes (paused on Peninsula only during tutorial)
    const allowCycle = this.state.currentBiomeId !== 'peninsula' || (this.state.tutorialStep ?? 0) >= 4;
    if (allowCycle) {
      this.timeHours += dt * 0.08;
      if (this.timeHours >= 24) {
        this.timeHours -= 24;
        this.dayCount = (this.dayCount || 1) + 1;
      }
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 60 + Math.random() * 45;
        const nextRain = Math.random() < 0.30;
        if (nextRain !== this.isRaining) {
          this.isRaining = nextRain;
          this.ui.showToast(this.isRaining ? t('toast_rain_start') : t('toast_rain_end'));
        }
      }
    }

    const nearestForEnv = this.world.isInterior ? this.getNearestInteractable() : null;
    const envState = {
      ...this.computeEnvironmentState(),
      isInterior: Boolean(this.world.isInterior),
      activeCabinKey: this.world.isInterior ? (nearestForEnv?.key || null) : null,
      playerX: this.player.x,
      playerZ: this.player.z,
      viewportAspect: this.viewportAspect || (window.innerWidth / Math.max(1, window.innerHeight)),
    };
    this.ui.updateClockHUD(envState.clockStr, envState.weatherLabel, envState.dayNum, envState.phaseName);
    this._adHudTick = (this._adHudTick || 0) + dt;
    if (this._adHudTick >= 0.5) {
      this._adHudTick = 0;
      this.ui.updateAdBoostHUD();
    }
    if (this.world.chestIsOpen && !this.ui.isAnyModalOpen()) {
      this.world.setChestOpen(false);
    }

    if (this.autoSystem) {
      this.autoSystem.donateCrateMult = this.state.donatePackUnlocked ? 1.5 : 1.0;
    }
    const trophyBuffs = this.getTrophyBuffs();
    const gameContext = {
      gold: this.state.gold,
      upgrades: this.state.upgrades,
      activeWinchSlot: this.getActiveBiomeWinch(),
      selectedBaitId: this.state.selectedBaitId,
      equippedRodId: this.state.equippedRodId || 'rod_01_driftwood',
      useDonatBobber: Boolean(this.state.donatePackUnlocked) && this.state.useDonatBobber !== false,
      boatUnlocked: Boolean(this.state.boatUnlocked),
      trophyBuffs,
      biomeId: this.state.currentBiomeId,
      modalOpen: this.ui.isAnyModalOpen(),
      envState,
    };

    this.player.update(dt, this.elapsedTime, gameContext);
    if (!this.world.isInterior) {
      this.lake.update(dt, this.elapsedTime, this.player.bobber.inWater ? this.player.bobber : null, this.particles, envState);
    }
    this.autoSystem.update(dt, this.elapsedTime, gameContext);
    this.world.update(dt, this.elapsedTime, this.particles, envState);
    this.particles.update(dt);

    // Fishing Combo 14s Idle Decay Timer:
    // - PAUSES while player is actively fishing (casting/waiting/biting/fighting/reeling) or in a modal so you never lose it mechanically!
    // - When 14s idle expires, resets the ENTIRE combo back to x1.0 (0 streak).
    if (this.fishingCombo && this.fishingCombo.streak > 0 && this.fishingCombo.mult > 1.0) {
      const pState = this.player.state;
      const isPaused =
        this.ui.isAnyModalOpen() ||
        (pState !== FISHING_STATES.IDLE && pState !== FISHING_STATES.WALKING);
      const maxT = this.fishingCombo.maxTimer || 14.0;
      if (!isPaused) {
        this.fishingCombo.timer = Math.max(0, (this.fishingCombo.timer ?? maxT) - dt);
        if (this.fishingCombo.timer <= 0) {
          this.fishingCombo = { streak: 0, mult: 1.0, timer: 0, maxTimer: maxT };
          this.ui?.updateComboHUD(0, 1.0, { broken: true });
          this.ui?.updateComboTimerBar(0, false);
        } else {
          this.ui?.updateComboTimerBar(this.fishingCombo.timer / maxT, false);
        }
      } else {
        this.ui?.updateComboTimerBar((this.fishingCombo.timer ?? maxT) / maxT, true);
      }
    }

    // Auto-exit cabin when stepping onto the bottom doorway doormat!
    if (this.world.isInterior && this.player.z >= 5.85 && Math.abs(this.player.x) <= 1.25) {
      this.exitCabinInterior();
    }

    // Tightly frame the cabin interior or outdoor clearing (adapts cleanly for portrait/mobile!)
    const asp = this.viewportAspect || (window.innerWidth / Math.max(1, window.innerHeight));
    const halfW = ((this.frustumHeight || 15.6) * asp) / 2;
    let targetCamX;
    let targetCamZ;
    if (this.world.isInterior) {
      if (halfW < 7.5) {
        const cabSpanX = Math.max(0.8, 7.6 - halfW);
        targetCamX = Math.max(-cabSpanX, Math.min(cabSpanX, this.player.x * 0.65));
      } else {
        targetCamX = this.player.x * 0.14;
      }
      targetCamZ = this.player.z * 0.14 + 0.15;
    } else {
      const isNarrow = halfW < 10.2;
      const minCamX = isNarrow ? Math.min(-2.2, -10.8 + halfW) : -2.2;
      const baseMaxX = this.player.inBoat ? 12.2 : 4.2;
      const maxCamX = isNarrow
        ? Math.max(baseMaxX, (this.player.inBoat ? 16.0 : 8.8) - halfW)
        : baseMaxX;
      const followGain = isNarrow ? 0.85 : 0.30;
      targetCamX = this.player.inBoat
        ? this.player.x * 0.78
        : this.player.x * followGain + (isNarrow ? 0 : 0.25);
      if (this.player.bobber.active) {
        targetCamX = (this.player.x + this.player.bobber.x) * (this.player.inBoat ? 0.48 : (isNarrow ? 0.50 : 0.34)) + (isNarrow ? 0 : 0.30);
      }
      targetCamX = Math.max(minCamX, Math.min(maxCamX, targetCamX));
      targetCamZ = Math.max(-1.6, Math.min(1.8, this.player.z * 0.32 - 0.55));
    }

    this.camFocus.x += (targetCamX - this.camFocus.x) * Math.min(1, dt * 4.5);
    this.camFocus.z += (targetCamZ - this.camFocus.z) * Math.min(1, dt * 4.5);
    this.updateCameraTransform();

    try {
      this.ui.updateDynamicOverlays(dt, this.camera, this.player, this.getNearestInteractable(), this.state);
    } catch (err) {
      console.error('Overlay update error:', err);
    }
    this.renderer.render(this.scene, this.camera);
  }
}

function bootGame() {
  if (window.__RIFTWATER_BOOTED__) return;
  window.__RIFTWATER_BOOTED__ = true;
  try {
    new RetroFishingGame();
  } catch (err) {
    console.error('Riftwater Cove boot failed:', err);
    const errBox = document.createElement('div');
    errBox.style.cssText = 'position:fixed;bottom:12px;left:12px;right:12px;z-index:99999;background:#7f1d1d;color:#fff;padding:10px 14px;border:2px solid #fecaca;border-radius:8px;font:700 13px/1.4 sans-serif;';
    errBox.textContent = `Ошибка запуска игры: ${err?.message || err}`;
    document.body?.appendChild(errBox);
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootGame, { once: true });
} else {
  bootGame();
}
