import * as THREE from 'three';
import {
  BIOMES,
  BAIT_TYPES,
  WORKBENCH_RECIPES,
  QUEST_TEMPLATES,
  UPGRADE_TRACKS,
  UNIQUE_RODS,
  CRAFTABLE_REELS,
  CRAFTABLE_LINES,
  CRAFTABLE_BAITS,
  evaluateCraftRecipe,
  getWorkbenchStatus,
  getUpgradeCost,
} from './data/gameData.js';
import { SoundFX } from './audio/SoundFX.js';
import { SheetAssetCatalog } from './gfx/SheetAssetCatalog.js';
import { ParticleSystem } from './world/ParticleSystem.js';
import { WorldBuilder, getLandmarksForBiome, getCabinLandmarks, getShoreX } from './world/WorldBuilder.js';
import { LakePopulation } from './entities/LakePopulation.js';
import { PlayerController, FISHING_STATES, BOAT_DOCK_POS, BOAT_PURCHASE_COST } from './entities/PlayerController.js';
import { AutoFisherSystem, WINCH_SLOT_DEFS, getBiomeWinchCosts } from './entities/AutoFisherSystem.js';
import { UIManager } from './ui/UIManager.js';
import { t, tBiome, tWeather, tQuest, tBait, tItemName, tRod, tGear } from './i18n.js';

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
      onBuyOrEquipRod: (rodId) => this.buyOrEquipRod(rodId),
      onCraftOrEquipGear: (category, itemId) => this.craftOrEquipGear(category, itemId),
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
      onAcceptQuest: (qId) => this.acceptFishermanQuest(qId),
      onToggleAquariumFish: (fishId) => this.toggleAquariumFish(fishId),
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
      onQaResetProgress: () => this.qaResetProgress(),
      onTutorialAdvance: (nextStep) => this.setTutorialStep(nextStep),
      onSavePlayerName: (name) => this.savePlayerName(name),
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

    this.checkBestiaryRodUnlocks(false);
    this.syncGearLevels();
    this.applyBiomeWorld(this.state.currentBiomeId);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.updateMainMenuLabels(this.state);
    this.ui.renderTutorial(this.state.tutorialStep ?? 0);
  }

  setTutorialStep(nextStep) {
    const cur = this.state.tutorialStep ?? 0;
    if (nextStep <= cur) return;
    this.state.tutorialStep = nextStep;
    this.ui.renderTutorial(this.state.tutorialStep);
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
      peninsula: { built: false, tier: 1, mode: 'speed' },
      marsh:     { built: false, tier: 1, mode: 'speed' },
      fjord:     { built: false, tier: 1, mode: 'speed' },
      atoll:     { built: false, tier: 1, mode: 'speed' },
      chasm:     { built: false, tier: 1, mode: 'speed' },
      void:      { built: false, tier: 1, mode: 'speed' },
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
      playerName: '',
      totalGoldEarned: 50,
      highestRarityCaught: 0,
      tutorialStep: 0,
    };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      const mergedWinches = { ...defaultBiomeWinches };
      if (parsed.biomeWinches && typeof parsed.biomeWinches === 'object') {
        for (const k of Object.keys(defaultBiomeWinches)) {
          if (parsed.biomeWinches[k]) mergedWinches[k] = { ...defaultBiomeWinches[k], ...parsed.biomeWinches[k] };
        }
      }
      const unlockedRods = Array.isArray(parsed.unlockedRods) && parsed.unlockedRods.length > 0
        ? Array.from(new Set(['rod_01_driftwood', ...parsed.unlockedRods]))
        : ['rod_01_driftwood'];
      const equippedRodId = unlockedRods.includes(parsed.equippedRodId)
        ? parsed.equippedRodId
        : 'rod_01_driftwood';
      const unlockedReels = Array.isArray(parsed.unlockedReels) && parsed.unlockedReels.length > 0
        ? Array.from(new Set(['reel_1', ...parsed.unlockedReels]))
        : ['reel_1'];
      const equippedReelId = unlockedReels.includes(parsed.equippedReelId)
        ? parsed.equippedReelId
        : 'reel_1';
      const unlockedLines = Array.isArray(parsed.unlockedLines) && parsed.unlockedLines.length > 0
        ? Array.from(new Set(['line_1', ...parsed.unlockedLines]))
        : ['line_1'];
      const equippedLineId = unlockedLines.includes(parsed.equippedLineId)
        ? parsed.equippedLineId
        : 'line_1';
      const unlockedBaits = Array.isArray(parsed.unlockedBaits) && parsed.unlockedBaits.length > 0
        ? Array.from(new Set(['worm', ...parsed.unlockedBaits]))
        : ['worm'];
      const selectedBaitId = unlockedBaits.includes(parsed.selectedBaitId)
        ? parsed.selectedBaitId
        : 'worm';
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
        inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
        lockedChests: Array.isArray(parsed.lockedChests) ? parsed.lockedChests : [],
        aquariumFish: Array.isArray(parsed.aquariumFish) ? parsed.aquariumFish : [],
        boatUnlocked: Boolean(parsed.boatUnlocked),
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
    if (!this.state.biomeWinches[bId]) {
      this.state.biomeWinches[bId] = { built: false, tier: 1, mode: 'speed' };
    }
    return this.state.biomeWinches[bId];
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

  enterCabinInterior() {
    if (!this.catalog.loaded || this.world.isInterior) return;
    this.ui.closeAllModals();
    this.player.cancelFishing();
    this.player.autoWalkTarget = null;
    if (this.player.inBoat) this.player.toggleRowboat();

    this.lake.group.visible = false;
    this.lake.hotspotGroup.visible = false;
    this.autoSystem.group.visible = false;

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

    const biome = BIOMES.find((b) => b.id === this.state.currentBiomeId) || BIOMES[0];
    this.world.buildBiome(biome);
    this.player.x = -1.5;
    this.player.z = -2.85;
    this.player.y = 0.30;
    this.player.facing = 'down';
    this.camFocus.set(this.player.x * 0.30 + 0.25, 0, this.player.z * 0.32 - 0.55);
    this.updateCameraTransform();
    this.sfx.playStep();
    this.ui.showToast(t('toast_stepped_outside', { n: tBiome(biome).name }));
  }

  toggleAquariumFish(fishId) {
    if (!Array.isArray(this.state.aquariumFish)) this.state.aquariumFish = [];
    const idx = this.state.aquariumFish.indexOf(fishId);
    if (idx >= 0) {
      this.state.aquariumFish.splice(idx, 1);
    } else {
      if (this.state.aquariumFish.length >= 5) {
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
    this.ui.showToast(t('toast_biome_shift', { n: tBiome(biome).name }));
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
    this.ui.showLevelUpRibbon(tGear(item).name, item.tier >= 4);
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
      this.ui.showLevelUpRibbon(tRod(rod).name, (rod.price || 0) >= 5000);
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
      this.ui.showLevelUpRibbon(t('toast_rod_bestiary', { n: tRod(latest).name }), true);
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
        this.ui.showLevelUpRibbon(t('toast_rod_fished', { n: tRod(rod).name }), true);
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
    return buffs;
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
      this.state.gold += Math.round(item.goldValue * 0.5);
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

    // Tier-Scaled Retro Catch Effects: pixel confetti fountain + starbursts + stepped camera shake!
    const rIdx = item.rarityIndex || 0;
    const isRareOrHigher = rIdx >= 3 && rIdx !== 5;
    this.particles.spawnRetroCatchBurst(
      this.player.x,
      this.player.y + 1.35,
      this.player.z,
      rIdx === 5 ? 1 : rIdx,
      item.rarityColor || '#b8c7d4'
    );
    if (isRareOrHigher) {
      this.shakeTimer = rIdx >= 6 ? 0.42 : 0.24;
      this.shakeIntensity = rIdx >= 6 ? 0.24 : 0.13;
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
    if (this.sfx?.playCatch) this.sfx.playCatch(item.rarityIndex >= 6);
    if (this.player?.showTriumphForItem) this.player.showTriumphForItem(item);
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

  qaResetProgress() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore storage errors
    }
    window.location.reload();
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
    slot.tier = 1;
    this.sfx.playCraft();
    this.particles.spawnLootSparkles(this.player.x, this.player.y + 1.2, this.player.z, 7, false);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  upgradeWinchSlot(slotId) {
    const bId = this.state.currentBiomeId || 'peninsula';
    const slot = this.getActiveBiomeWinch();
    if (!slot || !slot.built || slot.tier >= 3) return;
    const costs = getBiomeWinchCosts(bId);
    const cost = slot.tier === 1 ? costs.tier2Cost : costs.tier3Cost;

    if ((this.state.winchTokens || 0) > 0) {
      this.state.winchTokens -= 1;
    } else if (this.state.gold >= cost) {
      this.state.gold -= cost;
    } else {
      return;
    }

    slot.tier += 1;
    this.sfx.playCoin();
    this.ui.showLevelUpRibbon(`${t('winch_title')} ${slot.tier}/3`, slot.tier === 3);
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  setWinchMode(slotId, modeId) {
    const slot = this.getActiveBiomeWinch();
    if (!slot || !slot.built) return;
    slot.mode = modeId;
    this.sfx.playCraft();
    this.ui.renderShopAndModals(this.state);
    this.saveState();
  }

  acceptFishermanQuest(questId) {
    const q = (this.state.activeQuests || []).find((x) => x.id === questId);
    if (!q || q.accepted) return;
    q.accepted = true;
    if ((this.state.tutorialStep ?? 0) === 3) this.setTutorialStep(4);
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
        this.ui.showLevelUpRibbon(t('toast_rod_npc', { n: tRod(rod).name }), true);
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
    const locked = this.ui?.lockedFishUids || new Set();
    const { neededNames } = getWorkbenchStatus(this.state);
    const reservedForWb = new Set();
    const keptUids = new Set(locked);

    // Keep 1 specimen of each species currently needed in any uncrafted Workbench recipe!
    for (const f of this.state.inventory) {
      if (keptUids.has(f.uid)) {
        reservedForWb.add(f.name);
        continue;
      }
      if (neededNames.has(f.name) && !reservedForWb.has(f.name)) {
        reservedForWb.add(f.name);
        keptUids.add(f.uid);
      }
    }

    const toSell = this.state.inventory.filter((f) => !keptUids.has(f.uid));
    if (toSell.length === 0) return;
    const keptForWbCount = keptUids.size - locked.size;
    const totalGold = toSell.reduce((sum, f) => sum + f.goldValue, 0);
    const count = toSell.length;
    this.state.gold += totalGold;
    this.state.totalGoldEarned = (this.state.totalGoldEarned || 0) + totalGold;
    this.state.inventory = this.state.inventory.filter((f) => keptUids.has(f.uid));
    this.sfx.playCoin();
    this.ui.showToast(
      keptForWbCount > 0
        ? t('toast_sold_kept_wb', { c: count, g: totalGold.toLocaleString() })
        : t('toast_sold_all', { c: count, g: totalGold.toLocaleString() })
    );
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.ui.renderShopAndModals(this.state);
    this.saveState();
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

  collectAutocatchCrate(silentIfEmpty = false) {
    const items = this.autoSystem.collectCrate();
    if (!items || items.length === 0) {
      if (!silentIfEmpty) {
        this.ui.showToast(t('toast_crate_empty'));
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

    this.ui.showToast(t('toast_autocatch_collected', { c: items.length, g: totalCoins.toLocaleString() }));
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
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
      const db = Math.hypot(this.player.x - BOAT_DOCK_POS.pierStandX, this.player.z - BOAT_DOCK_POS.pierStandZ);
      bestDist = db;
      best = { ...boatPrompt, x: BOAT_DOCK_POS.x, z: BOAT_DOCK_POS.z, promptHeight: 1.5 };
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
        best = { key, ...lm };
      }
    }
    return best;
  }

  interactWithTargetKey(key) {
    if (key === 'boat') {
      if (!this.state.boatUnlocked) {
        if ((this.state.gold || 0) < BOAT_PURCHASE_COST) {
          this.ui.showToast(t('toast_boat_need_gold', { c: BOAT_PURCHASE_COST.toLocaleString() }));
          return;
        }
        this.state.gold -= BOAT_PURCHASE_COST;
        this.state.boatUnlocked = true;
        this.sfx.playChestOpen();
        this.particles.spawnLootSparkles(BOAT_DOCK_POS.x, 1.0, BOAT_DOCK_POS.z, 12, true);
        this.ui.showLevelUpRibbon(t('toast_boat_bought_ribbon'), true);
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
      this.ui.openFishermanModal(this.state, this.computeEnvironmentState());
    } else if (key === 'pier_sign') {
      this.ui.openCatchOddsModal({
        state: this.state,
        envState: this.computeEnvironmentState(),
        lake: this.lake,
        trophyBuffs: this.getTrophyBuffs(),
      });
    } else if (key === 'quests') {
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
      if (this.world.isInterior) {
        if (worldHit) {
          const cabLandmarks = getCabinLandmarks();
          for (const [key, lm] of Object.entries(cabLandmarks)) {
            if (Math.hypot(worldHit.x - lm.x, worldHit.z - (lm.z - 0.5)) < 2.0) {
              this.player.autoWalkTarget = null;
              this.interactWithTargetKey(key);
              return;
            }
          }
          if (this.world.isWalkable(worldHit.x, worldHit.z)) {
            this.player.walkToPoint(worldHit.x, worldHit.z, null);
          }
        }
        return;
      }

      if (worldHit && (this.player.state === FISHING_STATES.IDLE || this.player.state === FISHING_STATES.WALKING)) {
        if (!this.player.inBoat) {
          // Check click on moored Rowboat in ORANGE zone below pier
          if (Math.hypot(worldHit.x - BOAT_DOCK_POS.x, worldHit.z - BOAT_DOCK_POS.z) < 1.65) {
            if (Math.hypot(this.player.x - BOAT_DOCK_POS.pierStandX, this.player.z - BOAT_DOCK_POS.pierStandZ) <= 2.35) {
              this.player.toggleRowboat();
            } else {
              this.player.walkToPoint(BOAT_DOCK_POS.pierStandX, BOAT_DOCK_POS.pierStandZ, 'boat');
            }
            return;
          }

          // Check click on Shore Auto-Rod Stand in RED zone
          for (const rig of this.autoSystem.rigs) {
            if (Math.hypot(worldHit.x - rig.rigX, worldHit.z - (rig.rigZ - 0.4)) < 1.45) {
              const targetKey = `winch_${rig.def.id}`;
              if (Math.hypot(this.player.x - rig.rigX, this.player.z - rig.rigZ) <= 2.25) {
                this.interactWithTargetKey(targetKey);
              } else {
                this.player.walkToPoint(rig.def.standX, rig.def.standZ, targetKey);
              }
              return;
            }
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

    window.addEventListener('mousemove', (e) => {
      if (this.player.state === FISHING_STATES.CASTING && this.player.castCharging && this.player.holdingAction) {
        const hit = this.screenToWaterPlane(e.clientX, e.clientY);
        if (hit) this.player.setCastAimFromWorld(hit);
      }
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
      if ((this.state.tutorialStep ?? 0) === 0) this.setTutorialStep(1);
    }
  }

  animate() {
    requestAnimationFrame(this.animate);
    if (!this.catalog.loaded) return;

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsedTime += dt;
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Allow gentle Day/Night & Weather progression across all biomes (paused on Peninsula only during tutorial)
    const allowCycle = this.state.currentBiomeId !== 'peninsula' || (this.state.tutorialStep ?? 0) >= 4;
    if (allowCycle) {
      this.timeHours = (this.timeHours + dt * 0.08) % 24;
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

    const envState = {
      ...this.computeEnvironmentState(),
      isInterior: Boolean(this.world.isInterior),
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
      activeWinchSlot: this.getActiveBiomeWinch(),
      selectedBaitId: this.state.selectedBaitId,
      equippedRodId: this.state.equippedRodId || 'rod_01_driftwood',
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

    // Auto-exit cabin when stepping onto the bottom doorway doormat!
    if (this.world.isInterior && this.player.z >= 5.85 && Math.abs(this.player.x) <= 1.25) {
      this.exitCabinInterior();
    }

    // Tightly frame the cabin interior or outdoor clearing
    let targetCamX;
    let targetCamZ;
    if (this.world.isInterior) {
      targetCamX = this.player.x * 0.14;
      targetCamZ = this.player.z * 0.14 + 0.15;
    } else {
      const maxCamX = this.player.inBoat ? 12.2 : 4.2;
      targetCamX = this.player.inBoat ? this.player.x * 0.78 : this.player.x * 0.30 + 0.25;
      if (this.player.bobber.active) {
        targetCamX = (this.player.x + this.player.bobber.x) * (this.player.inBoat ? 0.48 : 0.34) + 0.30;
      }
      targetCamX = Math.max(-2.2, Math.min(maxCamX, targetCamX));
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

window.addEventListener('DOMContentLoaded', () => {
  new RetroFishingGame();
});
