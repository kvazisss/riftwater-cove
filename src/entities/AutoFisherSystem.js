import * as THREE from 'three';
import { DRONE_MODES } from '../data/gameData.js';
import { getShoreX } from '../world/WorldBuilder.js';

// 1 Auto-Fishing Rod Stand per Biome — placed on the cozy Top-Right Water Island!
export const WINCH_SLOT_DEFS = [
  { id: 0, name: 'Island Auto-Rod', fixedX: 10.9, z: -5.5, standX: 9.8, standZ: -5.5, reachX: 13.8, buildCost: 10000 },
];

export const BIOME_WINCH_ECONOMY = {
  peninsula: { buildCost: 10000, tier2Cost: 18000, tier3Cost: 32000  },
  marsh:     { buildCost: 16000, tier2Cost: 28000, tier3Cost: 48000  },
  fjord:     { buildCost: 24000, tier2Cost: 42000, tier3Cost: 70000  },
  atoll:     { buildCost: 36000, tier2Cost: 62000, tier3Cost: 100000 },
  chasm:     { buildCost: 52000, tier2Cost: 88000, tier3Cost: 145000 },
  void:      { buildCost: 75000, tier2Cost: 125000, tier3Cost: 210000 },
};

export function getBiomeWinchCosts(biomeId = 'peninsula') {
  return BIOME_WINCH_ECONOMY[biomeId] || BIOME_WINCH_ECONOMY.peninsula;
}

// Hard-capped Auto-Rod interval: Tier 1 = 150s, Tier 2 = 105s, Tier 3 (MAX) = 60s (never faster than 1 fish/min!)
export function getAutoRodCycleSec(tier = 1, modeId = 'speed', autoLvl = 1) {
  const baseByTier = tier >= 3 ? 60 : tier === 2 ? 105 : 150;
  const lvlBonus = Math.max(0, (autoLvl - 1) * 4);
  const modeDelta = modeId === 'speed' ? -8 : modeId === 'deep' ? 12 : 6;
  return Math.max(60, Math.round(baseByTier - lvlBonus + modeDelta));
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

  getCrateCapacity(autoLevel = 1) {
    return 15 + (autoLevel - 1) * 8;
  }

  getSlotUpgradeCost(currentTier) {
    return currentTier === 1 ? 85 : 190;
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

    const winchSpr = this.catalog?.biomes?.auto_rod_winch || af.winchRigs[0];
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

      // 1. Pier Winch Rig Billboard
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
      statusSprite.renderOrder = 410;
      this.group.add(statusSprite);

      // 6. Flying Caught Sprite
      const haulMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
      const haulSprite = new THREE.Sprite(haulMat);
      haulSprite.scale.set(0.78, 0.58, 1);
      haulSprite.visible = false;
      haulSprite.renderOrder = 415;
      this.group.add(haulSprite);

      this.rigs.push({
        def,
        rigX,
        rigY,
        rigZ,
        bobX,
        bobZ,
        stakeSprite,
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
    const startX = rig.rigX + 0.52;
    const startY = rig.rigY + 1.25;
    const startZ = rig.rigZ;
    const arr = rig.lineGeo.attributes.position.array;
    const segs = arr.length / 3;
    for (let i = 0; i < segs; i++) {
      const t = i / (segs - 1);
      arr[i * 3] = startX + (rig.bobX - startX) * t;
      arr[i * 3 + 1] = startY + (buoyY - startY) * t - Math.sin(t * Math.PI) * 0.16;
      arr[i * 3 + 2] = startZ + (rig.bobZ - startZ) * t;
    }
    rig.lineGeo.attributes.position.needsUpdate = true;
  }

  update(dt, elapsedTime, gameContext) {
    const af = this.catalog?.sheet2?.autoFisher;
    const overlays = this.catalog?.sheet3?.upgrades?.autoOverlays || [];
    if (!af) return;

    const { upgrades, activeWinchSlot, selectedBaitId, trophyBuffs, envState, biomeId } = gameContext;
    this.group.visible = !envState?.isInterior;
    if (!this.group.visible) return;
    const autoLvl = upgrades.autoEfficiency || 1;
    const maxCap = this.getCrateCapacity(autoLvl);
    const crateFull = this.crateItems.length >= maxCap;
    const globalDroneSpeed = (1 + (autoLvl - 1) * 0.10) * (1 + (trophyBuffs.autoSpeed || 0));

    const sprBox = overlays[0];
    const sprGear = overlays[1] || overlays[0];
    const sprArrow = overlays[2] || overlays[0];
    const sprZzz = overlays[3] || overlays[4] || overlays[0];

    this.rigs.forEach((rig, idx) => {
      const slotState = activeWinchSlot || { built: false, tier: 1, mode: 'speed' };
      const built = Boolean(slotState.built);

      rig.stakeSprite.visible = !built;
      rig.rigSprite.visible = built;
      rig.buoySprite.visible = built;
      rig.droneSprite.visible = false; // Grounded 16-bit Shore Auto-Rod Stand (no sci-fi hover drone!)
      rig.line.visible = built;

      if (!built) {
        rig.haulSprite.visible = false;
        // Float subtle green build arrow above unbuilt stakes!
        if (sprArrow) {
          rig.statusSprite.visible = true;
          if (rig.statusMat.map !== sprArrow.texture) {
            rig.statusMat.map = sprArrow.texture;
            rig.statusMat.needsUpdate = true;
          }
          rig.statusSprite.position.set(rig.rigX, 1.48 + Math.sin(elapsedTime * 3.2 + idx) * 0.08, rig.rigZ);
        } else {
          rig.statusSprite.visible = false;
        }
        return;
      }

      rig.statusSprite.visible = true;
      const tierIdx = Math.max(0, Math.min(2, (slotState.tier || 1) - 1));
      const modeObj = DRONE_MODES.find((m) => m.id === slotState.mode) || DRONE_MODES[0];

      if (rig.appliedTier !== tierIdx || rig.appliedMode !== modeObj.id) {
        rig.appliedTier = tierIdx;
        rig.appliedMode = modeObj.id;
        const wSpr = this.catalog?.biomes?.auto_rod_winch || af.winchRigs[Math.min(af.winchRigs.length - 1, tierIdx)];
        const bSpr = af.buoys[Math.min(af.buoys.length - 1, tierIdx)];
        const dSpr = af.drones[Math.min(af.drones.length - 1, modeObj.droneSpriteIdx)];
        if (wSpr) { rig.rigMat.map = wSpr.texture; rig.rigMat.needsUpdate = true; }
        if (bSpr) { rig.buoyMat.map = bSpr.texture; rig.buoyMat.needsUpdate = true; }
        if (dSpr) { rig.droneMat.map = dSpr.texture; rig.droneMat.needsUpdate = true; }
      }

      const buoyY = 0.22 + Math.sin(elapsedTime * 3.5 + idx * 1.6) * 0.04;
      const droneY = 1.12 + Math.sin(elapsedTime * 4.8 + idx * 2.1) * 0.09;
      rig.buoySprite.position.set(rig.bobX, buoyY, rig.bobZ);
      rig.droneSprite.position.set(rig.bobX, droneY, rig.bobZ - 0.02);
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
        // Strictly capped >= 60s (max 1 fish/minute even at Tier 3 + max upgrades!)
        const cycleSec = getAutoRodCycleSec(tierIdx + 1, modeObj.id, autoLvl);

        rig.timer -= dt;
        if (rig.timer <= 0) {
          rig.timer = Math.max(60, cycleSec * (0.95 + Math.random() * 0.12));
          const depthZone = modeObj.id === 'deep' ? 1 : 0;
          const caught = this.lake.rollCatch({
            depthZone,
            upgrades,
            selectedBaitId,
            trophyBuffs,
            isAutoFisher: true,
            droneMode: modeObj.id,
            isNight: envState?.phaseName === 'night',
            isRaining: Boolean(envState?.isRaining),
          });
          if (caught) {
            this.crateItems.push(caught);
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

  collectCrate() {
    if (this.crateItems.length === 0) return null;
    const items = [...this.crateItems];
    this.crateItems = [];
    return items;
  }
}
