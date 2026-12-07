import * as THREE from 'three';
import { getShoreX } from '../world/WorldBuilder.js';
import { SheetAssetCatalog } from '../gfx/SheetAssetCatalog.js';

// 1 Auto-Fishing Rod Stand per Biome — placed on the cozy Top-Right Water Island!
export const WINCH_SLOT_DEFS = [
  { id: 0, name: 'Island Auto-Rod', fixedX: 10.9, z: -5.5, standX: 9.8, standZ: -5.5, reachX: 13.8, buildCost: 10000 },
];

export const MAX_AUTO_ROD_STARS = 5;

export const DEFAULT_AUTO_ROD_UPGRADES = {
  speed: 0,
  quality: 0,
  offlineSpeed: 0,
  offlineTime: 0,
  crateCap: 0,
  multiCatch: 0,
};

// 6 Star-Based Auto-Rod Upgrade Tracks (0..5 stars each)
export const AUTO_ROD_UPGRADES = [
  {
    id: 'speed',
    costMult: 0.28,
    costScale: 1.62,
    values: [150, 125, 105, 88, 72, 60], // Base online cycle in seconds
  },
  {
    id: 'quality',
    costMult: 0.34,
    costScale: 1.68,
    values: [0, 1, 2, 3, 4, 5], // Quality tier (0..5)
  },
  {
    id: 'offlineSpeed',
    costMult: 0.30,
    costScale: 1.64,
    values: [3.0, 2.6, 2.2, 1.9, 1.65, 1.4], // Offline slowdown divisor (3.0x slower at 0★ -> 1.4x at 5★)
  },
  {
    id: 'offlineTime',
    costMult: 0.26,
    costScale: 1.60,
    values: [1, 2, 4, 8, 12, 24], // Max offline working hours
  },
  {
    id: 'crateCap',
    costMult: 0.22,
    costScale: 1.56,
    values: [0, 10, 22, 38, 58, 85], // Extra crate capacity slots
  },
  {
    id: 'multiCatch',
    costMult: 0.36,
    costScale: 1.70,
    values: [0, 6, 12, 18, 25, 35], // % chance for double catch
  },
];

export const BIOME_WINCH_ECONOMY = {
  peninsula: { buildCost: 10000 },
  marsh:     { buildCost: 16000 },
  fjord:     { buildCost: 24000 },
  atoll:     { buildCost: 36000 },
  chasm:     { buildCost: 52000 },
  void:      { buildCost: 75000 },
};

export function getBiomeWinchCosts(biomeId = 'peninsula') {
  return BIOME_WINCH_ECONOMY[biomeId] || BIOME_WINCH_ECONOMY.peninsula;
}

export function normalizeWinchSlotState(raw = null) {
  const base = {
    built: false,
    upgrades: { ...DEFAULT_AUTO_ROD_UPGRADES },
  };
  if (!raw || typeof raw !== 'object') return base;
  const built = Boolean(raw.built);
  let upgs = { ...DEFAULT_AUTO_ROD_UPGRADES };
  if (raw.upgrades && typeof raw.upgrades === 'object') {
    for (const key of Object.keys(DEFAULT_AUTO_ROD_UPGRADES)) {
      const v = Number(raw.upgrades[key]);
      upgs[key] = Number.isFinite(v) ? Math.max(0, Math.min(MAX_AUTO_ROD_STARS, Math.floor(v))) : 0;
    }
  } else if (built && Number(raw.tier) > 1) {
    // Graceful migration from legacy Tier 1..3 saves
    const t = Math.min(3, Math.floor(Number(raw.tier)));
    if (t === 2) {
      upgs = { speed: 1, quality: 1, offlineSpeed: 0, offlineTime: 0, crateCap: 0, multiCatch: 0 };
    } else if (t >= 3) {
      upgs = { speed: 2, quality: 2, offlineSpeed: 1, offlineTime: 1, crateCap: 1, multiCatch: 0 };
    }
  }
  return { built, upgrades: upgs };
}

export function getAutoRodUpgradeCost(biomeId = 'peninsula', trackId = 'speed', currentStars = 0) {
  if (currentStars >= MAX_AUTO_ROD_STARS) return 0;
  const def = AUTO_ROD_UPGRADES.find((u) => u.id === trackId) || AUTO_ROD_UPGRADES[0];
  const { buildCost } = getBiomeWinchCosts(biomeId);
  const raw = buildCost * def.costMult * Math.pow(def.costScale, currentStars);
  return Math.round(raw / 50) * 50;
}

export function getAutoRodTotalStars(slotState) {
  const upgs = slotState?.upgrades || DEFAULT_AUTO_ROD_UPGRADES;
  return Object.values(upgs).reduce((a, b) => a + (Number(b) || 0), 0);
}

// Online catch interval (seconds): 150s at 0★ -> 60s at 5★ (global autoEfficiency shaves up to 15s, floor 45s)
export function getAutoRodCycleSec(slotState = null, autoLvl = 1) {
  const speedStars = Math.max(0, Math.min(MAX_AUTO_ROD_STARS, slotState?.upgrades?.speed || 0));
  const def = AUTO_ROD_UPGRADES[0];
  const baseSec = def.values[speedStars] ?? 150;
  const lvlBonus = Math.min(15, Math.max(0, (autoLvl - 1) * 2));
  return Math.max(45, Math.round(baseSec - lvlBonus));
}

// Offline slowdown multiplier: 3.0x slower at 0★ -> 1.4x slower at 5★
export function getAutoRodOfflineSlowdown(slotState = null) {
  const stars = Math.max(0, Math.min(MAX_AUTO_ROD_STARS, slotState?.upgrades?.offlineSpeed || 0));
  const def = AUTO_ROD_UPGRADES.find((u) => u.id === 'offlineSpeed');
  return def.values[stars] ?? 3.0;
}

export function getAutoRodOfflineCycleSec(slotState = null, autoLvl = 1) {
  return Math.round(getAutoRodCycleSec(slotState, autoLvl) * getAutoRodOfflineSlowdown(slotState));
}

export function getAutoRodOfflineMaxHours(slotState = null) {
  const stars = Math.max(0, Math.min(MAX_AUTO_ROD_STARS, slotState?.upgrades?.offlineTime || 0));
  const def = AUTO_ROD_UPGRADES.find((u) => u.id === 'offlineTime');
  return def.values[stars] ?? 1;
}

export function getAutoRodDoubleCatchChance(slotState = null) {
  const stars = Math.max(0, Math.min(MAX_AUTO_ROD_STARS, slotState?.upgrades?.multiCatch || 0));
  const def = AUTO_ROD_UPGRADES.find((u) => u.id === 'multiCatch');
  return def.values[stars] ?? 0;
}

export function getAutoRodExtraCrateCap(slotState = null) {
  const stars = Math.max(0, Math.min(MAX_AUTO_ROD_STARS, slotState?.upgrades?.crateCap || 0));
  const def = AUTO_ROD_UPGRADES.find((u) => u.id === 'crateCap');
  return def.values[stars] ?? 0;
}

export class AutoFisherSystem {
  constructor(scene, catalog, lake, particles, sfx) {
    this.scene = scene;
    this.catalog = catalog;
    this.lake = lake;
    this.particles = particles;
    this.sfx = sfx;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.rigs = [];
    this.crateItems = [];
    this.onAutoCatchStored = null;
  }

  setCatalog(catalog) {
    this.catalog = catalog;
    this.buildRigs();
  }

  getCrateCapacity(autoLevel = 1, slotState = null) {
    const base = 15 + (autoLevel - 1) * 8 + getAutoRodExtraCrateCap(slotState);
    return this.donateCrateMult && this.donateCrateMult > 1 ? Math.round(base * this.donateCrateMult) : base;
  }

  getQuestionOverlayTexture() {
    if (this._questionOverlayTex) return this._questionOverlayTex;
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 20;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    px(4, 1, 8, 2, '#1c1208');
    px(2, 2, 12, 4, '#1c1208');
    px(8, 5, 6, 4, '#1c1208');
    px(6, 7, 6, 3, '#1c1208');
    px(5, 9, 6, 4, '#1c1208');
    px(5, 14, 6, 5, '#1c1208');
    px(4, 2, 8, 2, '#ffe259');
    px(5, 2, 5, 1, '#fff9c4');
    px(3, 3, 3, 2, '#ffe259');
    px(10, 3, 3, 3, '#f59e0b');
    px(10, 3, 2, 2, '#ffe259');
    px(9, 6, 4, 2, '#f59e0b');
    px(7, 8, 4, 2, '#ffe259');
    px(6, 10, 4, 2, '#f59e0b');
    px(6, 10, 2, 2, '#ffe259');
    px(6, 15, 4, 3, '#f59e0b');
    px(6, 15, 3, 2, '#ffe259');
    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this._questionOverlayTex = tex;
    return tex;
  }

  getCleanWinchSprite(rawSpr) {
    if (!rawSpr || !rawSpr.canvas) return rawSpr;
    if (this._cleanWinchCache && this._cleanWinchCache.src === rawSpr) {
      return this._cleanWinchCache.cleaned;
    }
    // Strip the 3px baked vertical white string along the far-right edge of auto_rod_winch.png
    // so only the single real 3D pixel fishing line attaches to the rod tip!
    const srcC = rawSpr.canvas;
    const c = document.createElement('canvas');
    c.width = srcC.width;
    c.height = srcC.height;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(srcC, 0, 0);
    const trimW = Math.max(2, Math.round(srcC.width * 0.04));
    ctx.clearRect(srcC.width - trimW, Math.round(srcC.height * 0.08), trimW, srcC.height);
    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const cleaned = { ...rawSpr, canvas: c, texture: tex };
    this._cleanWinchCache = { src: rawSpr, cleaned };
    return cleaned;
  }

  buildRigs() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.rigs = [];

    const af = this.catalog?.sheet2?.autoFisher;
    const stakeSpr = this.catalog?.custom?.buildStake;
    const overlays = this.catalog?.sheet3?.upgrades?.autoOverlays || [];
    if (!af) return;

    const rawWinch = this.catalog?.biomes?.auto_rod_winch || af.winchRigs[0];
    const winchSpr = this.catalog?.biomes?.auto_rod_winch ? this.getCleanWinchSprite(rawWinch) : rawWinch;
    const buoySpr = af.buoys[0] || af.smallBobbers[0];
    const droneSpr = af.drones[0] || buoySpr;

    WINCH_SLOT_DEFS.forEach((def, idx) => {
      const shoreX = getShoreX(def.z);
      const rigX = def.fixedX !== null ? def.fixedX : shoreX - 0.18;
      const rigY = 0.30;
      const rigZ = def.z;
      const bobX = def.reachX !== undefined ? def.reachX : shoreX + def.reachOffset;
      const bobZ = def.z + 0.1;

      // 0. Wooden Build-Site Stake when unbuilt!
      const stakeMat = new THREE.SpriteMaterial({
        map: stakeSpr ? stakeSpr.texture : winchSpr.texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const stakeSprite = new THREE.Sprite(stakeMat);
      stakeSprite.center.set(0.5, 0.04);
      stakeSprite.scale.set(1.05, 1.15, 1);
      stakeSprite.position.set(rigX, rigY, rigZ);
      stakeSprite.renderOrder = 100 + Math.round((rigZ + 20) * 10);
      this.group.add(stakeSprite);

      // 1. Soft #162630 Multiply Contact Shadow + Pier Winch Rig Billboard
      const rigShGeo = new THREE.PlaneGeometry(1.65, 0.85);
      rigShGeo.rotateX(-Math.PI / 2);
      const rigShadow = new THREE.Mesh(
        rigShGeo,
        new THREE.MeshBasicMaterial({
          map: SheetAssetCatalog.createSoftMultiplyShadowTexture(0.40),
          transparent: true,
          blending: THREE.MultiplyBlending,
          premultipliedAlpha: false,
          depthTest: false,
          depthWrite: false,
        })
      );
      rigShadow.position.set(rigX + 0.08, 0.31, rigZ + 0.14);
      rigShadow.renderOrder = 38;
      rigShadow.frustumCulled = false;
      this.group.add(rigShadow);

      const rigMat = new THREE.SpriteMaterial({ map: winchSpr.texture, transparent: true, depthTest: false, depthWrite: false });
      const rigSprite = new THREE.Sprite(rigMat);
      rigSprite.center.set(0.5, 0.04);
      const rigAspect = winchSpr.width / Math.max(1, winchSpr.height);
      rigSprite.scale.set(1.75 * rigAspect, 1.75, 1);
      rigSprite.position.set(rigX, rigY, rigZ);
      rigSprite.renderOrder = 100 + Math.round((rigZ + 20) * 10);
      this.group.add(rigSprite);

      // 2. Floating Water Buoy Bobber
      const buoyMat = new THREE.SpriteMaterial({ map: buoySpr.texture, transparent: true });
      const buoySprite = new THREE.Sprite(buoyMat);
      buoySprite.scale.set(0.68, 0.74, 1);
      buoySprite.position.set(bobX, 0.22, bobZ);
      buoySprite.renderOrder = 100 + Math.round((bobZ + 20) * 10);
      this.group.add(buoySprite);

      // 3. Specialized Hovering Drone (Bronze Speed / Blue Deep / Red Treasure!)
      const droneMat = new THREE.SpriteMaterial({ map: droneSpr.texture, transparent: true });
      const droneSprite = new THREE.Sprite(droneMat);
      const dAspect = droneSpr.width / Math.max(1, droneSpr.height);
      droneSprite.scale.set(1.15 * dAspect, 1.15, 1);
      droneSprite.position.set(bobX, 1.05, bobZ - 0.02);
      droneSprite.renderOrder = 100 + Math.round((bobZ + 20) * 10) + 2;
      this.group.add(droneSprite);

      // 4. Curved 3D Fishing Line
      const segs = 12;
      const pts = new Float32Array(segs * 3);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const lineMat = new THREE.LineBasicMaterial({ color: 0xeaf4fc, transparent: true, opacity: 0.85 });
      const line = new THREE.Line(lineGeo, lineMat);
      line.frustumCulled = false;
      line.renderOrder = 300;
      this.group.add(line);

      // 5. Floating Status Icon
      const statusMat = new THREE.SpriteMaterial({
        map: overlays[0] ? overlays[0].texture : winchSpr.texture,
        transparent: true,
        depthWrite: false,
      });
      const statusSprite = new THREE.Sprite(statusMat);
      statusSprite.scale.set(0.58, 0.58, 1);
      statusSprite.position.set(rigX, 1.95, rigZ);
      statusSprite.renderOrder = 442;
      this.group.add(statusSprite);

      // 6. Flying Caught Sprite
      const haulMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
      const haulSprite = new THREE.Sprite(haulMat);
      haulSprite.scale.set(0.78, 0.58, 1);
      haulSprite.visible = false;
      haulSprite.renderOrder = 444;
      this.group.add(haulSprite);

      this.rigs.push({
        def,
        rigX,
        rigY,
        rigZ,
        bobX,
        bobZ,
        stakeSprite,
        rigShadow,
        rigSprite,
        rigMat,
        buoySprite,
        buoyMat,
        droneSprite,
        droneMat,
        statusSprite,
        statusMat,
        line,
        lineGeo,
        haulSprite,
        haulMat,
        timer: 75 + idx * 15,
        pullAnimT: -1,
        appliedTier: -1,
        appliedMode: '',
      });
    });
  }

  refreshShorePositions() {
    for (const r of this.rigs) {
      const shoreX = getShoreX(r.def.z);
      r.rigX = r.def.fixedX !== null ? r.def.fixedX : shoreX - 0.18;
      r.bobX = r.def.reachX !== undefined ? r.def.reachX : shoreX + r.def.reachOffset;
      r.stakeSprite.position.set(r.rigX, r.rigY, r.rigZ);
      if (r.rigShadow) r.rigShadow.position.set(r.rigX + 0.08, 0.31, r.rigZ + 0.14);
      r.rigSprite.position.set(r.rigX, r.rigY, r.rigZ);
      r.statusSprite.position.set(r.rigX, 1.95, r.rigZ);
    }
  }

  getNearestWinchSlot(px, pz, biomeId = 'peninsula', inBoat = false) {
    let best = null;
    let bestDist = Infinity;
    const maxRange = inBoat ? 4.3 : 2.8;
    for (const r of this.rigs) {
      const d = Math.hypot(px - r.rigX, pz - r.rigZ);
      if (d <= maxRange && d < bestDist) {
        bestDist = d;
        best = r.def;
      }
    }
    return best;
  }

  updateRigLine(rig, buoyY) {
    // Project rod-tip pixel on the billboarded rigSprite (scale 1.75, camera pitch ~38 deg)
    const startX = rig.rigX + 0.88;
    const startY = rig.rigY + 1.28;
    const startZ = rig.rigZ - 1.00;
    const arr = rig.lineGeo.attributes.position.array;
    const segs = arr.length / 3;
    const snap = (v) => Math.round(v * 32) / 32;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1);
      arr[i * 3] = snap(startX + (rig.bobX - startX) * t);
      arr[i * 3 + 1] = snap(startY + (buoyY - startY) * t - Math.sin(t * Math.PI) * 0.14);
      arr[i * 3 + 2] = snap(startZ + (rig.bobZ - startZ) * t);
    }
    rig.lineGeo.attributes.position.needsUpdate = true;
  }

  update(dt, elapsedTime, gameContext) {
    const af = this.catalog?.sheet2?.autoFisher;
    const overlays = this.catalog?.sheet3?.upgrades?.autoOverlays || [];
    if (!af) return;

    const { upgrades, activeWinchSlot, selectedBaitId, trophyBuffs, envState } = gameContext;
    this.group.visible = !envState?.isInterior;
    if (!this.group.visible) return;
    const autoLvl = upgrades.autoEfficiency || 1;
    const slotState = normalizeWinchSlotState(activeWinchSlot);
    const maxCap = this.getCrateCapacity(autoLvl, slotState);
    const crateFull = this.crateItems.length >= maxCap;

    const sprBox = overlays[0];
    const sprGear = overlays[1] || overlays[0];
    const qTex = this.getQuestionOverlayTexture();
    const sprZzz = overlays[3] || overlays[4] || overlays[0];

    this.rigs.forEach((rig, idx) => {
      const built = Boolean(slotState.built);

      rig.stakeSprite.visible = !built;
      rig.rigSprite.visible = built;
      if (rig.rigShadow) {
        rig.rigShadow.visible = true;
        rig.rigShadow.scale.set(built ? 1.0 : 0.55, 1.0, built ? 1.0 : 0.55);
      }
      rig.buoySprite.visible = built;
      rig.droneSprite.visible = false; // Grounded 16-bit Shore Auto-Rod Stand
      rig.line.visible = built;

      if (!built) {
        rig.haulSprite.visible = false;
        // Float crisp 16-bit '?' marker above unbuilt stakes!
        if (qTex) {
          rig.statusSprite.visible = true;
          if (rig.statusMat.map !== qTex) {
            rig.statusMat.map = qTex;
            rig.statusMat.needsUpdate = true;
          }
          rig.statusSprite.scale.set(0.52, 0.65, 1);
          rig.statusSprite.position.set(rig.rigX, 1.48 + Math.sin(elapsedTime * 3.2 + idx) * 0.08, rig.rigZ);
        } else {
          rig.statusSprite.visible = false;
        }
        return;
      }
      rig.statusSprite.scale.set(0.58, 0.58, 1);

      rig.statusSprite.visible = true;
      const totalStars = getAutoRodTotalStars(slotState);
      const visualTierIdx = totalStars >= 20 ? 2 : totalStars >= 10 ? 1 : 0;

      if (rig.appliedTier !== visualTierIdx) {
        rig.appliedTier = visualTierIdx;
        const rawW = this.catalog?.biomes?.auto_rod_winch || af.winchRigs[Math.min(af.winchRigs.length - 1, visualTierIdx)];
        const wSpr = this.catalog?.biomes?.auto_rod_winch ? this.getCleanWinchSprite(rawW) : rawW;
        const bSpr = af.buoys[Math.min(af.buoys.length - 1, visualTierIdx)];
        if (wSpr) { rig.rigMat.map = wSpr.texture; rig.rigMat.needsUpdate = true; }
        if (bSpr) { rig.buoyMat.map = bSpr.texture; rig.buoyMat.needsUpdate = true; }
      }

      const buoyY = 0.22 + Math.sin(elapsedTime * 3.5 + idx * 1.6) * 0.04;
      rig.buoySprite.position.set(rig.bobX, buoyY, rig.bobZ);
      this.updateRigLine(rig, buoyY + 0.08);

      const desiredOverlay = crateFull ? sprZzz : (this.crateItems.length > 0 && idx === 0 ? sprBox : sprGear);
      if (desiredOverlay && rig.statusMat.map !== desiredOverlay.texture) {
        rig.statusMat.map = desiredOverlay.texture;
        rig.statusMat.needsUpdate = true;
      }
      rig.statusSprite.position.set(rig.rigX, 2.0 + Math.sin(elapsedTime * 3.0 + idx) * 0.08, rig.rigZ);

      if (rig.pullAnimT >= 0) {
        rig.pullAnimT += dt * 2.1;
        if (rig.pullAnimT >= 1) {
          rig.pullAnimT = -1;
          rig.haulSprite.visible = false;
          this.particles.spawnLootSparkles(rig.rigX, rig.rigY + 1.1, rig.rigZ, 3, false);
        } else {
          const t = rig.pullAnimT;
          const hx = rig.bobX + (rig.rigX - rig.bobX) * t;
          const hz = rig.bobZ + (rig.rigZ - rig.bobZ) * t;
          const hy = 0.25 + (rig.rigY + 1.0 - 0.25) * t + Math.sin(t * Math.PI) * 1.25;
          rig.haulSprite.position.set(hx, hy, hz);
        }
      }

      if (!crateFull) {
        const cycleSec = getAutoRodCycleSec(slotState, autoLvl);
        const qualityStars = slotState.upgrades.quality || 0;
        const doubleChance = getAutoRodDoubleCatchChance(slotState) / 100;

        rig.timer -= dt;
        if (rig.timer <= 0) {
          rig.timer = Math.max(45, cycleSec * (0.95 + Math.random() * 0.10));
          const rollParams = {
            depthZone: qualityStars >= 3 ? 1 : 0,
            upgrades,
            selectedBaitId,
            trophyBuffs,
            isAutoFisher: true,
            autoQualityStars: qualityStars,
            isNight: envState?.phaseName === 'night',
            isRaining: Boolean(envState?.isRaining),
          };
          const caught = this.lake.rollCatch(rollParams);
          if (caught) {
            this.crateItems.push(caught);
            // Roll Twin Hook (Double Catch) bonus!
            if (doubleChance > 0 && this.crateItems.length < maxCap && Math.random() < doubleChance) {
              const bonusCaught = this.lake.rollCatch(rollParams);
              if (bonusCaught) this.crateItems.push(bonusCaught);
            }
            rig.haulMat.map = caught.sprite.texture;
            rig.haulMat.needsUpdate = true;
            const hAspect = caught.sprite.width / Math.max(1, caught.sprite.height);
            rig.haulSprite.scale.set(0.62 * hAspect, 0.62, 1);
            rig.haulSprite.visible = true;
            rig.pullAnimT = 0;

            this.particles.spawnSplashSequence(rig.bobX, rig.bobZ, 1.05, 12);
            if (this.onAutoCatchStored) {
              this.onAutoCatchStored(caught, this.crateItems.length, maxCap);
            }
          }
        }
      }
    });
  }

  simulateOfflineCatches({ elapsedSec, slotState, upgrades, selectedBaitId, trophyBuffs }) {
    const norm = normalizeWinchSlotState(slotState);
    if (!norm.built || elapsedSec < 60) return { caughtCount: 0, effectiveSec: 0 };

    const autoLvl = upgrades?.autoEfficiency || 1;
    const maxCap = this.getCrateCapacity(autoLvl, norm);
    const freeSpace = Math.max(0, maxCap - this.crateItems.length);
    if (freeSpace <= 0) return { caughtCount: 0, effectiveSec: 0, crateFull: true };

    const maxOfflineSec = getAutoRodOfflineMaxHours(norm) * 3600;
    const effectiveSec = Math.min(elapsedSec, maxOfflineSec);
    const offlineCycleSec = getAutoRodOfflineCycleSec(norm, autoLvl);
    const cycles = Math.floor(effectiveSec / offlineCycleSec);
    if (cycles <= 0) return { caughtCount: 0, effectiveSec };

    const qualityStars = norm.upgrades.quality || 0;
    const doubleChance = getAutoRodDoubleCatchChance(norm) / 100;
    const rollParams = {
      depthZone: qualityStars >= 3 ? 1 : 0,
      upgrades,
      selectedBaitId,
      trophyBuffs,
      isAutoFisher: true,
      autoQualityStars: qualityStars,
      isNight: false,
      isRaining: false,
    };

    let caughtCount = 0;
    for (let i = 0; i < cycles && this.crateItems.length < maxCap; i++) {
      const c1 = this.lake.rollCatch(rollParams);
      if (c1) {
        this.crateItems.push(c1);
        caughtCount++;
      }
      if (doubleChance > 0 && this.crateItems.length < maxCap && Math.random() < doubleChance) {
        const c2 = this.lake.rollCatch(rollParams);
        if (c2) {
          this.crateItems.push(c2);
          caughtCount++;
        }
      }
    }
    return { caughtCount, effectiveSec, crateFull: this.crateItems.length >= maxCap };
  }

  collectCrate() {
    if (this.crateItems.length === 0) return null;
    const items = [...this.crateItems];
    this.crateItems = [];
    return items;
  }
}
