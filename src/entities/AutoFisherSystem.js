import * as THREE from 'three';
import { UPGRADE_TRACKS, getUpgradeCost } from '../data/gameData.js';
import { getShoreX } from '../world/WorldBuilder.js';

export class AutoFisherSystem {
  constructor(scene, catalog, lake, particles, sfx) {
    this.scene = scene;
    this.catalog = catalog;
    this.lake = lake;
    this.particles = particles;
    this.sfx = sfx;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    // 4 Pier & Shore Winch Slots (2 on North/South Pier Catwalk Wings + 2 along Upper/Lower Coves)
    this.slotDefs = [
      { id: 0, fixedX: 3.25, z: -2.05, reachX: 5.55, minLvl: 1 },
      { id: 1, fixedX: 3.25, z:  3.55, reachX: 5.55, minLvl: 1 },
      { id: 2, fixedX: null, z: -4.45, reachOffset: 2.35, minLvl: 3 },
      { id: 3, fixedX: null, z:  5.75, reachOffset: 2.35, minLvl: 6 },
    ];

    this.rigs = [];
    this.crateItems = [];
    this.onAutoCatchStored = null;
  }

  setCatalog(catalog) {
    this.catalog = catalog;
    this.buildRigs();
  }

  getActiveRigCount(autoLevel = 1) {
    if (autoLevel >= 6) return 4;
    if (autoLevel >= 3) return 3;
    return 2;
  }

  getRigTierIndex(autoLevel = 1) {
    if (autoLevel >= 7) return 2; // Tier 3 Heavy Iron Winch + Red Drone
    if (autoLevel >= 4) return 1; // Tier 2 Reinforced Winch + Blue Drone
    return 0;                     // Tier 1 Wooden Winch + Bronze Drone
  }

  getCrateCapacity(autoLevel = 1) {
    return 15 + (autoLevel - 1) * 8;
  }

  getCycleSeconds(autoLevel = 1, trophyBuffs = {}) {
    const base = Math.max(2.6, 7.6 - (autoLevel - 1) * 0.54);
    const speedBonus = 1 + (trophyBuffs.autoSpeed || 0);
    return base / speedBonus;
  }

  buildRigs() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.rigs = [];

    const af = this.catalog?.sheet2?.autoFisher;
    const overlays = this.catalog?.sheet3?.upgrades?.autoOverlays || [];
    if (!af) return;

    const winchSpr = af.winchRigs[0];
    const buoySpr = af.buoys[0] || af.smallBobbers[0];
    const droneSpr = af.drones[0] || buoySpr;

    this.slotDefs.forEach((def, idx) => {
      const shoreX = getShoreX(def.z);
      const rigX = def.fixedX !== null ? def.fixedX : shoreX - 0.15;
      const rigY = 0.30;
      const rigZ = def.z;
      const bobX = def.reachX !== undefined ? def.reachX : shoreX + def.reachOffset;
      const bobZ = def.z + 0.1;

      // 1. Pier Winch Rig Billboard (Layer 4)
      const rigMat = new THREE.SpriteMaterial({ map: winchSpr.texture, transparent: true });
      const rigSprite = new THREE.Sprite(rigMat);
      rigSprite.center.set(0.5, 0.04);
      const rigAspect = winchSpr.width / Math.max(1, winchSpr.height);
      rigSprite.scale.set(1.75 * rigAspect, 1.75, 1);
      rigSprite.position.set(rigX, rigY, rigZ);
      rigSprite.renderOrder = 100 + Math.round((rigZ + 20) * 10);
      this.group.add(rigSprite);

      // 2. Floating Water Buoy Bobber (Sheet 2)
      const buoyMat = new THREE.SpriteMaterial({ map: buoySpr.texture, transparent: true });
      const buoySprite = new THREE.Sprite(buoyMat);
      buoySprite.scale.set(0.68, 0.74, 1);
      buoySprite.position.set(bobX, 0.22, bobZ);
      buoySprite.renderOrder = 100 + Math.round((bobZ + 20) * 10);
      this.group.add(buoySprite);

      // 3. Hovering Mechanical Fishing Drone above Water (Sheet 2 bronze/blue/red drones!)
      const droneMat = new THREE.SpriteMaterial({ map: droneSpr.texture, transparent: true });
      const droneSprite = new THREE.Sprite(droneMat);
      const dAspect = droneSpr.width / Math.max(1, droneSpr.height);
      droneSprite.scale.set(1.15 * dAspect, 1.15, 1);
      droneSprite.position.set(bobX, 1.05, bobZ - 0.02);
      droneSprite.renderOrder = 100 + Math.round((bobZ + 20) * 10) + 2;
      this.group.add(droneSprite);

      // 4. Curved 3D Line from Winch Rig to Buoy
      const segs = 12;
      const pts = new Float32Array(segs * 3);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      const lineMat = new THREE.LineBasicMaterial({ color: 0xeaf4fc, transparent: true, opacity: 0.85 });
      const line = new THREE.Line(lineGeo, lineMat);
      line.frustumCulled = false;
      line.renderOrder = 300;
      this.group.add(line);

      // 5. Floating Status Icon above Winch Rig (Layer 5: y = 1.55 — Sheet 3 Zzz / Box / Green Upgrade Arrow!)
      const statusMat = new THREE.SpriteMaterial({
        map: overlays[0] ? overlays[0].texture : winchSpr.texture,
        transparent: true,
        depthWrite: false,
      });
      const statusSprite = new THREE.Sprite(statusMat);
      statusSprite.scale.set(0.62, 0.62, 1);
      statusSprite.position.set(rigX, 1.95, rigZ);
      statusSprite.renderOrder = 410;
      this.group.add(statusSprite);

      // 6. Flying Caught Sprite from Sheet 1 when hauling in an autonomous catch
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
        timer: 2.1 + idx * 1.9,
        pullAnimT: -1,
        appliedTier: -1,
      });
    });
  }

  refreshShorePositions() {
    for (const r of this.rigs) {
      const shoreX = getShoreX(r.def.z);
      r.rigX = r.def.fixedX !== null ? r.def.fixedX : shoreX - 0.15;
      r.bobX = r.def.reachX !== undefined ? r.def.reachX : shoreX + r.def.reachOffset;
      r.rigSprite.position.set(r.rigX, r.rigY, r.rigZ);
    }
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

    const { upgrades, selectedBaitId, trophyBuffs, gold } = gameContext;
    const autoLvl = upgrades.autoEfficiency || 1;
    const activeCount = this.getActiveRigCount(autoLvl);
    const tierIdx = this.getRigTierIndex(autoLvl);
    const maxCap = this.getCrateCapacity(autoLvl);
    const cycleSec = this.getCycleSeconds(autoLvl, trophyBuffs);

    const autoTrack = UPGRADE_TRACKS.find((t) => t.id === 'autoEfficiency');
    const canUpgradeAuto = autoLvl < autoTrack.maxLevel && gold >= getUpgradeCost(autoTrack, autoLvl);
    const crateFull = this.crateItems.length >= maxCap;

    // Sheet 3 Band 3 Auto-Fisher Status Overlay sprites:
    // [0]=Supply Box, [1]=Gear, [2]=Green Upgrade Arrow, [3]=Zzz Orange, [4]=Zzz Blue
    const sprBox = overlays[0];
    const sprGear = overlays[1] || overlays[0];
    const sprArrow = overlays[2] || overlays[0];
    const sprZzz = overlays[3] || overlays[4] || overlays[0];

    this.rigs.forEach((rig, idx) => {
      const unlocked = idx < activeCount;
      rig.rigSprite.visible = unlocked;
      rig.buoySprite.visible = unlocked;
      rig.droneSprite.visible = unlocked;
      rig.line.visible = unlocked;
      rig.statusSprite.visible = unlocked;
      if (!unlocked) {
        rig.haulSprite.visible = false;
        return;
      }

      // Sync Winch Rig, Buoy & Hovering Drone sprites to current upgrade tier!
      if (rig.appliedTier !== tierIdx) {
        rig.appliedTier = tierIdx;
        const wSpr = af.winchRigs[Math.min(af.winchRigs.length - 1, tierIdx)];
        const bSpr = af.buoys[Math.min(af.buoys.length - 1, tierIdx)];
        const dSpr = af.drones[Math.min(af.drones.length - 1, tierIdx)];
        if (wSpr) { rig.rigMat.map = wSpr.texture; rig.rigMat.needsUpdate = true; }
        if (bSpr) { rig.buoyMat.map = bSpr.texture; rig.buoyMat.needsUpdate = true; }
        if (dSpr) { rig.droneMat.map = dSpr.texture; rig.droneMat.needsUpdate = true; }
      }

      // Bobbing Buoy & Hovering Drone Motion
      const buoyY = 0.22 + Math.sin(elapsedTime * 3.5 + idx * 1.6) * 0.04;
      const droneY = 1.12 + Math.sin(elapsedTime * 4.8 + idx * 2.1) * 0.09;
      rig.buoySprite.position.set(rig.bobX, buoyY, rig.bobZ);
      rig.droneSprite.position.set(rig.bobX, droneY, rig.bobZ - 0.02);
      this.updateRigLine(rig, buoyY + 0.08);

      // Update Floating Layer 5 Status Overlay (`Zzz` if crate full, `Green Arrow` if upgradeable, `Box` if crate has fish, `Gear` otherwise)
      let desiredOverlay = sprGear;
      if (crateFull) desiredOverlay = sprZzz;
      else if (canUpgradeAuto && idx === 0) desiredOverlay = sprArrow;
      else if (this.crateItems.length > 0 && idx === 1) desiredOverlay = sprBox;

      if (desiredOverlay && rig.statusMat.map !== desiredOverlay.texture) {
        rig.statusMat.map = desiredOverlay.texture;
        rig.statusMat.needsUpdate = true;
      }
      rig.statusSprite.position.y = 2.0 + Math.sin(elapsedTime * 3.0 + idx) * 0.08;

      // Autonomous Pull Haul Animation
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

      // Autonomous Catch Cycle
      if (!crateFull) {
        rig.timer -= dt;
        if (rig.timer <= 0) {
          rig.timer = cycleSec * (0.88 + Math.random() * 0.24);
          const depthZone = autoLvl >= 7 ? 1 : 0;
          const caught = this.lake.rollCatch({
            depthZone,
            upgrades,
            selectedBaitId,
            trophyBuffs,
            isAutoFisher: true,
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
