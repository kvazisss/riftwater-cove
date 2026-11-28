import * as THREE from 'three';
import {
  BIOMES,
  BAIT_TYPES,
  UPGRADE_TRACKS,
  TROPHY_PLAQUES,
  getUpgradeCost,
} from './data/gameData.js';
import { SoundFX } from './audio/SoundFX.js';
import { SheetAssetCatalog } from './gfx/SheetAssetCatalog.js';
import { ParticleSystem } from './world/ParticleSystem.js';
import { WorldBuilder, LANDMARKS, getShoreX } from './world/WorldBuilder.js';
import { LakePopulation } from './entities/LakePopulation.js';
import { PlayerController, FISHING_STATES } from './entities/PlayerController.js';
import { AutoFisherSystem } from './entities/AutoFisherSystem.js';
import { UIManager } from './ui/UIManager.js';

const SAVE_KEY = 'riftwater_cove_sheets_save_v2';

class RetroFishingGame {
  constructor() {
    this.canvas = document.getElementById('three-canvas');
    this.sfx = new SoundFX();
    this.catalog = new SheetAssetCatalog();
    this.state = this.loadState();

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
      onSelectBiome: (biomeId) => this.switchBiome(biomeId),
      onCollectCrate: () => this.collectAutocatchCrate(),
      onToggleSound: () => this.sfx.toggle(),
      onLoadCustomSheets: (files) => this.handleCustomSheetsUpload(files),
      onRefreshModals: () => this.ui.renderShopAndModals(this.state),
      getTrophyBuffs: () => this.getTrophyBuffs(),
      isBiomeUnlocked: (b) => this.isBiomeUnlocked(b),
    });

    this.player.onCatchComplete = (item) => this.handleItemCaught(item);
    this.player.onArriveLandmark = (key) => this.interactWithLandmark(key);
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

    // Rehydrate saved inventory sprite references
    this.state.inventory.forEach((it) => {
      const entry = this.catalog.lootCatalog.find((p) => p.id === it.itemId) || this.catalog.lootCatalog[0];
      if (entry) it.sprite = entry.sprite;
    });

    this.applyBiomeWorld(this.state.currentBiomeId);
    this.ui.refreshHUD(this.state, this.autoSystem);
  }

  loadState() {
    const defaults = {
      gold: 60,
      currentBiomeId: 'peninsula',
      selectedBaitId: 'worm',
      upgrades: {
        reelStrength: 1,
        castRange: 1,
        baitPotency: 1,
        autoEfficiency: 1,
      },
      inventory: [],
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
        // Strip heavy canvas refs from persisted inventory
        inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
      };
    } catch {
      return defaults;
    }
  }

  saveState() {
    try {
      const slimInventory = this.state.inventory.map(({ sprite, ...rest }) => rest);
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...this.state, inventory: slimInventory }));
    } catch {
      // Ignore quota errors
    }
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

  recordBestiaryAndTrophies(item) {
    const prev = this.state.caughtSpecies[item.itemId];
    const isNew = !prev;
    this.state.caughtSpecies[item.itemId] = {
      count: (prev ? prev.count : 0) + 1,
      maxWeight: Math.max(prev ? prev.maxWeight : 0, item.weightKg),
    };

    if (item.rarityIndex > this.state.highestRarityCaught) {
      this.state.highestRarityCaught = item.rarityIndex;
    }

    let newlyMounted = null;
    TROPHY_PLAQUES.forEach((pl) => {
      if (!this.state.unlockedTrophies[pl.id] && pl.check(item)) {
        this.state.unlockedTrophies[pl.id] = {
          fishName: item.name,
          itemId: item.itemId,
          weightKg: item.weightKg,
        };
        newlyMounted = pl;
      }
    });

    if (newlyMounted) {
      this.ui.showToast(`Trophy Mounted: ${newlyMounted.title} (${newlyMounted.buffLabel})`);
    } else if (isNew) {
      this.ui.showToast(`New Discovery Logged: ${item.name}`);
    }
  }

  handleItemCaught(item) {
    this.state.inventory.push(item);
    this.recordBestiaryAndTrophies(item);
    this.ui.showCatchBanner(item);
    this.ui.refreshHUD(this.state, this.autoSystem);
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

    // Auto-equip newly unlocked higher-tier bait when upgrading Baits & Lures!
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
    this.ui.showToast(`Sold / Recycled ${count} items for +${totalGold.toLocaleString()}g`);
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
    items.forEach((it) => {
      totalCoins += it.goldValue;
      this.recordBestiaryAndTrophies(it);
    });

    this.state.gold += totalCoins;
    this.sfx.playCoin();
    this.world.refreshCrateVisual(false);
    this.particles.spawnLootSparkles(LANDMARKS.crate.x, 1.3, LANDMARKS.crate.z, 6, false);
    this.ui.showToast(`Emptied Autocatch Crate: ${items.length} catches -> +${totalCoins.toLocaleString()}g`);
    this.ui.refreshHUD(this.state, this.autoSystem);
    if (!this.ui.modalShop.classList.contains('hidden')) {
      this.ui.renderShopAndModals(this.state);
    }
    this.saveState();
  }

  getNearestLandmark() {
    let best = null;
    let bestDist = Infinity;
    for (const [key, lm] of Object.entries(LANDMARKS)) {
      const d = Math.hypot(this.player.x - lm.x, this.player.z - lm.z);
      if (d <= lm.interactRadius && d < bestDist) {
        bestDist = d;
        best = { key, ...lm };
      }
    }
    return best;
  }

  interactWithLandmark(key) {
    if (key === 'shop') this.ui.openShop('upgrades');
    else if (key === 'trophy') this.ui.openTrophyModal();
    else if (key === 'portal') this.ui.openPortalModal();
    else if (key === 'crate') this.collectAutocatchCrate();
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
        const near = this.getNearestLandmark();
        if (near) this.interactWithLandmark(near.key);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.handlePrimaryActionDown(0);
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
        // 1. Clicking a landmark: if nearby, interact; if far away, physically walk there first!
        for (const [key, lm] of Object.entries(LANDMARKS)) {
          if (Math.hypot(worldHit.x - lm.x, worldHit.z - (lm.z - 0.7)) < 2.25) {
            const distPlayer = Math.hypot(this.player.x - lm.x, this.player.z - lm.z);
            if (distPlayer <= lm.interactRadius) {
              this.interactWithLandmark(key);
            } else {
              this.player.walkToPoint(lm.standX, lm.standZ, key);
            }
            return;
          }
        }

        // 2. Clicking on peninsula land when not near water -> walk to that spot!
        const hitInWater = worldHit.x > getShoreX(worldHit.z) - 0.2;
        if (!hitInWater && !this.player.canCastFromHere()) {
          if (this.world.isWalkable(worldHit.x, worldHit.z)) {
            this.player.walkToPoint(worldHit.x, worldHit.z, null);
          }
          return;
        }

        // 3. Clicking on the lake when far inland -> walk onto the wooden pier first!
        if (hitInWater && !this.player.canCastFromHere()) {
          this.player.walkToPoint(5.2, 0.9, null);
          this.ui.showToast('Walking to the pier...');
          return;
        }

        if (hitInWater) {
          this.lastClickWaterZOffset = Math.max(-3.5, Math.min(3.5, worldHit.z - this.player.z));
        } else {
          this.lastClickWaterZOffset = 0;
        }
      }

      this.player.holdingAction = true;
      this.handlePrimaryActionDown(this.lastClickWaterZOffset);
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

  handlePrimaryActionDown(zOffset = 0) {
    this.lastClickWaterZOffset = zOffset;
    const st = this.player.state;
    if (st === FISHING_STATES.IDLE || st === FISHING_STATES.WALKING) {
      this.player.beginCastCharge();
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

    const trophyBuffs = this.getTrophyBuffs();
    const gameContext = {
      gold: this.state.gold,
      upgrades: this.state.upgrades,
      selectedBaitId: this.state.selectedBaitId,
      trophyBuffs,
      biomeId: this.state.currentBiomeId,
      modalOpen: this.ui.isAnyModalOpen(),
    };

    this.player.update(dt, this.elapsedTime, gameContext);
    this.lake.update(dt, this.elapsedTime, this.player.bobber.inWater ? this.player.bobber : null, this.particles);
    this.autoSystem.update(dt, this.elapsedTime, gameContext);
    this.world.update(dt, this.elapsedTime, this.particles);
    this.particles.update(dt);

    let targetCamX = this.player.x * 0.42 - 0.8;
    if (this.player.bobber.active) {
      targetCamX = (this.player.x + this.player.bobber.x) * 0.36;
    }
    targetCamX = Math.max(-4.5, Math.min(5.2, targetCamX));
    const targetCamZ = Math.max(-2.6, Math.min(2.2, this.player.z * 0.38 - 1.15));

    this.camFocus.x += (targetCamX - this.camFocus.x) * Math.min(1, dt * 4.5);
    this.camFocus.z += (targetCamZ - this.camFocus.z) * Math.min(1, dt * 4.5);
    this.updateCameraTransform();

    this.ui.updateDynamicOverlays(dt, this.camera, this.player, this.getNearestLandmark(), this.state);
    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new RetroFishingGame();
});
