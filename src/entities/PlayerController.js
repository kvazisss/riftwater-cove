import * as THREE from 'three';
import { BAIT_TYPES } from '../data/gameData.js';
import { getShoreX, DOCK_BOUNDS } from '../world/WorldBuilder.js';

export const FISHING_STATES = {
  IDLE: 'IDLE',
  WALKING: 'WALKING',
  CASTING: 'CASTING',
  NIBBLING: 'NIBBLING',
  FIGHTING: 'FIGHTING',
  REELING: 'REELING',
};

export const BOAT_DOCK_POS = { x: 7.55, z: 1.15, pierStandX: 6.25, pierStandZ: 0.95 };

export class PlayerController {
  constructor(scene, catalog, world, lake, particles, sfx) {
    this.scene = scene;
    this.catalog = catalog;
    this.world = world;
    this.lake = lake;
    this.particles = particles;
    this.sfx = sfx;

    this.x = 5.2;
    this.z = 0.9;
    this.y = DOCK_BOUNDS.deckY;
    this.facing = 'right';
    this.moveSpeed = 5.4;

    this.inBoat = false;
    this.boatX = BOAT_DOCK_POS.x;
    this.boatZ = BOAT_DOCK_POS.z;
    this.boatFacingLeft = false;
    this.oarTimer = 0;

    this.state = FISHING_STATES.IDLE;
    this.walkAnimTime = 0;
    this.castAnimTime = 0;
    this.fightAnimTime = 0;
    this.stepSoundTimer = 0;

    // Wooden Rowboat Sprite Group moored at South Pier Edge!
    this.boatGroup = new THREE.Group();
    this.boatGroup.position.set(this.boatX, 0.21, this.boatZ);
    this.boatMat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const boatGeo = new THREE.PlaneGeometry(2.55, 1.38);
    boatGeo.rotateX(-Math.PI / 2);
    this.boatMesh = new THREE.Mesh(boatGeo, this.boatMat);
    this.boatMesh.renderOrder = 35;
    this.boatGroup.add(this.boatMesh);

    const boatGlowGeo = new THREE.CircleGeometry(1.15, 12);
    boatGlowGeo.rotateX(-Math.PI / 2);
    this.boatLanternGlow = new THREE.Mesh(
      boatGlowGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffc864,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.boatLanternGlow.position.set(0.9, 0.02, 0);
    this.boatLanternGlow.renderOrder = 392;
    this.boatGroup.add(this.boatLanternGlow);
    this.scene.add(this.boatGroup);

    // Layer 4 Player Billboard + Flat Shadow
    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);

    const shGeo = new THREE.CircleGeometry(0.46, 12);
    shGeo.rotateX(-Math.PI / 2);
    shGeo.scale(1.1, 1, 0.6);
    const shMat = new THREE.MeshBasicMaterial({
      color: 0x09110d,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(shGeo, shMat);
    this.shadowMesh.position.y = 0.01;
    this.shadowMesh.renderOrder = 38;
    this.group.add(this.shadowMesh);

    this.spriteMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false });
    this.sprite = new THREE.Sprite(this.spriteMat);
    this.sprite.center.set(0.5, 0.03);
    this.sprite.scale.set(1.5, 1.9, 1);
    this.group.add(this.sprite);
    this.scene.add(this.group);

    // Layer 5 Triumph Starburst + Hoisted Caught Item Sprite
    this.starburstMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
    this.starburstSprite = new THREE.Sprite(this.starburstMat);
    this.starburstSprite.scale.set(1.55, 1.55, 1);
    this.starburstSprite.visible = false;
    this.starburstSprite.renderOrder = 425;
    this.scene.add(this.starburstSprite);

    this.caughtSpriteMat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false });
    this.caughtSprite = new THREE.Sprite(this.caughtSpriteMat);
    this.caughtSprite.visible = false;
    this.caughtSprite.renderOrder = 430;
    this.scene.add(this.caughtSprite);

    // Bobber Sprite
    this.bobberMat = new THREE.SpriteMaterial({ transparent: true });
    this.bobberSprite = new THREE.Sprite(this.bobberMat);
    this.bobberSprite.scale.set(0.68, 0.68, 1);
    this.bobberSprite.visible = false;
    this.bobberSprite.renderOrder = 260;
    this.scene.add(this.bobberSprite);

    // 3D Curved Fishing Line
    this.linePointsCount = 20;
    const linePositions = new Float32Array(this.linePointsCount * 3);
    this.lineGeo = new THREE.BufferGeometry();
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    this.lineMat = new THREE.LineBasicMaterial({ color: 0xf4f8fc, transparent: true, opacity: 0.92 });
    this.fishingLine = new THREE.Line(this.lineGeo, this.lineMat);
    this.fishingLine.visible = false;
    this.fishingLine.frustumCulled = false;
    this.fishingLine.renderOrder = 350;
    this.scene.add(this.fishingLine);

    this.castCharging = false;
    this.castPower = 0;
    this.castPowerDir = 1;
    this.castDirX = 1;
    this.castDirZ = 0;
    this.bobber = {
      active: false,
      inWater: false,
      startX: 0,
      startZ: 0,
      targetX: 0,
      targetZ: 0,
      x: 0,
      y: 0,
      z: 0,
      flightT: 0,
      depthZone: 0,
      hotspotHit: null,
    };

    this.nibbleStage = 'WAITING';
    this.waitTimer = 0;
    this.nextRippleTimer = 0;
    this.biteWindowTimer = 0;
    this.pendingCatch = null;

    // Horizontal Tension Bar + Two-Phase Boss Thrash State!
    this.reel = {
      barPos: 0.22,
      barVel: 0,
      barWidth: 0.32,
      fishPos: 0.30,
      fishTarget: 0.58,
      fishVel: 0,
      fishRetargetTimer: 0.4,
      progress: 0.38,
      tickSoundTimer: 0,
      splashTimer: 0,
      thrashing: false,
      thrashTimer: 0,
      nextThrashCooldown: 99,
    };

    this.reelAnimT = 0;
    this.triumphTimer = 0;

    this.keys = {};
    this.holdingAction = false;
    this.autoWalkTarget = null;
    this.onCatchComplete = null;
    this.onArriveLandmark = null;
    this.onToast = null;

    this.syncCatalogTextures();
  }

  setCatalog(catalog) {
    this.catalog = catalog;
    this.syncCatalogTextures();
  }

  syncCatalogTextures() {
    const p = this.catalog?.sheet3?.player;
    const s2Bob = this.catalog?.sheet2?.autoFisher?.smallBobbers;
    const s3Bob = this.catalog?.sheet3?.vfx?.bobberIndicators;
    const boatSpr = this.catalog?.custom?.rowboat;

    if (boatSpr) {
      const bTex = boatSpr.texture.clone();
      bTex.needsUpdate = true;
      bTex.wrapS = THREE.RepeatWrapping;
      this.boatMat.map = bTex;
      this.boatMat.needsUpdate = true;
    }
    if (p?.walkRight?.[0]) this.applyPlayerFrame(p.walkRight[0]);
    if (p?.triumphStarburst) {
      this.starburstMat.map = p.triumphStarburst.texture;
      this.starburstMat.needsUpdate = true;
    }
    const bobSpr = s2Bob?.[1] || s2Bob?.[0] || s3Bob?.[0];
    if (bobSpr) {
      this.bobberMat.map = bobSpr.texture;
      this.bobberMat.needsUpdate = true;
    }
  }

  applyPlayerFrame(spr) {
    if (!spr) return;
    if (this.spriteMat.map !== spr.texture) {
      this.spriteMat.map = spr.texture;
      this.spriteMat.needsUpdate = true;
      const h = 1.92;
      const w = h * (spr.width / Math.max(1, spr.height));
      this.sprite.scale.set(Math.min(2.6, w), h, 1);
    }
  }

  // Board or Disembark the Wooden Rowboat at the South Pier Edge!
  isNearRowboatPrompt() {
    if (this.inBoat) {
      const distPier = Math.hypot(this.boatX - BOAT_DOCK_POS.x, this.boatZ - BOAT_DOCK_POS.z);
      if (distPier <= 3.1) {
        return { key: 'boat', label: 'Moor Rowboat on Pier' };
      }
      return null;
    }
    const d = Math.hypot(this.x - BOAT_DOCK_POS.pierStandX, this.z - BOAT_DOCK_POS.pierStandZ);
    if (d <= 2.15) {
      return { key: 'boat', label: 'Board Wooden Rowboat' };
    }
    return null;
  }

  toggleRowboat() {
    if (this.state !== FISHING_STATES.IDLE && this.state !== FISHING_STATES.WALKING) return false;
    this.autoWalkTarget = null;

    if (!this.inBoat) {
      this.inBoat = true;
      this.x = this.boatX;
      this.z = this.boatZ;
      this.y = 0.25;
      this.shadowMesh.visible = false;
      this.particles.spawnRipple(this.boatX, this.boatZ, 1.35);
      this.sfx.playOarRow();
      if (this.onToast) this.onToast('Aboard Rowboat — Sail with WASD & cast into deep waters!');
      return true;
    } else {
      const distPier = Math.hypot(this.boatX - BOAT_DOCK_POS.x, this.boatZ - BOAT_DOCK_POS.z);
      if (distPier > 3.2) {
        if (this.onToast) this.onToast('Row back to the wooden pier to disembark');
        return false;
      }
      this.inBoat = false;
      this.boatX = BOAT_DOCK_POS.x;
      this.boatZ = BOAT_DOCK_POS.z;
      this.x = BOAT_DOCK_POS.pierStandX;
      this.z = BOAT_DOCK_POS.pierStandZ;
      this.y = DOCK_BOUNDS.deckY;
      this.shadowMesh.visible = true;
      this.sfx.playStep();
      if (this.onToast) this.onToast('Moored Rowboat at the pier');
      return true;
    }
  }

  isBoatWaterValid(bx, bz) {
    if (bz < -9.2 || bz > 9.2 || bx > 20.2) return false;
    const minWaterX = getShoreX(bz) + 1.15;
    if (bx < minWaterX) return false;
    // Avoid colliding through the wooden pier deck & catwalk wings
    if (bx < DOCK_BOUNDS.maxX + 0.55 && bz > DOCK_BOUNDS.minZ - 0.55 && bz < DOCK_BOUNDS.maxZ + 0.42) {
      return false;
    }
    if (bx < 4.1 && bz > -2.6 && bz < 4.2) return false;
    return true;
  }

  walkToPoint(tx, tz, landmarkKey = null) {
    if (this.inBoat) return;
    if (this.state !== FISHING_STATES.IDLE && this.state !== FISHING_STATES.WALKING) return;
    this.autoWalkTarget = { x: tx, z: tz, landmarkKey };
  }

  canCastFromHere() {
    if (this.inBoat) return true;
    const onDock =
      this.x >= DOCK_BOUNDS.minX + 0.3 &&
      this.x <= DOCK_BOUNDS.maxX &&
      this.z >= -2.5 &&
      this.z <= 4.2;
    if (onDock) return true;
    return getShoreX(this.z) - this.x <= 2.5;
  }

  getMaxCastDistance(upgrades, trophyBuffs) {
    const rangeLvl = upgrades.castRange || 1;
    const bonus = 1 + (trophyBuffs.castBonus || 0);
    return (5.8 + (rangeLvl - 1) * 1.35) * bonus;
  }

  beginCastCharge(aimWorldPoint = null) {
    this.autoWalkTarget = null;
    if (this.state !== FISHING_STATES.IDLE && this.state !== FISHING_STATES.WALKING) return false;
    if (!this.canCastFromHere()) {
      if (this.onToast) this.onToast('Walk onto the pier, shoreline, or rowboat to cast');
      return false;
    }

    if (aimWorldPoint && this.inBoat) {
      const dx = aimWorldPoint.x - this.x;
      const dz = aimWorldPoint.z - this.z;
      const len = Math.hypot(dx, dz) || 1;
      this.castDirX = dx / len;
      this.castDirZ = dz / len;
      this.facing = dx < 0 ? 'left' : 'right';
    } else {
      this.castDirX = 1;
      this.castDirZ = 0;
      this.facing = 'right';
    }

    this.state = FISHING_STATES.CASTING;
    this.castCharging = true;
    this.castPower = 0.12;
    this.castPowerDir = 1;
    this.castAnimTime = 0;
    this.triumphTimer = 0;
    this.caughtSprite.visible = false;
    this.starburstSprite.visible = false;
    this.bobber.active = false;
    this.bobber.inWater = false;
    return true;
  }

  releaseCastCharge(upgrades, trophyBuffs, targetWorldZOffset = 0) {
    if (this.state !== FISHING_STATES.CASTING || !this.castCharging) return;
    this.castCharging = false;
    this.castAnimTime = 0;

    const maxDist = this.getMaxCastDistance(upgrades, trophyBuffs);
    const minDist = this.inBoat ? 1.8 : 2.4;
    const dist = minDist + (maxDist - minDist) * Math.max(0.08, this.castPower);

    let targetX = this.x + this.castDirX * dist;
    let targetZ = Math.max(-9.0, Math.min(9.0, this.z + (this.inBoat ? this.castDirZ * dist : targetWorldZOffset)));
    const minWaterX = getShoreX(targetZ) + 1.15;
    if (targetX < minWaterX) targetX = minWaterX;
    targetX = Math.min(20.5, targetX);

    this.bobber.active = true;
    this.bobber.inWater = false;
    this.bobber.startX = this.x + (this.facing === 'left' ? -0.6 : 0.65);
    this.bobber.startZ = this.z;
    this.bobber.targetX = targetX;
    this.bobber.targetZ = targetZ;
    this.bobber.x = this.bobber.startX;
    this.bobber.z = this.bobber.startZ;
    this.bobber.y = this.y + 1.0;
    this.bobber.flightT = 0;
    this.bobber.depthZone = this.lake.getDepthZone(targetX, targetZ);
    this.bobber.hotspotHit = this.lake.findHotspotAt(targetX, targetZ);

    this.bobberSprite.visible = true;
    this.fishingLine.visible = true;
    this.sfx.playCast();
  }

  cancelFishing() {
    this.state = FISHING_STATES.IDLE;
    this.castCharging = false;
    this.bobber.active = false;
    this.bobber.inWater = false;
    this.bobberSprite.visible = false;
    this.fishingLine.visible = false;
    this.caughtSprite.visible = false;
    this.starburstSprite.visible = false;
    this.pendingCatch = null;
  }

  triggerHookAttempt(upgrades, trophyBuffs) {
    if (this.state !== FISHING_STATES.NIBBLING) return;
    if (this.nibbleStage === 'BITE_ACTIVE' && this.pendingCatch) {
      this.enterFightingState(upgrades, trophyBuffs);
    } else {
      this.sfx.playSplash(false);
      this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, 1.0, 12);
      this.cancelFishing();
    }
  }

  enterFightingState(upgrades, trophyBuffs) {
    this.state = FISHING_STATES.FIGHTING;
    this.fightAnimTime = 0;
    const reelLvl = upgrades.reelStrength || 1;
    const safeBonus = (reelLvl - 1) * 0.022 + (trophyBuffs.safeZone || 0) * 0.25;

    this.reel.barWidth = Math.min(0.54, 0.32 + safeBonus);
    this.reel.barPos = 0.20;
    this.reel.barVel = 0;
    this.reel.fishPos = 0.28;
    this.reel.fishTarget = 0.60;
    this.reel.fishVel = 0;
    this.reel.fishRetargetTimer = 0.35;
    this.reel.progress = 0.38;
    this.reel.splashTimer = 0;

    // Enable Two-Phase Boss Thrash bursts on Rare+ / Heavy Specimens!
    this.reel.thrashing = false;
    this.reel.thrashTimer = 0;
    this.reel.nextThrashCooldown =
      this.pendingCatch && this.pendingCatch.difficulty >= 0.45 ? 2.4 + Math.random() * 1.2 : 999;

    this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, 1.45, 12);
  }

  updateFishingLine(endX, endY, endZ, taut = false) {
    const dirSign = this.facing === 'left' ? -1 : 1;
    const startX = this.x + 0.66 * dirSign;
    const startY = this.y + (this.state === FISHING_STATES.FIGHTING ? 1.42 : 1.18);
    const startZ = this.z + 0.03;

    const pos = this.lineGeo.attributes.position.array;
    for (let i = 0; i < this.linePointsCount; i++) {
      const t = i / (this.linePointsCount - 1);
      pos[i * 3] = startX + (endX - startX) * t;
      pos[i * 3 + 1] = startY + (endY - startY) * t - Math.sin(t * Math.PI) * (taut ? 0.05 : 0.28);
      pos[i * 3 + 2] = startZ + (endZ - startZ) * t;
    }
    this.lineGeo.attributes.position.needsUpdate = true;
  }

  update(dt, elapsedTime, gameContext) {
    const { upgrades, selectedBaitId, trophyBuffs, modalOpen, envState } = gameContext;
    const pAnims = this.catalog?.sheet3?.player;

    if (this.triumphTimer > 0) {
      this.triumphTimer -= dt;
      this.starburstMat.rotation = elapsedTime * 2.0;
      if (this.triumphTimer <= 0 && this.state === FISHING_STATES.IDLE) {
        this.caughtSprite.visible = false;
        this.starburstSprite.visible = false;
      }
    }

    // 1. WALKING ON LAND/PIER OR SAILING WOODEN ROWBOAT ON THE LAKE!
    if ((this.state === FISHING_STATES.IDLE || this.state === FISHING_STATES.WALKING) && !modalOpen) {
      let mx = 0;
      let mz = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) mz -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) mz += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) mx -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) mx += 1;

      if (this.inBoat) {
        if (mx !== 0 || mz !== 0) {
          this.triumphTimer = 0;
          this.caughtSprite.visible = false;
          this.starburstSprite.visible = false;

          const len = Math.hypot(mx, mz);
          mx /= len;
          mz /= len;
          if (Math.abs(mx) > 0.1) {
            this.facing = mx < 0 ? 'left' : 'right';
            this.boatFacingLeft = mx < 0;
          }

          const boatSpeed = 4.8;
          const nx = this.boatX + mx * boatSpeed * dt;
          const nz = this.boatZ + mz * boatSpeed * dt;
          if (this.isBoatWaterValid(nx, this.boatZ)) this.boatX = nx;
          if (this.isBoatWaterValid(this.boatX, nz)) this.boatZ = nz;

          this.x = this.boatX;
          this.z = this.boatZ - 0.05;
          this.state = FISHING_STATES.WALKING;

          this.oarTimer -= dt;
          if (this.oarTimer <= 0) {
            this.oarTimer = 0.42;
            this.sfx.playOarRow();
            this.particles.spawnRipple(this.boatX, this.boatZ, 1.2);
            this.lake.scareNear(this.boatX, this.boatZ, 1.8);
          }
        } else {
          this.state = FISHING_STATES.IDLE;
        }
      } else {
        if (mx !== 0 || mz !== 0) {
          this.autoWalkTarget = null;
        } else if (this.autoWalkTarget) {
          const dx = this.autoWalkTarget.x - this.x;
          const dz = this.autoWalkTarget.z - this.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.32) {
            const arrivedKey = this.autoWalkTarget.landmarkKey;
            this.autoWalkTarget = null;
            this.state = FISHING_STATES.IDLE;
            if (arrivedKey && this.onArriveLandmark) {
              this.onArriveLandmark(arrivedKey);
            }
          } else {
            mx = dx / dist;
            mz = dz / dist;
          }
        }

        if (mx !== 0 || mz !== 0) {
          this.triumphTimer = 0;
          this.caughtSprite.visible = false;
          this.starburstSprite.visible = false;

          const len = Math.hypot(mx, mz);
          mx /= len;
          mz /= len;

          if (Math.abs(mx) >= Math.abs(mz)) {
            this.facing = mx < 0 ? 'left' : 'right';
          } else {
            this.facing = mz < 0 ? 'up' : 'down';
          }

          const prevX = this.x;
          const prevZ = this.z;
          const nx = this.x + mx * this.moveSpeed * dt;
          const nz = this.z + mz * this.moveSpeed * dt;
          if (this.world.isWalkable(nx, this.z)) this.x = nx;
          if (this.world.isWalkable(this.x, nz)) this.z = nz;

          if (this.autoWalkTarget && Math.hypot(this.x - prevX, this.z - prevZ) < 0.002) {
            const slideZ = this.z + (mz >= 0 ? 1 : -1) * this.moveSpeed * dt;
            if (this.world.isWalkable(this.x, slideZ)) {
              this.z = slideZ;
            } else {
              this.autoWalkTarget = null;
            }
          }

          this.y = this.world.getSurfaceY(this.x, this.z);
          this.state = FISHING_STATES.WALKING;
          this.walkAnimTime += dt;
          this.stepSoundTimer -= dt;
          if (this.stepSoundTimer <= 0) {
            this.stepSoundTimer = 0.28;
            this.sfx.playStep();
          }
        } else {
          this.state = FISHING_STATES.IDLE;
        }
      }
    }

    // Update Rowboat Bobbing & Orientation on Water
    const boatBob = Math.sin(elapsedTime * 3.1) * 0.025;
    this.boatGroup.position.set(this.boatX, 0.20 + boatBob, this.boatZ);
    this.boatMesh.rotation.z = Math.sin(elapsedTime * 2.4) * 0.035;
    if (this.boatMat.map) {
      this.boatMat.map.repeat.x = this.boatFacingLeft ? -1 : 1;
      this.boatMat.map.offset.x = this.boatFacingLeft ? 1 : 0;
    }
    this.boatLanternGlow.position.x = this.boatFacingLeft ? -0.9 : 0.9;
    this.boatLanternGlow.material.opacity = envState?.phaseName === 'night' ? 0.36 : 0.14;
    if (this.inBoat) {
      this.y = 0.25 + boatBob;
    }

    // 2. CASTING
    if (this.state === FISHING_STATES.CASTING) {
      if (this.castCharging) {
        this.castPower += this.castPowerDir * dt * 1.28;
        if (this.castPower >= 1.0) { this.castPower = 1.0; this.castPowerDir = -1; }
        else if (this.castPower <= 0.08) { this.castPower = 0.08; this.castPowerDir = 1; }
      } else if (this.bobber.active && !this.bobber.inWater) {
        this.castAnimTime += dt;
        this.bobber.flightT += dt * 2.25;
        const t = Math.min(1, this.bobber.flightT);
        this.bobber.x = this.bobber.startX + (this.bobber.targetX - this.bobber.startX) * t;
        this.bobber.z = this.bobber.startZ + (this.bobber.targetZ - this.bobber.startZ) * t;
        this.bobber.y = (1 - t) * (this.y + 1.0) + t * 0.20 + Math.sin(t * Math.PI) * 2.35;

        this.bobberSprite.position.set(this.bobber.x, this.bobber.y, this.bobber.z);
        this.updateFishingLine(this.bobber.x, this.bobber.y + 0.1, this.bobber.z, false);

        if (t >= 1) {
          this.bobber.inWater = true;
          this.bobber.hotspotHit = this.lake.findHotspotAt(this.bobber.x, this.bobber.z);
          this.state = FISHING_STATES.NIBBLING;
          this.nibbleStage = 'WAITING';

          const baitObj = BAIT_TYPES.find((b) => b.id === selectedBaitId) || BAIT_TYPES[0];
          const rainBite = envState?.isRaining ? 0.25 : 0;
          const hsSpeed = this.bobber.hotspotHit ? 2.4 : 1.0;
          const speedBoost = (1 + ((upgrades.baitPotency || 1) - 1) * 0.09 + baitObj.biteBonus + (trophyBuffs.biteSpeed || 0) + rainBite) * hsSpeed;

          this.waitTimer = (1.5 + Math.random() * 1.8) / speedBoost;
          this.nextRippleTimer = 0.65;
          this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, 1.35, 11);
          this.sfx.playSplash(false);

          if (this.bobber.hotspotHit && this.onToast) {
            this.onToast(
              this.bobber.hotspotHit.type === 'treasure'
                ? 'Bullseye! Cast landed inside the Golden Treasure Whirlpool!'
                : 'Cast landed inside a Boiling Feeding Frenzy!'
            );
          }
        }
      }
    }

    // 3. NIBBLING & BITE
    if (this.state === FISHING_STATES.NIBBLING) {
      const bobWave = Math.sin(elapsedTime * 4.5) * 0.04;
      let dip = 0;

      if (this.nibbleStage === 'WAITING') {
        this.waitTimer -= dt;
        this.nextRippleTimer -= dt;
        if (this.nextRippleTimer <= 0 && this.waitTimer > 0.35) {
          this.nextRippleTimer = 0.78 + Math.random() * 0.45;
          this.particles.spawnRipple(this.bobber.x, this.bobber.z, 1.0);
          this.sfx.playNibble();
          dip = -0.09;
        }
        if (this.waitTimer <= 0) {
          const hs = this.lake.findHotspotAt(this.bobber.x, this.bobber.z) || this.bobber.hotspotHit;
          this.pendingCatch = this.lake.rollCatch({
            depthZone: this.bobber.depthZone,
            upgrades,
            selectedBaitId,
            trophyBuffs,
            isAutoFisher: false,
            hotspotType: hs ? hs.type : null,
            isNight: envState?.phaseName === 'night',
            isRaining: Boolean(envState?.isRaining),
          });
          this.nibbleStage = 'BITE_ACTIVE';
          this.biteWindowTimer = 1.95;
          const isHigh = this.pendingCatch && this.pendingCatch.rarityIndex >= 6;
          this.sfx.playBite(isHigh);
          this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, isHigh ? 1.85 : 1.35, 12);
        }
      } else if (this.nibbleStage === 'BITE_ACTIVE') {
        dip = -0.15 + Math.sin(elapsedTime * 22) * 0.06;
        this.biteWindowTimer -= dt;
        if (this.biteWindowTimer <= 0) {
          if (this.onToast) this.onToast('Missed the strike — watch for the HIT! popup');
          this.sfx.playEscape();
          this.lake.scareNear(this.bobber.x, this.bobber.z, 2.8);
          this.cancelFishing();
        }
      }

      if (this.bobber.active) {
        this.bobber.y = 0.20 + bobWave + dip;
        this.bobberSprite.position.set(this.bobber.x, this.bobber.y, this.bobber.z);
        this.updateFishingLine(this.bobber.x, this.bobber.y + 0.08, this.bobber.z, this.nibbleStage === 'BITE_ACTIVE');
      }
    }

    // 4. FIGHTING (Horizontal Tension Bar + Two-Phase Boss Thrash Bursts!)
    if (this.state === FISHING_STATES.FIGHTING && this.pendingCatch) {
      this.fightAnimTime += dt;
      const reelLvl = upgrades.reelStrength || 1;
      const pullBonus = 1 + (reelLvl - 1) * 0.11 + (trophyBuffs.reelPower || 0);

      // Update Two-Phase Boss Thrash State!
      if (this.reel.thrashing) {
        this.reel.thrashTimer -= dt;
        if (this.reel.thrashTimer <= 0) {
          this.reel.thrashing = false;
          this.reel.nextThrashCooldown = 2.8 + Math.random() * 1.5;
        }
      } else {
        this.reel.nextThrashCooldown -= dt;
        if (this.reel.nextThrashCooldown <= 0) {
          this.reel.thrashing = true;
          this.reel.thrashTimer = 1.15;
          this.sfx.playThrashWarn();
        }
      }

      const accel = this.holdingAction ? 2.45 : -2.15;
      this.reel.barVel += accel * dt;
      this.reel.barVel *= Math.pow(0.08, dt);
      this.reel.barPos += this.reel.barVel * dt;

      const maxBarPos = 1 - this.reel.barWidth;
      if (this.reel.barPos < 0) { this.reel.barPos = 0; this.reel.barVel = 0; }
      else if (this.reel.barPos > maxBarPos) { this.reel.barPos = maxBarPos; this.reel.barVel = 0; }

      const diff = this.pendingCatch.difficulty * (this.reel.thrashing ? 1.35 : 1.0);
      this.reel.fishRetargetTimer -= dt;
      if (this.reel.fishRetargetTimer <= 0) {
        this.reel.fishRetargetTimer = Math.max(0.26, 1.02 - diff * 0.50) + Math.random() * 0.40;
        const span = Math.min(0.88, 0.35 + diff * 0.50);
        this.reel.fishTarget = 0.06 + Math.random() * span;
      }

      const fishSpring = (this.reel.fishTarget - this.reel.fishPos) * (2.2 + diff * 3.7);
      this.reel.fishVel += fishSpring * dt;
      this.reel.fishVel *= Math.pow(0.16, dt);
      this.reel.fishPos = Math.max(0.04, Math.min(0.96, this.reel.fishPos + this.reel.fishVel * dt));

      const inZone =
        this.reel.fishPos >= this.reel.barPos - 0.03 &&
        this.reel.fishPos <= this.reel.barPos + this.reel.barWidth + 0.03;

      const fillRate = (0.37 / this.pendingCatch.fightTime) * pullBonus;
      const drainRate = Math.max(0.10, 0.16 - (reelLvl - 1) * 0.01);

      if (this.reel.thrashing) {
        // During Red Boss Thrash: holding the line taut strains it; releasing slack absorbs the thrash!
        if (this.holdingAction) {
          this.reel.progress -= Math.max(0.12, 0.28 - (reelLvl - 1) * 0.018) * dt;
        } else {
          this.reel.progress += 0.07 * dt;
        }
      } else {
        this.reel.progress += (inZone ? fillRate : -drainRate) * dt;
      }

      this.reel.tickSoundTimer -= dt;
      if (this.reel.tickSoundTimer <= 0) {
        this.reel.tickSoundTimer = 0.13;
        this.sfx.playReelTick(inZone && !this.reel.thrashing);
      }

      const jx = Math.sin(elapsedTime * (this.reel.thrashing ? 40 : 26)) * (this.reel.thrashing ? 0.22 : 0.13);
      const jz = Math.cos(elapsedTime * 21) * 0.10;
      this.bobberSprite.position.set(this.bobber.x + jx, 0.18, this.bobber.z + jz);
      this.updateFishingLine(this.bobber.x + jx, 0.22, this.bobber.z + jz, true);

      this.reel.splashTimer -= dt;
      if (this.reel.splashTimer <= 0) {
        this.reel.splashTimer = this.reel.thrashing ? 0.22 : 0.42;
        this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, this.reel.thrashing ? 1.5 : 1.15, 13);
      }

      if (this.reel.progress >= 1.0) {
        this.reel.progress = 1.0;
        this.state = FISHING_STATES.REELING;
        this.reelAnimT = 0;
        this.bobberSprite.visible = false;
        this.fishingLine.visible = false;

        // Consume Treasure Whirlpool once fished!
        if (this.bobber.hotspotHit && this.bobber.hotspotHit.type === 'treasure') {
          this.lake.consumeHotspot(this.bobber.hotspotHit);
        }

        const cSpr = this.pendingCatch.sprite;
        this.caughtSpriteMat.map = cSpr.texture;
        this.caughtSpriteMat.needsUpdate = true;
        const baseH = this.pendingCatch.rarityIndex >= 6 ? 1.25 : 0.92;
        const aspect = cSpr.width / Math.max(1, cSpr.height);
        this.caughtSprite.scale.set(Math.min(2.4, baseH * aspect), baseH, 1);
        this.caughtSprite.visible = true;

        this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, 1.6, 12);
        this.sfx.playSplash(true);
      } else if (this.reel.progress <= 0) {
        if (this.onToast) {
          this.onToast(
            this.reel.thrashing
              ? 'Line snapped during Boss Thrash — release SPACE when red warning flashes!'
              : `${this.pendingCatch.rarityName} catch broke free — upgrade Rod & Reel!`
          );
        }
        this.sfx.playEscape();
        this.lake.scareNear(this.bobber.x, this.bobber.z, 3.4);
        this.cancelFishing();
      }
    }

    // 5. REELING -> TRIUMPH POSE
    if (this.state === FISHING_STATES.REELING && this.pendingCatch) {
      this.reelAnimT += dt * 2.4;
      const t = Math.min(1, this.reelAnimT);
      const endX = this.x;
      const endY = this.y + 2.15;
      const endZ = this.z + 0.04;

      const fx = this.bobber.x + (endX - this.bobber.x) * t;
      const fz = this.bobber.z + (endZ - this.bobber.z) * t;
      const fy = (1 - t) * 0.25 + t * endY + Math.sin(t * Math.PI) * 1.85;
      this.caughtSprite.position.set(fx, fy, fz);

      if (t >= 1) {
        const landed = this.pendingCatch;
        this.pendingCatch = null;
        this.bobber.active = false;
        this.bobber.inWater = false;
        this.state = FISHING_STATES.IDLE;
        this.triumphTimer = 1.55;

        this.starburstSprite.position.set(this.x, this.y + 2.12, this.z + 0.02);
        this.starburstSprite.visible = true;
        this.caughtSprite.position.set(this.x, this.y + 2.15, this.z + 0.05);

        if (landed.rarityIndex >= 3) {
          this.particles.spawnLootSparkles(this.x, this.y + 1.8, this.z, 7, landed.rarityIndex >= 6);
        }
        this.sfx.playCatch(landed.rarityIndex >= 6 ? 5 : 2);
        if (this.onCatchComplete) this.onCatchComplete(landed);
      }
    }

    // 6. PLAYER ANIMATION FRAME & RENDER ORDER
    this.group.position.set(this.x, this.y, this.z);
    this.sprite.renderOrder = 100 + Math.round((this.z + 20) * 10) + 4;

    if (pAnims) {
      let chosenSpr = null;
      if (this.triumphTimer > 0 && this.state === FISHING_STATES.IDLE && pAnims.triumphPoses.length > 0) {
        const idx = Math.floor(elapsedTime * 6) % pAnims.triumphPoses.length;
        chosenSpr = pAnims.triumphPoses[idx];
        this.caughtSprite.position.set(this.x, this.y + 2.15, this.z + 0.05);
        this.starburstSprite.position.set(this.x, this.y + 2.12, this.z + 0.02);
      } else if (this.state === FISHING_STATES.FIGHTING || this.state === FISHING_STATES.REELING) {
        const seq = pAnims.reelingRod;
        if (seq.length > 0) chosenSpr = seq[Math.floor(this.fightAnimTime * 12) % seq.length];
      } else if (this.state === FISHING_STATES.CASTING) {
        const seq = pAnims.castingRod;
        if (seq.length > 0) {
          chosenSpr = this.castCharging
            ? seq[0]
            : seq[Math.min(seq.length - 1, Math.floor(this.castAnimTime * 12))];
        }
      } else if (this.state === FISHING_STATES.NIBBLING) {
        const seq = pAnims.castingRod;
        if (seq.length > 0) chosenSpr = seq[seq.length - 1];
      } else {
        const dirSeq =
          this.facing === 'up' ? pAnims.walkUp :
          this.facing === 'down' ? pAnims.walkDown :
          this.facing === 'left' ? pAnims.walkLeft :
          pAnims.walkRight;
        if (dirSeq && dirSeq.length > 0) {
          const idx = (this.state === FISHING_STATES.WALKING && !this.inBoat)
            ? Math.floor(this.walkAnimTime * 8) % dirSeq.length
            : 0;
          chosenSpr = dirSeq[idx];
        }
      }
      if (chosenSpr) this.applyPlayerFrame(chosenSpr);
    }
  }
}
