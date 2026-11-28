import * as THREE from 'three';
import {
  BIOMES,
  BAIT_TYPES,
  WORKBENCH_RECIPES,
  QUEST_TEMPLATES,
  UPGRADE_TRACKS,
  TROPHY_PLAQUES,
  getUpgradeCost,
} from './data/gameData.js';
import { SoundFX } from './audio/SoundFX.js';
import { SheetAssetCatalog } from './gfx/SheetAssetCatalog.js';
import { ParticleSystem } from './world/ParticleSystem.js';
import { WorldBuilder, getLandmarksForBiome, getShoreX } from './world/WorldBuilder.js';
import { LakePopulation } from './entities/LakePopulation.js';
import { PlayerController, FISHING_STATES, BOAT_DOCK_POS } from './entities/PlayerController.js';
import { AutoFisherSystem, WINCH_SLOT_DEFS } from './entities/AutoFisherSystem.js';
import { UIManager } from './ui/UIManager.js';

const SAVE_KEY = 'riftwater_cove_v3_save';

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
      onBuyUpgrade: (id) => this.buyUpgrade(id),
      onSelectBait: (baitId) => this.selectBait(baitId),
      onSellAll: () => this.sellAllItems(),
      onSellOne: (uid) => this.sellSingleItem(uid),
      onSalvageJunk: () => this.salvageAllJunk(),
      onUnlockChest: (uid) => this.unlockSunkenChest(uid),
      onCraftRecipe: (recId) => this.craftWorkbenchRecipe(recId),
      onBuildWinchSlot: (slotId) => this.buildWinchSlot(slotId),
      onUpgradeWinchSlot: (slotId) => this.upgradeWinchSlot(slotId),
      onSetWinchMode: (slotId, modeId) => this.setWinchMode(slotId, modeId),
      onClaimQuest: (qId) => this.claimVillageQuest(qId),
      onAdvanceHour: () => this.advanceTimeAndWeather(),
      onSelectBiome: (biomeId) => this.switchBiome(biomeId),
      onToggleSound: () => this.sfx.toggle(),
      onLoadCustomSheets: (files) => this.handleCustomSheetsUpload(files),
      onRefreshModals: () => this.ui.renderShopAndModals(this.state),
      getTrophyBuffs: () => this.getTrophyBuffs(),
      isBiomeUnlocked: (b) => this.isBiomeUnlocked(b),
      onQaTriggerTier: (tierId) => this.qaTriggerCatchByTier(tierId),
      onQaPlayAllTiers: () => this.qaPlayAllTierAnimations(),
      onQaTriggerMinigame: () => this.qaTriggerMinigameDemo(),
      onQaFillChest: () => this.qaFillChestAllTiers(),
    });

    this.player.onCatchComplete = (item) => this.handleItemCaught(item);
    this.player.onArriveLandmark = (key) => this.interactWithTargetKey(key);
    this.player.onToast = (msg) => this.ui.showToast(msg);
    this.autoSystem.onAutoCatchStored = () => {
      this.world.refreshCrateVisual(this.autoSystem.crateItems.length > 0);
      this.ui.refreshHUD(this.state, this.autoSystem);
    };

    this.raycaster = new THREE.Raycaster();
    this.mouseNDC = new THREE.Vector2();
    this.waterPlaneMath = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.lastClickWaterZOffset = 0;

    this.bindInputs();

    this.clock = new THREE.Clock();
    this.elapsedTime = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    window.__GAME__ = this;

    this.bootstrapAssets();
  }

  async bootstrapAssets() {
    const ok = await this.catalog.loadDefaultSheets();
    if (ok) {
      this.rebuildFromCatalog();
      this.ui.setLoaderStatus('Sheets 1-2-3 Active', false);
    } else {
      this.ui.setLoaderStatus('Select 1, 2, 3 Sprite Sheets (Press `)', false);
    }

    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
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

    this.state.inventory.forEach((it) => {
      const entry = this.catalog.lootCatalog.find((p) => p.id === it.itemId) || this.catalog.lootCatalog[0];
      if (entry) it.sprite = entry.sprite;
    });

    this.applyBiomeWorld(this.state.currentBiomeId);
    this.ui.refreshHUD(this.state, this.autoSystem);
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
      rewardGold: tpl.rewardGold,
      rewardScrap: tpl.rewardScrap,
      rewardKeys: tpl.rewardKeys,
    };
  }

  loadState() {
    const defaults = {
      gold: 75,
      keys: 1,
      scrap: 4,
      winchTokens: 0,
      currentBiomeId: 'peninsula',
      selectedBaitId: 'worm',
      upgrades: {
        reelStrength: 1,
        castRange: 1,
        baitPotency: 1,
        autoEfficiency: 1,
      },
      winchSlots: [
        { built: true,  tier: 1, mode: 'speed' },
        { built: false, tier: 1, mode: 'deep' },
        { built: false, tier: 1, mode: 'treasure' },
        { built: false, tier: 1, mode: 'speed' },
      ],
      activeQuests: [
        this.generateQuestFromTemplate(0),
        this.generateQuestFromTemplate(1),
        this.generateQuestFromTemplate(2),
      ],
      inventory: [],
      lockedChests: [],
      caughtSpecies: {},
      unlockedTrophies: {},
      highestRarityCaught: 0,
    };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        ...parsed,
        upgrades: { ...defaults.upgrades, ...(parsed.upgrades || {}) },
        winchSlots: Array.isArray(parsed.winchSlots) && parsed.winchSlots.length === 4 ? parsed.winchSlots : defaults.winchSlots,
        activeQuests: Array.isArray(parsed.activeQuests) && parsed.activeQuests.length > 0 ? parsed.activeQuests : defaults.activeQuests,
        inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
        lockedChests: Array.isArray(parsed.lockedChests) ? parsed.lockedChests : [],
      };
    } catch {
      return defaults;
    }
  }

  saveState() {
    try {
      const slimInventory = this.state.inventory.map(({ sprite, ...rest }) => rest);
      const slimChests = this.state.lockedChests.map(({ sprite, ...rest }) => rest);
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ ...this.state, inventory: slimInventory, lockedChests: slimChests })
      );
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
    const ampm = rawH >= 12 ? 'PM' : 'AM';
    const h12 = rawH % 12 === 0 ? 12 : rawH % 12;
    const hh = String(h12).padStart(2, '0');
    const mm = String(Math.floor((h % 1) * 60 / 10) * 10).padStart(2, '0');

    return {
      phaseName,
      tintHex,
      tintOpacity,
      isRaining: this.isRaining,
      biomeId: this.state.currentBiomeId,
      dayNum: this.dayCount,
      clockStr: `${hh}:${mm} ${ampm}`,
      weatherLabel: label,
      camX: this.camFocus.x,
      camZ: this.camFocus.z,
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
    this.ui.updateClockHUD(env.clockStr, env.weatherLabel, env.dayNum);
    this.ui.showToast(`Day ${env.dayNum} • ${env.clockStr} (${env.weatherLabel})`);
  }

  computeFrustumHeight(aspect) {
    // Keep crisp pixel-art proportions and NEVER show dark bars above/below the 24-tile tall map!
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
    // Native 32-bit HD Pixel Buffer (height = 540px -> 960x540, +50% sharper unified detail, exact 2x on 1080p!)
    // Guarantees EVERY pixel on screen (terrain, water, pier, trees, NPC, player) shares ONE identical resolution!
    this.updatePixelBufferSize = () => {
      const asp = window.innerWidth / Math.max(1, window.innerHeight);
      const virtH = 540;
      const virtW = Math.max(480, Math.round(virtH * asp));
      this.frustumHeight = this.computeFrustumHeight(asp);
      this.camera.left = (-this.frustumHeight * asp) / 2;
      this.camera.right = (this.frustumHeight * asp) / 2;
      this.camera.top = this.frustumHeight / 2;
      this.camera.bottom = -this.frustumHeight / 2;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(virtW, virtH, false);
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

  applyBiomeWorld(biomeId) {
    if (!this.catalog.loaded) return;
    const biome = BIOMES.find((b) => b.id === biomeId) || BIOMES[0];
    this.state.currentBiomeId = biome.id;
    this.world.buildBiome(biome, this.autoSystem.crateItems.length > 0);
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
    this.ui.showToast(`Rift attuned — Shifted to ${biome.name}`);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
  }

  isBiomeUnlocked(biome) {
    if (biome.index === 0) return true;
    const uniqueCount = Object.keys(this.state.caughtSpecies).length;
    if (uniqueCount >= biome.unlockSpecies) return true;
    if (biome.unlockBossRarity >= 0 && this.state.highestRarityCaught >= biome.unlockBossRarity) return true;
    return false;
  }

  getTrophyBuffs() {
    const buffs = { goldMult: 0, biteSpeed: 0, safeZone: 0, autoSpeed: 0, luckBonus: 0, reelPower: 0, castBonus: 0 };
    TROPHY_PLAQUES.forEach((pl) => {
      if (this.state.unlockedTrophies[pl.id]) {
        buffs[pl.buffKey] = (buffs[pl.buffKey] || 0) + pl.buffVal;
      }
    });
    return buffs;
  }

  // =========================================================================
  // LOOT ROUTING: KEYS, LOCKED CHESTS, TREASURE MAPS, QUESTS & TROPHIES!
  // =========================================================================
  processCaughtItemRouting(item, showVerboseToast = true) {
    // Update Village Quest Progress!
    (this.state.activeQuests || []).forEach((q) => {
      const tpl = QUEST_TEMPLATES.find((t) => t.type === q.type);
      if (tpl && tpl.match(item) && q.progress < q.target) {
        q.progress += 1;
        if (q.progress === q.target && showVerboseToast) {
          this.ui.showToast(`Quest Ready: "${q.title}" — Visit Crossroads Signpost!`);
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

    TROPHY_PLAQUES.forEach((pl) => {
      if (!this.state.unlockedTrophies[pl.id] && pl.check(item)) {
        this.state.unlockedTrophies[pl.id] = {
          fishName: item.name,
          itemId: item.itemId,
          weightKg: item.weightKg,
        };
        if (showVerboseToast) {
          this.ui.showToast(`Trophy Mounted: ${pl.title} (${pl.buffLabel})`);
        }
      }
    });

    // Special Sheet 1 Artifact Roles: Keys, Locked Chests & Treasure Maps!
    if (item.artifactRole === 'key') {
      this.state.keys = (this.state.keys || 0) + 1;
      if (showVerboseToast) this.ui.showToast(`Found ${item.name}! (+1 Chest Key)`);
      return 'key';
    }
    if (item.artifactRole === 'chest') {
      this.state.lockedChests.push(item);
      if (showVerboseToast) this.ui.showToast(`Hauled up ${item.name}! Unlock it inside Angler's Cabin`);
      return 'chest';
    }
    if (item.artifactRole === 'map') {
      const hs = this.lake.spawnHotspot('treasure');
      this.state.gold += Math.round(item.goldValue * 0.5);
      if (showVerboseToast && hs) {
        this.ui.showToast(`${item.name} revealed a Golden Treasure Whirlpool on the lake!`);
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

    // Tier-Scaled Retro Catch Effects: pixel confetti fountain + starbursts + stepped camera shake!
    const rIdx = item.rarityIndex || 0;
    this.particles.spawnRetroCatchBurst(
      this.player.x,
      this.player.y + 1.35,
      this.player.z,
      rIdx,
      item.rarityColor || '#b8c7d4'
    );
    if (rIdx >= 3) {
      this.shakeTimer = rIdx >= 6 ? 0.42 : 0.24;
      this.shakeIntensity = rIdx >= 6 ? 0.24 : 0.13;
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
    const isHigh = base.rarityIndex >= 6;
    const size = isHigh
      ? { short: 'ROYAL', weightMult: 3.2, valMult: 3.8 }
      : base.rarityIndex >= 3
        ? { short: 'GIANT', weightMult: 2.1, valMult: 2.1 }
        : { short: 'MED', weightMult: 1.0, valMult: 1.0 };
    return {
      uid: `qa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      itemId: base.id,
      name: base.name,
      category: base.category,
      sprite: base.sprite,
      rarityId: base.rarityId,
      rarityName: base.rarityName,
      rarityColor: base.rarityColor,
      rarityIndex: base.rarityIndex,
      stars: base.stars,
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
    if (this.sfx?.playCatch) this.sfx.playCatch(item.rarityIndex >= 5);
    this.handleItemCaught(item);
  }

  qaPlayAllTierAnimations() {
    if (this._qaReelTimers) {
      this._qaReelTimers.forEach((id) => clearTimeout(id));
    }
    const sequence = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'celestial', 'chrono', 'eldritch', 'paradox', 'singularity'];
    this._qaReelTimers = sequence.map((tierId, idx) =>
      setTimeout(() => this.qaTriggerCatchByTier(tierId), idx * 2300)
    );
    this.ui.showToast('Playing all 11 rarity catch animations...');
  }

  qaTriggerMinigameDemo() {
    if (this.player.state === FISHING_STATES.FIGHTING) {
      this.player.cancelFishing();
      return;
    }
    const item = this.makeQaSampleItem('eldritch') || this.makeQaSampleItem('rare');
    if (!item) return;
    this.player.pendingCatch = item;
    this.player.state = FISHING_STATES.FIGHTING;
    this.player.reel.barPos = 0.25;
    this.player.reel.barWidth = 0.30;
    this.player.reel.fishPos = 0.42;
    this.player.reel.progress = 0.45;
    this.player.reel.thrashing = false;
  }

  qaFillChestAllTiers() {
    const tiers = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'celestial', 'chrono', 'eldritch', 'paradox', 'singularity'];
    tiers.forEach((t) => {
      const it = this.makeQaSampleItem(t);
      if (it) this.state.inventory.push(it);
    });
    this.world.setChestOpen(true);
    this.ui.openShop('sell');
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
  }

  // =========================================================================
  // CHEST UNLOCKING, JUNK SALVAGING, WORKBENCH CRAFTING, WINCHES & QUESTS
  // =========================================================================
  salvageAllJunk() {
    const junk = this.state.inventory.filter((it) => it.category === 'junk');
    if (junk.length === 0) return;
    const totalScrap = junk.reduce((s, it) => s + (it.scrapYield || 2), 0);
    this.state.inventory = this.state.inventory.filter((it) => it.category !== 'junk');
    this.state.scrap = (this.state.scrap || 0) + totalScrap;
    this.sfx.playCraft();
    this.ui.showToast(`Salvaged ${junk.length} Junk items into +${totalScrap} Scrap Parts!`);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  unlockSunkenChest(uid) {
    if ((this.state.keys || 0) < 1) return;
    const idx = this.state.lockedChests.findIndex((c) => c.uid === uid);
    if (idx === -1) return;

    const [chest] = this.state.lockedChests.splice(idx, 1);
    this.state.keys -= 1;

    const bonusGold = Math.round(chest.goldValue * (1.8 + Math.random() * 1.1));
    const bonusScrap = 3 + Math.floor(Math.random() * 5);
    this.state.gold += bonusGold;
    this.state.scrap = (this.state.scrap || 0) + bonusScrap;

    this.sfx.playChestOpen();
    this.ui.showLevelUpRibbon(`${chest.name}: +${bonusGold}g & +${bonusScrap} Scrap!`, true);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  craftWorkbenchRecipe(recipeId) {
    const rec = WORKBENCH_RECIPES.find((r) => r.id === recipeId);
    if (!rec || (this.state.scrap || 0) < rec.scrapCost) return;

    this.state.scrap -= rec.scrapCost;
    this.sfx.playCraft();

    if (recipeId === 'craft_chum') {
      this.lake.spawnHotspot('frenzy', 7.8 + Math.random() * 2.2, (Math.random() - 0.5) * 3.5, 65);
      this.ui.showToast('Chum scattered! A Boiling Feeding Frenzy erupted off the pier!');
    } else if (recipeId === 'craft_key') {
      this.state.keys = (this.state.keys || 0) + 1;
      this.ui.showToast('Crafted +1 Skeleton Lockpick Key!');
    } else if (recipeId === 'craft_winch_kit') {
      this.state.winchTokens = (this.state.winchTokens || 0) + 1;
      this.ui.showToast('Crafted +1 Winch Gear Kit! Walk to any Winch stake [E] to use');
    } else if (recipeId === 'craft_lure_boost') {
      if (this.state.upgrades.baitPotency < 10) {
        this.state.upgrades.baitPotency += 1;
        const unlockedBait = [...BAIT_TYPES].reverse().find((b) => this.state.upgrades.baitPotency >= b.unlockLvl);
        if (unlockedBait) this.state.selectedBaitId = unlockedBait.id;
        this.ui.showLevelUpRibbon(`Baits & Lures Lv${this.state.upgrades.baitPotency}!`, true);
      } else {
        this.state.gold += 180;
        this.ui.showToast('Bait Mastery maxed — sold artisan bundle for +180g!');
      }
    }

    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  buildWinchSlot(slotId) {
    const def = WINCH_SLOT_DEFS[slotId];
    const slot = this.state.winchSlots[slotId];
    if (!def || !slot || slot.built) return;

    if ((this.state.winchTokens || 0) > 0) {
      this.state.winchTokens -= 1;
    } else if (this.state.gold >= def.buildCost) {
      this.state.gold -= def.buildCost;
    } else {
      return;
    }

    slot.built = true;
    slot.tier = 1;
    this.sfx.playCraft();
    this.particles.spawnLootSparkles(this.player.x, this.player.y + 1.2, this.player.z, 7, false);
    this.ui.showToast(`Built ${def.name}!`);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  upgradeWinchSlot(slotId) {
    const slot = this.state.winchSlots[slotId];
    if (!slot || !slot.built || slot.tier >= 3) return;
    const cost = slot.tier === 1 ? 85 : 190;

    if ((this.state.winchTokens || 0) > 0) {
      this.state.winchTokens -= 1;
    } else if (this.state.gold >= cost) {
      this.state.gold -= cost;
    } else {
      return;
    }

    slot.tier += 1;
    this.sfx.playCoin();
    this.ui.showLevelUpRibbon(`Winch Upgraded to Tier ${slot.tier}!`, slot.tier === 3);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  setWinchMode(slotId, modeId) {
    const slot = this.state.winchSlots[slotId];
    if (!slot || !slot.built) return;
    slot.mode = modeId;
    this.sfx.playCraft();
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  claimVillageQuest(questId) {
    const idx = this.state.activeQuests.findIndex((q) => q.id === questId);
    if (idx === -1) return;
    const q = this.state.activeQuests[idx];
    if (q.progress < q.target) return;

    this.state.gold += q.rewardGold;
    this.state.scrap = (this.state.scrap || 0) + (q.rewardScrap || 0);
    this.state.keys = (this.state.keys || 0) + (q.rewardKeys || 0);

    // Replace with a fresh village request!
    const nextTplIdx = Math.floor(Math.random() * QUEST_TEMPLATES.length);
    this.state.activeQuests[idx] = this.generateQuestFromTemplate(nextTplIdx);

    this.sfx.playChestOpen();
    this.ui.showToast(`Completed "${q.title}"! +${q.rewardGold}g`);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  selectBait(baitId) {
    const b = BAIT_TYPES.find((x) => x.id === baitId);
    if (!b || this.state.upgrades.baitPotency < b.unlockLvl) return;
    this.state.selectedBaitId = b.id;
    this.ui.showToast(`Equipped Bait: ${b.name}`);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
  }

  buyUpgrade(trackId) {
    const track = UPGRADE_TRACKS.find((t) => t.id === trackId);
    if (!track) return;
    const lvl = this.state.upgrades[trackId] || 1;
    if (lvl >= track.maxLevel) return;

    const cost = getUpgradeCost(track, lvl);
    if (this.state.gold < cost) return;

    this.state.gold -= cost;
    const nextLvl = lvl + 1;
    this.state.upgrades[trackId] = nextLvl;

    if (trackId === 'baitPotency') {
      const unlockedBait = [...BAIT_TYPES].reverse().find((b) => nextLvl >= b.unlockLvl);
      if (unlockedBait) this.state.selectedBaitId = unlockedBait.id;
    }

    this.sfx.playCoin();
    this.ui.showLevelUpRibbon(`${track.name} Lv${nextLvl}`, nextLvl >= 4);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  sellAllItems() {
    if (this.state.inventory.length === 0) return;
    const totalGold = this.state.inventory.reduce((sum, f) => sum + f.goldValue, 0);
    const count = this.state.inventory.length;
    this.state.gold += totalGold;
    this.state.inventory = [];
    this.sfx.playCoin();
    this.ui.showToast(`Sold ${count} items for +${totalGold.toLocaleString()}g`);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  sellSingleItem(uid) {
    const idx = this.state.inventory.findIndex((f) => f.uid === uid);
    if (idx === -1) return;
    const [item] = this.state.inventory.splice(idx, 1);
    this.state.gold += item.goldValue;
    this.sfx.playCoin();
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  collectAutocatchCrate(silentIfEmpty = false) {
    const items = this.autoSystem.collectCrate();
    if (!items || items.length === 0) {
      if (!silentIfEmpty) {
        this.ui.showToast('Autocatch Crate is empty — pier winches & drones are fishing');
      }
      return;
    }

    let totalCoins = 0;
    let chestsFound = 0;
    let keysFound = 0;
    items.forEach((it) => {
      const dest = this.processCaughtItemRouting(it, false);
      if (dest === 'chest') chestsFound++;
      else if (dest === 'key') keysFound++;
      else {
        this.state.inventory.push(it);
        totalCoins += it.goldValue;
      }
    });

    this.sfx.playCoin();
    this.world.refreshCrateVisual(false);
    const landmarks = getLandmarksForBiome(this.state.currentBiomeId);
    const chestLm = landmarks.chest || { x: 1.35, z: -0.85 };
    this.particles.spawnLootSparkles(chestLm.x, 1.3, chestLm.z, 6, false);

    const extras = [];
    if (chestsFound > 0) extras.push(`+${chestsFound} Chest`);
    if (keysFound > 0) extras.push(`+${keysFound} Key`);
    this.ui.showToast(
      `Collected ${items.length} Auto-Caught Loot into Chest (${totalCoins.toLocaleString()}g value)${extras.length ? ' • ' + extras.join(' • ') : ''}`
    );
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
  }

  // Finds nearest physical interactable for the active biome!
  getNearestInteractable() {
    const biomeId = this.state.currentBiomeId;
    const boatPrompt = this.player.isNearRowboatPrompt(biomeId);
    if (this.player.inBoat) return boatPrompt;

    let best = null;
    let bestDist = Infinity;

    if (boatPrompt) {
      const db = Math.hypot(this.player.x - BOAT_DOCK_POS.pierStandX, this.player.z - BOAT_DOCK_POS.pierStandZ);
      bestDist = db;
      best = { ...boatPrompt, x: BOAT_DOCK_POS.x, z: BOAT_DOCK_POS.z, promptHeight: 1.5 };
    }

    const winchSlot = this.autoSystem.getNearestWinchSlot(this.player.x, this.player.z, biomeId);
    if (winchSlot) {
      const dw = Math.hypot(this.player.x - winchSlot.standX, this.player.z - winchSlot.standZ);
      if (dw < bestDist) {
        bestDist = dw;
        const st = this.state.winchSlots[winchSlot.id];
        best = {
          key: `winch_${winchSlot.id}`,
          x: winchSlot.rigX ?? winchSlot.standX,
          z: winchSlot.rigZ ?? winchSlot.standZ,
          promptHeight: 2.1,
          label: st?.built ? `Configure ${winchSlot.name}` : `Build ${winchSlot.name}`,
        };
      }
    }

    const landmarks = getLandmarksForBiome(biomeId);
    for (const [key, lm] of Object.entries(landmarks)) {
      const d = Math.hypot(this.player.x - lm.x, this.player.z - lm.z);
      if (d <= lm.interactRadius && d < bestDist) {
        bestDist = d;
        best = { key, ...lm };
      }
    }
    return best;
  }

  interactWithTargetKey(key) {
    if (key === 'boat') {
      if (this.state.currentBiomeId !== 'peninsula') this.player.toggleRowboat();
    } else if (key.startsWith('winch_')) {
      if (this.state.currentBiomeId !== 'peninsula') {
        const slotId = Number(key.split('_')[1]);
        this.ui.openWinchModal(slotId);
      }
    } else if (key === 'quests') {
      this.ui.openQuestsModal();
    } else if (key === 'shop') {
      this.ui.openShop('upgrades');
    } else if (key === 'trophy') {
      this.ui.openTrophyModal();
    } else if (key === 'portal') {
      this.ui.openPortalModal();
    } else if (key === 'chest' || key === 'crate') {
      if (this.state.currentBiomeId !== 'peninsula' && this.autoSystem.crateItems.length > 0) {
        this.collectAutocatchCrate(true);
      }
      this.world.setChestOpen(true);
      this.ui.openShop('sell');
    }
  }

  bindInputs() {
    window.addEventListener('keydown', (e) => {
      this.player.keys[e.code] = true;

      if (e.code === 'Backquote') {
        e.preventDefault();
        this.ui.toggleDevPanel();
        return;
      }

      if (e.code === 'Escape') {
        if (this.ui.cinemaFX?.active) { this.ui.cinemaFX.hide(); return; }
        if (this.ui.isAnyModalOpen()) this.ui.closeAllModals();
        else if (this.ui.devPanel && !this.ui.devPanel.classList.contains('hidden')) this.ui.toggleDevPanel();
        else if (this.player.state !== FISHING_STATES.IDLE) this.player.cancelFishing();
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

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || this.ui.isAnyModalOpen()) return;
      this.ui.baitPopover.classList.add('hidden');

      const isTutorial = this.state.currentBiomeId === 'peninsula';
      const landmarks = getLandmarksForBiome(this.state.currentBiomeId);

      const worldHit = this.screenToWaterPlane(e.clientX, e.clientY);
      if (worldHit && (this.player.state === FISHING_STATES.IDLE || this.player.state === FISHING_STATES.WALKING)) {
        if (!this.player.inBoat) {
          if (!isTutorial) {
            // Check click on moored Rowboat (Biome 2+)
            if (Math.hypot(worldHit.x - BOAT_DOCK_POS.x, worldHit.z - BOAT_DOCK_POS.z) < 1.6) {
              if (Math.hypot(this.player.x - BOAT_DOCK_POS.pierStandX, this.player.z - BOAT_DOCK_POS.pierStandZ) <= 2.15) {
                this.player.toggleRowboat();
              } else {
                this.player.walkToPoint(BOAT_DOCK_POS.pierStandX, BOAT_DOCK_POS.pierStandZ, 'boat');
              }
              return;
            }

            // Check click on any Winch Stake / Built Winch (Biome 2+)
            for (const rig of this.autoSystem.rigs) {
              if (Math.hypot(worldHit.x - rig.rigX, worldHit.z - (rig.rigZ - 0.4)) < 1.35) {
                const targetKey = `winch_${rig.def.id}`;
                if (Math.hypot(this.player.x - rig.rigX, this.player.z - rig.rigZ) <= 2.15) {
                  this.interactWithTargetKey(targetKey);
                } else {
                  this.player.walkToPoint(rig.def.standX, rig.def.standZ, targetKey);
                }
                return;
              }
            }
          }

          // Check click on active Landmarks (Portal, Cabin, Loot Chest, plus Trophy/Quests on Biome 2+)
          // Always open reliably when clicked directly (no getting stuck on benches/lampposts!)
          for (const [key, lm] of Object.entries(landmarks)) {
            if (Math.hypot(worldHit.x - lm.x, worldHit.z - (lm.z - 0.7)) < 2.45) {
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
            this.ui.showToast('Walking to the pier...');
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

    window.addEventListener('mouseup', (e) => {
      if (e.button !== 0) return;
      this.player.holdingAction = false;
      this.handlePrimaryActionUp();
    });

    window.addEventListener('blur', () => {
      this.player.keys = {};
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
    }
  }

  animate() {
    requestAnimationFrame(this.animate);
    if (!this.catalog.loaded) return;

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsedTime += dt;
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Keep Starter Tutorial Biome 1 in warm, vibrant sunlit daylight by default (manual Skip Hour still works!)
    if (this.state.currentBiomeId !== 'peninsula') {
      this.timeHours = (this.timeHours + dt * 0.08) % 24;
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 60 + Math.random() * 45;
        const nextRain = Math.random() < 0.30;
        if (nextRain !== this.isRaining) {
          this.isRaining = nextRain;
          this.ui.showToast(this.isRaining ? 'Warm rain begins — Catfish & Eels are biting!' : 'The skies cleared up');
        }
      }
    }

    const envState = {
      ...this.computeEnvironmentState(),
      playerX: this.player.x,
      playerZ: this.player.z,
    };
    this.ui.updateClockHUD(envState.clockStr, envState.weatherLabel, envState.dayNum, envState.phaseName);
    if (this.world.chestIsOpen && !this.ui.isAnyModalOpen()) {
      this.world.setChestOpen(false);
    }

    const trophyBuffs = this.getTrophyBuffs();
    const gameContext = {
      gold: this.state.gold,
      upgrades: this.state.upgrades,
      winchSlots: this.state.winchSlots,
      selectedBaitId: this.state.selectedBaitId,
      trophyBuffs,
      biomeId: this.state.currentBiomeId,
      modalOpen: this.ui.isAnyModalOpen(),
      envState,
    };

    this.player.update(dt, this.elapsedTime, gameContext);
    this.lake.update(dt, this.elapsedTime, this.player.bobber.inWater ? this.player.bobber : null, this.particles, envState);
    this.autoSystem.update(dt, this.elapsedTime, gameContext);
    this.world.update(dt, this.elapsedTime, this.particles, envState);
    this.particles.update(dt);

    // Tightly frame the lush forest clearing + Portal + Cabin + Pier + Pond (never scrolls past forest wall!)
    const maxCamX = this.player.inBoat ? 12.2 : 4.2;
    let targetCamX = this.player.inBoat ? this.player.x * 0.78 : this.player.x * 0.30 + 0.25;
    if (this.player.bobber.active) {
      targetCamX = (this.player.x + this.player.bobber.x) * (this.player.inBoat ? 0.48 : 0.34) + 0.30;
    }
    targetCamX = Math.max(-2.2, Math.min(maxCamX, targetCamX));
    const targetCamZ = Math.max(-1.6, Math.min(1.8, this.player.z * 0.32 - 0.55));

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

window.addEventListener('DOMContentLoaded', () => {
  new RetroFishingGame();
});
