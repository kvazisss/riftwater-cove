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
import { WorldBuilder, LANDMARKS, getShoreX } from './world/WorldBuilder.js';
import { LakePopulation } from './entities/LakePopulation.js';
import { PlayerController, FISHING_STATES, BOAT_DOCK_POS } from './entities/PlayerController.js';
import { AutoFisherSystem, WINCH_SLOT_DEFS } from './entities/AutoFisherSystem.js';
import { UIManager } from './ui/UIManager.js';

const SAVE_KEY = 'riftwater_cove_v2_save';

class RetroFishingGame {
  constructor() {
    this.canvas = document.getElementById('three-canvas');
    this.sfx = new SoundFX();
    this.catalog = new SheetAssetCatalog();
    this.state = this.loadState();

    // Time of Day (6.0 .. 24.0, starts at sunny morning 09:30!) & Dynamic Weather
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
    window.__GAME__ = this;

    this.bootstrapAssets();
  }

  async bootstrapAssets() {
    const ok = await this.catalog.loadDefaultSheets();
    if (ok) {
      this.rebuildFromCatalog();
      this.ui.setLoaderStatus('Sheets 1-2-3 Active', false);
    } else {
      this.ui.setLoaderStatus('Select 1, 2, 3 Sprite Sheets', true);
      this.ui.showToast('Use [Load Sprites 1-2-3] top-right to load sheets 1, 2, 3');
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
      tintHex = '#0c1838';
      tintOpacity = 0.34;
      label = 'Starry Night';
    } else if (h >= 17.5 && h < 20.5) {
      phaseName = 'sunset';
      tintHex = '#c85a28';
      const t = 1 - Math.abs(h - 19.0) / 1.5;
      tintOpacity = 0.18 * Math.max(0.2, t);
      label = 'Golden Sunset';
    } else if (h >= 5.5 && h < 7.5) {
      phaseName = 'dawn';
      tintHex = '#7c65a8';
      tintOpacity = 0.14;
      label = 'Misty Dawn';
    }

    if (this.isRaining) {
      if (phaseName === 'day') {
        tintHex = '#1d3852';
        tintOpacity = 0.16;
      }
      label = phaseName === 'night' ? 'Night Rain' : 'Warm Rain';
    }

    const hh = String(Math.floor(h) % 24).padStart(2, '0');
    const mm = String(Math.floor((h % 1) * 60 / 10) * 10).padStart(2, '0');

    return {
      phaseName,
      tintHex,
      tintOpacity,
      isRaining: this.isRaining,
      clockStr: `${hh}:${mm}`,
      weatherLabel: label,
      camX: this.camFocus.x,
      camZ: this.camFocus.z,
    };
  }

  advanceTimeAndWeather() {
    this.timeHours = (this.timeHours + 3.5) % 24;
    if (Math.random() < 0.42) {
      this.isRaining = !this.isRaining;
    }
    const env = this.computeEnvironmentState();
    this.ui.updateClockHUD(env.clockStr, env.weatherLabel);
    this.ui.showToast(`Time shifted -> ${env.clockStr} (${env.weatherLabel})`);
  }

  initThree() {
    this.scene = new THREE.Scene();
    this.frustumHeight = 18.8;
    const aspect = window.innerWidth / window.innerHeight;
    const halfW = (this.frustumHeight * aspect) / 2;
    const halfH = this.frustumHeight / 2;

    this.camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, 120);
    this.camFocus = new THREE.Vector3(1.1, 0, -0.9);
    this.updateCameraTransform();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    window.addEventListener('resize', () => {
      const asp = window.innerWidth / window.innerHeight;
      this.camera.left = (-this.frustumHeight * asp) / 2;
      this.camera.right = (this.frustumHeight * asp) / 2;
      this.camera.top = this.frustumHeight / 2;
      this.camera.bottom = -this.frustumHeight / 2;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  updateCameraTransform() {
    this.camera.position.set(this.camFocus.x, 24.0, this.camFocus.z + 20.0);
    this.camera.lookAt(this.camFocus.x, 0, this.camFocus.z);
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
    this.ui.showCatchBanner(item);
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

  collectAutocatchCrate() {
    const items = this.autoSystem.collectCrate();
    if (!items || items.length === 0) {
      this.ui.showToast('Autocatch Crate is empty — pier winches & drones are fishing');
      return;
    }

    let totalCoins = 0;
    let chestsFound = 0;
    let keysFound = 0;
    items.forEach((it) => {
      const dest = this.processCaughtItemRouting(it, false);
      if (dest === 'chest') chestsFound++;
      else if (dest === 'key') keysFound++;
      else totalCoins += it.goldValue;
    });

    this.state.gold += totalCoins;
    this.sfx.playCoin();
    this.world.refreshCrateVisual(false);
    this.particles.spawnLootSparkles(LANDMARKS.crate.x, 1.3, LANDMARKS.crate.z, 6, false);

    const extras = [];
    if (chestsFound > 0) extras.push(`+${chestsFound} Chest`);
    if (keysFound > 0) extras.push(`+${keysFound} Key`);
    this.ui.showToast(
      `Emptied Crate (${items.length}): +${totalCoins.toLocaleString()}g ${extras.length ? '• ' + extras.join(' • ') : ''}`
    );
    this.ui.refreshHUD(this.state, this.autoSystem);
    this.saveState();
  }

  // Finds nearest physical interactable: Rowboat, Pier/Shore Winch Slot, Quest Signpost, Cabin, Crate, Trophy, or Portal!
  getNearestInteractable() {
    const boatPrompt = this.player.isNearRowboatPrompt();
    if (this.player.inBoat) return boatPrompt;

    let best = null;
    let bestDist = Infinity;

    if (boatPrompt) {
      const db = Math.hypot(this.player.x - BOAT_DOCK_POS.pierStandX, this.player.z - BOAT_DOCK_POS.pierStandZ);
      bestDist = db;
      best = boatPrompt;
    }

    const winchSlot = this.autoSystem.getNearestWinchSlot(this.player.x, this.player.z);
    if (winchSlot) {
      const dw = Math.hypot(this.player.x - winchSlot.standX, this.player.z - winchSlot.standZ);
      if (dw < bestDist) {
        bestDist = dw;
        const st = this.state.winchSlots[winchSlot.id];
        best = {
          key: `winch_${winchSlot.id}`,
          label: st?.built ? `Configure ${winchSlot.name}` : `Build ${winchSlot.name}`,
        };
      }
    }

    for (const [key, lm] of Object.entries(LANDMARKS)) {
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
      this.player.toggleRowboat();
    } else if (key.startsWith('winch_')) {
      const slotId = Number(key.split('_')[1]);
      this.ui.openWinchModal(slotId);
    } else if (key === 'quests') {
      this.ui.openQuestsModal();
    } else if (key === 'shop') {
      this.ui.openShop('upgrades');
    } else if (key === 'trophy') {
      this.ui.openTrophyModal();
    } else if (key === 'portal') {
      this.ui.openPortalModal();
    } else if (key === 'crate') {
      this.collectAutocatchCrate();
    }
  }

  bindInputs() {
    window.addEventListener('keydown', (e) => {
      this.player.keys[e.code] = true;

      if (e.code === 'Escape') {
        if (this.ui.isAnyModalOpen()) this.ui.closeAllModals();
        else if (this.player.state !== FISHING_STATES.IDLE) this.player.cancelFishing();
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

      const worldHit = this.screenToWaterPlane(e.clientX, e.clientY);
      if (worldHit && (this.player.state === FISHING_STATES.IDLE || this.player.state === FISHING_STATES.WALKING)) {
        if (!this.player.inBoat) {
          // Check click on moored Rowboat
          if (Math.hypot(worldHit.x - BOAT_DOCK_POS.x, worldHit.z - BOAT_DOCK_POS.z) < 1.6) {
            if (Math.hypot(this.player.x - BOAT_DOCK_POS.pierStandX, this.player.z - BOAT_DOCK_POS.pierStandZ) <= 2.15) {
              this.player.toggleRowboat();
            } else {
              this.player.walkToPoint(BOAT_DOCK_POS.pierStandX, BOAT_DOCK_POS.pierStandZ, 'boat');
            }
            return;
          }

          // Check click on any Winch Stake / Built Winch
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

          // Check click on Cabin, Quest Board, Trophy Board, Rift Portal, or Dock Crate
          for (const [key, lm] of Object.entries(LANDMARKS)) {
            if (Math.hypot(worldHit.x - lm.x, worldHit.z - (lm.z - 0.7)) < 2.25) {
              if (Math.hypot(this.player.x - lm.x, this.player.z - lm.z) <= lm.interactRadius) {
                this.interactWithTargetKey(key);
              } else {
                this.player.walkToPoint(lm.standX, lm.standZ, key);
              }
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

    // Advance Day-Night Clock (~3 minutes per full 24h cycle -> 0.133 hr/sec) & Weather Cycle
    this.timeHours = (this.timeHours + dt * 0.135) % 24;
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 45 + Math.random() * 40;
      const nextRain = Math.random() < 0.35;
      if (nextRain !== this.isRaining) {
        this.isRaining = nextRain;
        this.ui.showToast(this.isRaining ? 'Warm rain begins — Catfish & Eels are biting!' : 'The skies cleared up');
      }
    }

    const envState = this.computeEnvironmentState();
    this.ui.updateClockHUD(envState.clockStr, envState.weatherLabel);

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

    // Camera extends smoothly out into the deep trench when sailing the Wooden Rowboat!
    const maxCamX = this.player.inBoat ? 12.8 : 5.2;
    let targetCamX = this.player.inBoat ? this.player.x * 0.78 : this.player.x * 0.42 - 0.8;
    if (this.player.bobber.active) {
      targetCamX = (this.player.x + this.player.bobber.x) * (this.player.inBoat ? 0.48 : 0.36);
    }
    targetCamX = Math.max(-4.5, Math.min(maxCamX, targetCamX));
    const targetCamZ = Math.max(-3.6, Math.min(3.6, this.player.z * 0.42 - 1.0));

    this.camFocus.x += (targetCamX - this.camFocus.x) * Math.min(1, dt * 4.5);
    this.camFocus.z += (targetCamZ - this.camFocus.z) * Math.min(1, dt * 4.5);
    this.updateCameraTransform();

    this.ui.updateDynamicOverlays(dt, this.camera, this.player, this.getNearestInteractable(), this.state);
    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new RetroFishingGame();
});
