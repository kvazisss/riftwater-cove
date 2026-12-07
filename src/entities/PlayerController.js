import * as THREE from 'three';
import { BAIT_TYPES } from '../data/gameData.js';
import { getShoreX, DOCK_BOUNDS, AUTO_ISLAND } from '../world/WorldBuilder.js';
import { SheetAssetCatalog } from '../gfx/SheetAssetCatalog.js';
import { canvasToPixelTexture } from '../gfx/SpriteAtlasSlicer.js';
import { t, tRarity } from '../i18n.js';

export const FISHING_STATES = {
  IDLE: 'IDLE',
  WALKING: 'WALKING',
  CASTING: 'CASTING',
  NIBBLING: 'NIBBLING',
  FIGHTING: 'FIGHTING',
  REELING: 'REELING',
};

// Camera pitch unit vectors (camera at y=24, z=+20 looking at origin)
// Used so Sprite vertical offsets map pixel-for-pixel into 3D world space for the fishing line!
const CAM_DIST = Math.hypot(24.0, 20.0);
const CAM_COS_PITCH = 20.0 / CAM_DIST; // camera.up.y
const CAM_SIN_PITCH = 24.0 / CAM_DIST; // -camera.up.z

// Moored Rowboat in the shallow water directly below the wooden pier (ORANGE zone)!
export const BOAT_DOCK_POS = { x: 4.55, z: 3.15, pierStandX: 4.55, pierStandZ: 1.25 };
export const BOAT_PURCHASE_COST = 5000;

// Distinct 16-bit visual palettes for all 20 collectible rods so equipping any rod visibly changes the rod in hand!
const ROD_VISUAL_STYLES = {
  rod_01_driftwood:  { shaft: '#8b5a34', hi: '#b57e52', outline: '#2b180d', grip: '#634128', reel: '#9c7344', accent: '#c9a679', tipGlow: null, segments: false },
  rod_02_bamboo:     { shaft: '#c4a149', hi: '#ebd078', outline: '#362a10', grip: '#3e6e48', reel: '#b3893b', accent: '#6e521b', tipGlow: null, segments: true },
  rod_03_fiberglass: { shaft: '#339c88', hi: '#6de3c6', outline: '#123836', grip: '#2c3d52', reel: '#c2d4e0', accent: '#e6f5ff', tipGlow: null, segments: false },
  rod_04_brass:      { shaft: '#c79136', hi: '#f7cf72', outline: '#3b240b', grip: '#6e3222', reel: '#e0a943', accent: '#fff0b3', tipGlow: null, segments: false },
  rod_05_steel:      { shaft: '#7892ab', hi: '#c2dbf0', outline: '#1c2a38', grip: '#323c47', reel: '#4bb3fd', accent: '#e3f3ff', tipGlow: null, segments: false },
  rod_06_marsh:      { shaft: '#38854e', hi: '#70e088', outline: '#132e1d', grip: '#4f3a25', reel: '#47b872', accent: '#a8ffba', tipGlow: '#6eff8d', segments: true },
  rod_07_fjord:      { shaft: '#52b0e0', hi: '#baeeff', outline: '#15344f', grip: '#4b6885', reel: '#c9f0ff', accent: '#ffffff', tipGlow: '#8ce6ff', segments: false },
  rod_08_atoll:      { shaft: '#24bfb3', hi: '#82fff5', outline: '#0f3d42', grip: '#d96b6b', reel: '#ffe5a3', accent: '#ffb3b3', tipGlow: '#52fff0', segments: false },
  rod_09_chasm:      { shaft: '#4a2b29', hi: '#ff6e2b', outline: '#1c0c0b', grip: '#2b1c1c', reel: '#e05a26', accent: '#ffd166', tipGlow: '#ff7b29', segments: false },
  rod_10_void:       { shaft: '#5c34a6', hi: '#b87dff', outline: '#1a0c36', grip: '#241b40', reel: '#c76dff', accent: '#e6c2ff', tipGlow: '#b86bff', segments: false },
  rod_11_shipwreck:  { shaft: '#7a5436', hi: '#b8895e', outline: '#26170c', grip: '#9e8458', reel: '#4f8c7a', accent: '#d9c498', tipGlow: null, segments: true },
  rod_12_captain:    { shaft: '#d49a2a', hi: '#ffe37a', outline: '#3d2508', grip: '#8c232f', reel: '#ffd166', accent: '#fff6c2', tipGlow: '#ffe066', segments: false },
  rod_13_angler:     { shaft: '#1c6d8c', hi: '#54e3ff', outline: '#0a2536', grip: '#1b3545', reel: '#52e3ff', accent: '#c4f8ff', tipGlow: '#52e3ff', segments: false },
  rod_14_bone:       { shaft: '#cfc6b2', hi: '#fff9eb', outline: '#363026', grip: '#6e4f3a', reel: '#8aa8a6', accent: '#ffffff', tipGlow: '#b8f5ee', segments: true },
  rod_15_clockwork:  { shaft: '#b88228', hi: '#ffd45c', outline: '#332009', grip: '#4a2c1d', reel: '#ffb627', accent: '#fff0a6', tipGlow: '#ffc947', segments: false },
  rod_16_royal:      { shaft: '#a82a3b', hi: '#ff6b7d', outline: '#360a12', grip: '#d49a2a', reel: '#ffd166', accent: '#fff2b2', tipGlow: '#ffd166', segments: false },
  rod_17_celestial:  { shaft: '#e0bc4c', hi: '#fff8c2', outline: '#42300b', grip: '#394c7a', reel: '#ffe57f', accent: '#ffffff', tipGlow: '#fff099', segments: false },
  rod_18_chrono:     { shaft: '#32b0ab', hi: '#9efffb', outline: '#0e3638', grip: '#b88228', reel: '#6ef0e8', accent: '#ffffff', tipGlow: '#6ef0e8', segments: false },
  rod_19_eldritch:            { shaft: '#6e28bd', hi: '#d89eff', outline: '#1e083b', grip: '#2a163d', reel: '#ff52b8', accent: '#f5d6ff', tipGlow: '#d175ff', segments: false },
  rod_20_singularity:         { shaft: '#d8ecff', hi: '#ffffff', outline: '#1b1d36', grip: '#1c1830', reel: '#ff6ec7', accent: '#75f5ff', tipGlow: '#ffffff', segments: false },
  rod_21_imperial_leviathan:  { shaft: '#7e22ce', hi: '#e9d5ff', outline: '#240a42', grip: '#d97706', reel: '#f43f5e', accent: '#fde047', tipGlow: '#fef08a', segments: false },
};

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
    this.prevFacing = 'right';
    this.moveSpeed = 5.2;
    this.sprintSpeed = 7.2;
    this.velX = 0;
    this.velZ = 0;
    this.walkPhase = 0;       // Distance-driven seamless 8-frame walk/run phase (zero foot sliding!)
    this.stepStrikeIndex = 0; // Tracks foot strikes for synced Stardew footsteps & dust puffs
    this.isSprinting = false;
    this.squashPop = 0;       // Subtle squash/stretch micro-pop on direction change & cast release
    this.baseSpriteW = 1.5;
    this.baseSpriteH = 2.02;

    this.inBoat = false;
    this.boatX = BOAT_DOCK_POS.x;
    this.boatZ = BOAT_DOCK_POS.z;
    this.boatVelX = 0;
    this.boatVelZ = 0;
    this.boatFacingLeft = false;
    this.boatAngle = 0;          // Smooth 360° / 8-directional heading (radians, 0 = right, PI = left)
    this.oarTimer = 0;
    this.oarPhase = 0;
    this.boatTransition = null;  // Smooth parabolic jump when boarding or disembarking!
    this.boatSplashDip = 0;      // Hull weight dip + ripple when landing in the boat!
    this.boatStandLerp = 0;      // 0 = seated inside boat, 1 = standing up to cast/fish!

    this.state = FISHING_STATES.IDLE;
    this.walkAnimTime = 0;
    this.castAnimTime = 0;
    this.fightAnimTime = 0;
    this.stepSoundTimer = 0;
    this.currentEquippedRodId = 'rod_01_driftwood';
    this._rodTipWorld = { x: this.x + 1.2, y: this.y + 1.4, z: this.z };
    this._lastRodDrawKey = '';

    // Clean Symmetrical Top-Down Wooden Rowboat + Unified Seated Two-Oar Rowing Animation (all 360° / 8 directions!)
    this.boatGroup = new THREE.Group();
    this.boatGroup.position.set(this.boatX, 0.21, this.boatZ);
    this._boatTexCache = {};
    const initSet = this.getBoatSpriteSet('peninsula');
    this.boatMat = new THREE.MeshBasicMaterial({
      map: initSet.empty,
      transparent: true,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    // 96x88 canvas covers full boat hull + full sweep of both wooden oars on left & right sides!
    const boatGeo = new THREE.PlaneGeometry(3.45, 3.16);
    boatGeo.rotateX(-Math.PI / 2);
    this.boatMesh = new THREE.Mesh(boatGeo, this.boatMat);
    this.boatMesh.renderOrder = 35;
    this.boatMesh.frustumCulled = false;
    this.boatGroup.add(this.boatMesh);

    // Animated Pixel-Art Stern Water Wake V-Foam (always trails directly behind the stern!)
    this.boatWakeMesh = this.createBoatWakeMesh();
    this.boatWakeMesh.position.set(-1.55, -0.02, 0.0);
    this.boatWakeMesh.visible = false;
    this.boatGroup.add(this.boatWakeMesh);

    // Soft Colored Multiply Water Contact Shadow beneath the wooden rowboat (#162630)
    const boatShGeo = new THREE.PlaneGeometry(2.45, 1.38);
    boatShGeo.rotateX(-Math.PI / 2);
    this.boatShadowMesh = new THREE.Mesh(
      boatShGeo,
      new THREE.MeshBasicMaterial({
        map: SheetAssetCatalog.createSoftMultiplyShadowTexture(0.40),
        transparent: true,
        blending: THREE.MultiplyBlending,
        premultipliedAlpha: false,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.boatShadowMesh.position.set(0.08, -0.015, 0.18);
    this.boatShadowMesh.renderOrder = 33;
    this.boatShadowMesh.frustumCulled = false;
    this.boatGroup.add(this.boatShadowMesh);

    const boatGlowGeo = new THREE.CircleGeometry(1.15, 16);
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
    this.boatLanternGlow.renderOrder = 422;
    this.boatLanternGlow.visible = false; // No flat cyan glow disc beneath the rowboat!
    this.boatGroup.add(this.boatLanternGlow);
    this.scene.add(this.boatGroup);

    // Layer 4/5 Player Billboard + Colored Cool Contact Shadow (#162630 Multiply)
    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);

    const shGeo = new THREE.PlaneGeometry(1, 1);
    shGeo.rotateX(-Math.PI / 2);
    this.shadowMat = new THREE.MeshBasicMaterial({
      transparent: true,
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: false,
      depthTest: false,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.Mesh(shGeo, this.shadowMat);
    this.shadowMesh.position.y = 0.01;
    this.shadowMesh.renderOrder = 39;
    this.shadowMesh.frustumCulled = false;
    this.group.add(this.shadowMesh);

    this.spriteMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false });
    this.sprite = new THREE.Sprite(this.spriteMat);
    this.sprite.center.set(0.5, 0.03);
    this.sprite.scale.set(1.5, 1.9, 1);
    this.sprite.frustumCulled = false;
    this.group.add(this.sprite);

    // Dynamic 96x96 Pixel-Art Equipped Fishing Rod + Aligned Gripping Hands Overlay!
    this.heldRodCanvas = document.createElement('canvas');
    this.heldRodCanvas.width = 96;
    this.heldRodCanvas.height = 96;
    this.heldRodCtx = this.heldRodCanvas.getContext('2d');
    this.heldRodCtx.imageSmoothingEnabled = false;
    this.heldRodTex = new THREE.CanvasTexture(this.heldRodCanvas);
    this.heldRodTex.minFilter = THREE.NearestFilter;
    this.heldRodTex.magFilter = THREE.NearestFilter;
    this.heldRodTex.generateMipmaps = false;
    this.heldRodTex.colorSpace = THREE.SRGBColorSpace;
    this.heldRodMat = new THREE.SpriteMaterial({
      map: this.heldRodTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.heldRodSprite = new THREE.Sprite(this.heldRodMat);
    this.heldRodSprite.center.set(0.5, 0.14);
    this.heldRodSprite.scale.set(3.55, 3.55, 1);
    this.heldRodSprite.visible = false;
    this.heldRodSprite.frustumCulled = false;
    this.group.add(this.heldRodSprite);

    this.scene.add(this.group);

    // Layer 5 Triumph Starburst + Hoisted Caught Item Sprite
    this.starburstMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false });
    this.starburstSprite = new THREE.Sprite(this.starburstMat);
    this.starburstSprite.scale.set(1.55, 1.55, 1);
    this.starburstSprite.visible = false;
    this.starburstSprite.renderOrder = 425;
    this.starburstSprite.frustumCulled = false;
    this.scene.add(this.starburstSprite);

    this.caughtAuraMat = new THREE.SpriteMaterial({
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.caughtAuraSprite = new THREE.Sprite(this.caughtAuraMat);
    this.caughtAuraSprite.visible = false;
    this.caughtAuraSprite.renderOrder = 427;
    this.caughtAuraSprite.frustumCulled = false;
    this.scene.add(this.caughtAuraSprite);
    this.triumphRarityIdx = 0;
    this.triumphColor = '#ffffff';
    this.triumphSparkleAcc = 0;

    this.caughtSpriteMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false });
    this.caughtSprite = new THREE.Sprite(this.caughtSpriteMat);
    this.caughtSprite.visible = false;
    this.caughtSprite.renderOrder = 430;
    this.caughtSprite.frustumCulled = false;
    this.scene.add(this.caughtSprite);

    // Bobber Sprite + Evening/Night Soft Red-Orange Pixel Glow
    this.bobberMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false });
    this.bobberSprite = new THREE.Sprite(this.bobberMat);
    this.bobberSprite.scale.set(0.68, 0.68, 1);
    this.bobberSprite.visible = false;
    this.bobberSprite.renderOrder = 345;
    this.bobberSprite.frustumCulled = false;
    this.scene.add(this.bobberSprite);

    // Smooth additive radial glow halo for fishing bobber at dusk/night
    const bGlowCanvas = document.createElement('canvas');
    bGlowCanvas.width = 64;
    bGlowCanvas.height = 64;
    const bgCtx = bGlowCanvas.getContext('2d');
    bgCtx.imageSmoothingEnabled = true;
    const bgGrad = bgCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    bgGrad.addColorStop(0.0, 'rgba(255, 198, 120, 0.78)');
    bgGrad.addColorStop(0.4, 'rgba(255, 128, 56, 0.42)');
    bgGrad.addColorStop(1.0, 'rgba(255, 96, 32, 0.0)');
    bgCtx.fillStyle = bgGrad;
    bgCtx.fillRect(0, 0, 64, 64);
    const bGlowTex = new THREE.CanvasTexture(bGlowCanvas);
    bGlowTex.minFilter = THREE.LinearFilter;
    bGlowTex.magFilter = THREE.LinearFilter;
    bGlowTex.generateMipmaps = false;
    bGlowTex.colorSpace = THREE.SRGBColorSpace;
    this.bobberGlowMat = new THREE.SpriteMaterial({
      map: bGlowTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.bobberGlowSprite = new THREE.Sprite(this.bobberGlowMat);
    this.bobberGlowSprite.scale.set(1.55, 1.55, 1);
    this.bobberGlowSprite.visible = false;
    this.bobberGlowSprite.renderOrder = 423;
    this.bobberGlowSprite.frustumCulled = false;
    this.scene.add(this.bobberGlowSprite);

    // 360° / 9-Zone Pixel-Art Water Aim Reticle (visible while charging cast)
    this.aimReticleMesh = this.createAimReticleMesh();
    this.aimReticleMesh.visible = false;
    this.scene.add(this.aimReticleMesh);
    this.castNearZone = false;

    // 3D Curved Fishing Line
    this.linePointsCount = 20;
    const linePositions = new Float32Array(this.linePointsCount * 3);
    this.lineGeo = new THREE.BufferGeometry();
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
    this.lineMat = new THREE.LineBasicMaterial({
      color: 0xf4f8fc,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
    });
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
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.holdingAction = false;
    this.autoWalkTarget = null;
    this.onCatchComplete = null;
    this.onCatchFailed = null;
    this.onArriveLandmark = null;
    this.onToast = null;

    this.syncCatalogTextures();
  }

  setCatalog(catalog) {
    this.catalog = catalog;
    this.syncCatalogTextures();
  }

  syncCatalogTextures() {
    const smooth = this.catalog?.smoothPlayer;
    const p = this.catalog?.sheet3?.player;
    const s2Bob = this.catalog?.sheet2?.autoFisher?.smallBobbers;
    const s3Bob = this.catalog?.sheet3?.vfx?.bobberIndicators;
    const boatSpr = this.catalog?.custom?.rowboat;

    if (smooth?.idle?.right?.[0]) this.applyPlayerFrame(smooth.idle.right[0]);
    else if (p?.walkRight?.[0]) this.applyPlayerFrame(p.walkRight[0]);
    const ex = this.catalog?.extra || {};
    if (ex.bite_star) {
      this.starburstMat.map = ex.bite_star.texture;
      this.starburstMat.needsUpdate = true;
    } else if (p?.triumphStarburst) {
      this.starburstMat.map = p.triumphStarburst.texture;
      this.starburstMat.needsUpdate = true;
    }
    const bobSpr = ex.bobber_classic || s2Bob?.[1] || s2Bob?.[0] || s3Bob?.[0];
    if (bobSpr) {
      this.classicBobberDryTex = bobSpr.texture;
      this.classicBobberSubmergedTex = this.createSubmergedBobberTexture(bobSpr);
      this.bobberDryTex = this.classicBobberDryTex;
      this.bobberSubmergedTex = this.classicBobberSubmergedTex;
      this.bobberMat.map = this.bobberDryTex;
      this.bobberMat.needsUpdate = true;
    }
    const donatBobSpr = this.catalog?.donat?.donat_bobber;
    if (donatBobSpr) {
      this.donatBobberDryTex = donatBobSpr.texture;
      this.donatBobberSubmergedTex = this.createSubmergedBobberTexture(donatBobSpr);
    }
    this.setDonatBobberEnabled(Boolean(this._useDonatBobber));
  }

  setDonatBobberEnabled(enabled) {
    const want = Boolean(enabled) && Boolean(this.donatBobberDryTex);
    this._useDonatBobber = Boolean(enabled);
    const nextDry = want ? this.donatBobberDryTex : this.classicBobberDryTex;
    const nextSub = want ? this.donatBobberSubmergedTex : this.classicBobberSubmergedTex;
    if (!nextDry) return;
    if (this.bobberDryTex === nextDry && this.bobberSubmergedTex === nextSub) return;
    this.bobberDryTex = nextDry;
    this.bobberSubmergedTex = nextSub;
    if (this.bobberMat) {
      this.bobberMat.map = this.bobber?.inWater ? (nextSub || nextDry) : nextDry;
      this.bobberMat.needsUpdate = true;
    }
  }

  /**
   * Builds a half-submerged bobber texture with a pale-aqua meniscus waterline
   * and an underwater-darkened/teal-tinted lower half so it looks truly dipped in water.
   */
  createSubmergedBobberTexture(bobSpr) {
    if (!bobSpr?.canvas) return bobSpr?.texture || null;
    const src = bobSpr.canvas;
    const w = src.width;
    const h = src.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0);

    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    let yMin = h, yMax = -1, xMin = w, xMax = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 24) {
          if (y < yMin) yMin = y;
          if (y > yMax) yMax = y;
          if (x < xMin) xMin = x;
          if (x > xMax) xMax = x;
        }
      }
    }
    if (yMax <= yMin) return bobSpr.texture;

    const cx = (xMin + xMax) * 0.5;
    const halfW = Math.max(1, (xMax - xMin) * 0.5);
    const baseWaterY = yMin + (yMax - yMin) * 0.56;
    const meniscus = Math.max(1.0, (yMax - yMin) * 0.014);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] === 0) continue;
        const nx = (x - cx) / halfW;
        const waterY = baseWaterY + (1.0 - Math.min(1.0, nx * nx)) * (h * 0.022);
        const dy = y - waterY;
        const r = d[i], g = d[i + 1], b = d[i + 2];

        if (dy >= -meniscus && dy <= meniscus) {
          if (r + g + b > 70) {
            d[i] = Math.min(255, Math.round(r * 0.35 + 115));
            d[i + 1] = Math.min(255, Math.round(g * 0.55 + 170));
            d[i + 2] = Math.min(255, Math.round(b * 0.65 + 185));
          }
        } else if (dy > meniscus) {
          const depth = Math.min(1.0, dy / Math.max(1, yMax - baseWaterY));
          const dim = 0.52 - depth * 0.18;
          const mixT = 0.34 + depth * 0.28;
          d[i] = Math.max(0, Math.min(255, Math.round((r * dim) * (1 - mixT) + 12 * mixT)));
          d[i + 1] = Math.max(0, Math.min(255, Math.round((g * dim) * (1 - mixT) + 58 * mixT)));
          d[i + 2] = Math.max(0, Math.min(255, Math.round((b * dim) * (1 - mixT) + 84 * mixT)));
          d[i + 3] = Math.max(165, Math.round(242 - depth * 52));
        }
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvasToPixelTexture(c, 1, 1, false);
  }

  applyPlayerFrame(spr, { scaleXMult = 1.0, scaleYMult = 1.0, yOffset = 0.0 } = {}) {
    if (!spr) return;
    const isSmooth = Boolean(this.catalog?.smoothPlayer?.isSmoothLPC);

    if (this.spriteMat.map !== spr.texture) {
      this.spriteMat.map = spr.texture;
      this.spriteMat.needsUpdate = true;

      // Pixel-locked consistent world scale between 54px walk & 58px two-handed fishing frames!
      let h = 1.92;
      let centerY = 0.03;
      if (isSmooth) {
        if (spr.isWideFishing) {
          h = 2.86;
          centerY = 0.068;
        } else {
          h = 2.08 * (spr.height / 54);
          centerY = 0.045 * (54 / Math.max(1, spr.height));
        }
      }
      const w = h * (spr.width / Math.max(1, spr.height));
      const clampedW = isSmooth ? w : Math.min(2.6, w);
      this.baseSpriteW = clampedW;
      this.baseSpriteH = h;
      this.sprite.center.set(0.5, centerY);

      // Crisp pixel-oval contact shadow anchored cleanly right under the fisherman's boots!
      const proj = SheetAssetCatalog.getProjectedShadow(spr, { contactScale: 0.9 });
      if (proj && this.shadowMat) {
        this.shadowMat.map = proj.texture;
        this.shadowMat.needsUpdate = true;
        this.shadowMesh.scale.set(1.05, 1, 0.48);
        this.shadowMesh.position.set(0, 0.012, 0.05);
      }
    }

    // Apply 60fps Stardew micro-motion (subtle breathing, step bounce, and cast/turn squash-pop!)
    this.sprite.scale.set(this.baseSpriteW * scaleXMult, this.baseSpriteH * scaleYMult, 1);
    this.sprite.position.y = yOffset;
  }

  isNearRowboatPrompt(biomeId = 'peninsula', boatUnlocked = false) {
    if (this.world?.isInterior) return null;
    if (this.inBoat) {
      const distPier = Math.hypot(this.boatX - BOAT_DOCK_POS.x, this.boatZ - BOAT_DOCK_POS.z);
      if (distPier <= 3.1) {
        return { key: 'boat', label: t('lm_boat_moor') };
      }
      return null;
    }
    const targetX = boatUnlocked ? BOAT_DOCK_POS.pierStandX : 2.25;
    const targetZ = boatUnlocked ? BOAT_DOCK_POS.pierStandZ : 1.40;
    const maxRadius = boatUnlocked ? 1.45 : 1.15;
    const d = Math.hypot(this.x - targetX, this.z - targetZ);
    if (d <= maxRadius) {
      return {
        key: 'boat',
        label: boatUnlocked
          ? t('lm_boat_board')
          : t('lm_boat_buy', { c: BOAT_PURCHASE_COST.toLocaleString() }),
      };
    }
    return null;
  }

  /**
   * Builds and caches a complete, unified 96x88 pixel-art top-down boat sprite set for a biome:
   * - empty: unoccupied boat with oars neatly tucked along gunwales (also used when standing to cast!)
   * - seatedIdle: our green-coat fisherman seated on the bench holding BOTH oars poised in water
   * - rowFrames[0..3]: unified 4-frame full-body rowing animation where left hand grips left oar,
   *   right hand grips right oar, shoulders/torso/head lean together, legs brace cleanly inside the
   *   hull, and paddles splash water symmetrically on both sides!
   */
  getBoatSpriteSet(biomeId = 'peninsula') {
    const key = biomeId || 'peninsula';
    if (this._boatTexCache[key]) return this._boatTexCache[key];

    const PALS = {
      peninsula: { rim: '#b87c44', rimHi: '#dba065', rimDk: '#693c1c', deck: '#8a552c', deckDk: '#6e4120', bench: '#a86f3c', outline: '#241209' },
      marsh:     { rim: '#6b7a4a', rimHi: '#8fa165', rimDk: '#3d4729', deck: '#544a34', deckDk: '#3d3626', bench: '#786646', outline: '#1a1f12' },
      fjord:     { rim: '#96a8b8', rimHi: '#c4d6e6', rimDk: '#526475', deck: '#736558', deckDk: '#574b41', bench: '#9e8b76', outline: '#1c2630' },
      atoll:     { rim: '#c98a4b', rimHi: '#ebc07c', rimDk: '#7d4c22', deck: '#a36b38', deckDk: '#825228', bench: '#d1985a', outline: '#2e190b' },
      chasm:     { rim: '#5e433c', rimHi: '#8a5948', rimDk: '#33201c', deck: '#422d2a', deckDk: '#2e1d1b', bench: '#6e4538', outline: '#170c0a' },
      void:      { rim: '#6a569e', rimHi: '#9b82d9', rimDk: '#3b2d63', deck: '#483b70', deckDk: '#322852', bench: '#7b66b5', outline: '#150f29' },
    };
    const p = PALS[key] || PALS.peninsula;
    const W = 96;
    const H = 88;
    const cy = H * 0.5; // 44
    const bx0 = 14;     // boat stern X inside 96x88 canvas (boat spans x=14..80, centered at 47)

    const halfWidthAt = (x) => {
      const lx = x - bx0;
      if (lx < 0 || lx > 66) return 0;
      const u = lx / 66;
      if (u < 0.16) return 10 + (u / 0.16) * 5;
      if (u < 0.62) return 15;
      const t = (u - 0.62) / 0.38;
      return Math.max(0, 15 * Math.pow(1 - t, 0.78));
    };

    // Helper: draw crisp pixel-art line segment with 1px dark outline
    const drawPixelSeg = (px, x0, y0, x1, y1, thick, col, hiCol = null, outlineCol = '#241209') => {
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = Math.round(x0 + (x1 - x0) * t);
        const y = Math.round(y0 + (y1 - y0) * t);
        px(x - Math.floor(thick / 2) - 1, y - Math.floor(thick / 2) - 1, thick + 2, thick + 2, outlineCol);
      }
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = Math.round(x0 + (x1 - x0) * t);
        const y = Math.round(y0 + (y1 - y0) * t);
        px(x - Math.floor(thick / 2), y - Math.floor(thick / 2), thick, thick, col);
        if (hiCol && i % 2 === 0) px(x, y - Math.floor(thick / 2), 1, 1, hiCol);
      }
    };

    const renderBoatFrame = ({ seated = false, stroke = 0, splash = false } = {}) => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const px = (x, y, rw, rh, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
      };

      // 1. BOAT HULL (Symmetrical Top-Down, bow pointing +X right)
      for (let x = bx0 - 2; x <= bx0 + 68; x++) {
        const hw = halfWidthAt(x);
        if (hw <= 0) continue;
        px(x, Math.round(cy - hw) - 2, 1, Math.round(hw * 2) + 4, p.outline);
      }
      for (let x = bx0; x <= bx0 + 66; x++) {
        const hw = halfWidthAt(x);
        if (hw < 1) continue;
        const y0 = Math.round(cy - hw);
        const y1 = Math.round(cy + hw);
        px(x, y0, 1, y1 - y0, p.rim);
        px(x, y0, 1, 2, p.rimHi);
        px(x, y1 - 2, 1, 2, p.rimDk);
        if (x >= bx0 + 3 && x <= bx0 + 60 && hw > 4) {
          const iy0 = y0 + 3;
          const iy1 = y1 - 3;
          px(x, iy0, 1, iy1 - iy0, p.deck);
          for (let py = iy0 + 3; py < iy1 - 1; py += 4) px(x, py, 1, 1, p.deckDk);
          if ((x - bx0) % 9 === 0) px(x, iy0, 1, iy1 - iy0, p.deckDk);
        }
      }
      // Stern seat, center bench, bow seat
      px(bx0 + 4, cy - 11, 6, 22, p.outline);
      px(bx0 + 5, cy - 10, 4, 20, p.bench);
      px(bx0 + 27, cy - 13, 8, 26, p.outline);
      px(bx0 + 28, cy - 12, 6, 24, p.bench);
      px(bx0 + 28, cy - 12, 6, 2, p.rimHi);
      for (let x = bx0 + 52; x <= bx0 + 62; x++) {
        const hw = Math.max(0, halfWidthAt(x) - 3);
        if (hw > 1) px(x, Math.round(cy - hw), 1, Math.round(hw * 2), p.bench);
      }
      // Oarlock pins at top (left oar) & bottom (right oar) gunwales
      const lockX = bx0 + 32; // x = 46
      const lockTopY = cy - 14; // y = 30
      const lockBotY = cy + 14; // y = 58
      px(lockX - 1, lockTopY - 1, 3, 2, '#f2c138');
      px(lockX - 1, lockBotY, 3, 2, '#f2c138');

      if (!seated) {
        // Unoccupied / standing-to-cast: both wooden oars tucked cleanly along top & bottom gunwales!
        drawPixelSeg(px, bx0 + 16, cy - 15, bx0 + 48, cy - 16, 2, '#8f5b32', '#c99359');
        drawPixelSeg(px, bx0 + 16, cy + 15, bx0 + 48, cy + 16, 2, '#8f5b32', '#c99359');
        // Paddle blades resting near stern
        px(bx0 + 10, cy - 18, 9, 5, '#241209');
        px(bx0 + 11, cy - 17, 7, 3, '#d6a063');
        px(bx0 + 10, cy + 13, 9, 5, '#241209');
        px(bx0 + 11, cy + 14, 7, 3, '#d6a063');
      } else {
        // =========================================================================
        // UNIFIED SEATED TWO-OAR ROWING FISHERMAN (Left hand -> Left oar, Right hand -> Right oar!)
        // stroke: -1 (reach forward), 0 (mid), +1 (pull hard back)
        // =========================================================================
        const leanX = Math.round(stroke * -3.5); // pulls torso backward (-X) on power stroke, leans forward (+X) on reach!
        const seatX = bx0 + 31;                  // bench center x = 45
        const torsoX = seatX + leanX;

        // 2. SEATED LEGS & BOOTS braced naturally forward toward the bow inside the boat!
        // Left leg (top) & Right leg (bottom) in denim jeans + chestnut boots
        px(seatX + 1, cy - 7, 13, 5, '#1a2330');
        px(seatX + 2, cy - 6, 11, 3, '#587aa2');
        px(seatX + 3, cy - 6, 8, 1, '#7ca0c9');
        px(seatX + 12, cy - 7, 6, 5, '#2b160b');
        px(seatX + 13, cy - 6, 4, 3, '#74482c');
        px(seatX + 14, cy - 6, 2, 1, '#9c6642');

        px(seatX + 1, cy + 2, 13, 5, '#1a2330');
        px(seatX + 2, cy + 3, 11, 3, '#587aa2');
        px(seatX + 3, cy + 3, 8, 1, '#7ca0c9');
        px(seatX + 12, cy + 2, 6, 5, '#2b160b');
        px(seatX + 13, cy + 3, 4, 3, '#74482c');
        px(seatX + 14, cy + 3, 2, 1, '#9c6642');

        // 3. BOTH WOODEN OARS pivoting cleanly through left & right oarlocks!
        // Hand positions move forward (+X) on reach and pull back (-X) on power stroke
        const handX = torsoX + 6;
        const handTopY = cy - 6; // Left hand gripping Left oar handle
        const handBotY = cy + 6; // Right hand gripping Right oar handle

        // Blade outer tips sweep in the opposite X direction across the oarlock fulcrum!
        const bladeX = lockX + (lockX - handX) * 2.15;
        const bladeTopY = lockTopY - 22;
        const bladeBotY = lockBotY + 22;

        // Water foam splashes around both paddle blades during the power stroke!
        if (splash) {
          px(bladeX - 5, bladeTopY - 4, 11, 7, 'rgba(232, 253, 255, 0.85)');
          px(bladeX - 3, bladeTopY - 6, 6, 2, 'rgba(180, 245, 255, 0.75)');
          px(bladeX - 5, bladeBotY - 3, 11, 7, 'rgba(232, 253, 255, 0.85)');
          px(bladeX - 3, bladeBotY + 4, 6, 2, 'rgba(180, 245, 255, 0.75)');
        }

        // Left Oar (top) & Right Oar (bottom) from gripping hands through oarlocks to water blades
        drawPixelSeg(px, handX, handTopY, bladeX, bladeTopY, 2, '#8f5b32', '#c99359');
        drawPixelSeg(px, handX, handBotY, bladeX, bladeBotY, 2, '#8f5b32', '#c99359');
        // Broad paddle blades at the outer tips
        drawPixelSeg(px, bladeX + (lockX - bladeX) * 0.25, bladeTopY + (lockTopY - bladeTopY) * 0.25, bladeX, bladeTopY, 5, '#c99359', '#ebd098');
        drawPixelSeg(px, bladeX + (lockX - bladeX) * 0.25, bladeBotY + (lockBotY - bladeBotY) * 0.25, bladeX, bladeBotY, 5, '#c99359', '#ebd098');

        // 4. FISHERMAN'S FULL TORSO + SHOULDERS (Olive-Green Field Jacket)
        px(torsoX - 6, cy - 10, 12, 20, '#182412');
        px(torsoX - 5, cy - 9, 10, 18, '#3f5c2d');
        px(torsoX - 4, cy - 8, 8, 16, '#52753b');
        px(torsoX - 2, cy - 7, 4, 14, '#6d9450'); // sunlit jacket back/shoulders
        // Coat collar
        px(torsoX - 1, cy - 5, 4, 10, '#2c4220');

        // 5. BOTH ANIMATED ARMS (Olive-Green Coat Sleeves + Skin Hands GRIPPING Left & Right Oars!)
        // Left arm (top shoulder -> left hand on left oar)
        drawPixelSeg(px, torsoX, cy - 8, handX, handTopY, 4, '#4e6e37', '#739954', '#182412');
        // Right arm (bottom shoulder -> right hand on right oar)
        drawPixelSeg(px, torsoX, cy + 8, handX, handBotY, 4, '#4e6e37', '#739954', '#182412');
        // Left hand fingers wrapped around Left Oar handle
        px(handX - 2, handTopY - 2, 5, 5, '#3b2216');
        px(handX - 1, handTopY - 1, 3, 3, '#f2c29b');
        px(handX, handTopY - 1, 2, 1, '#ffe0c4');
        // Right hand fingers wrapped around Right Oar handle
        px(handX - 2, handBotY - 2, 5, 5, '#3b2216');
        px(handX - 1, handBotY - 1, 3, 3, '#f2c29b');
        px(handX, handBotY - 1, 2, 1, '#ffe0c4');

        // 6. FISHERMAN'S HEAD & KHAKI-BROWN HAT WITH RED FEATHER (top-down view facing +X!)
        const headX = torsoX + 1;
        // Hat brim
        px(headX - 6, cy - 7, 13, 14, '#24130b');
        px(headX - 5, cy - 6, 11, 12, '#7d4c2a');
        px(headX - 4, cy - 5, 9, 10, '#9c643b');
        // Hat crown highlight
        px(headX - 3, cy - 4, 7, 8, '#b87c4f');
        px(headX - 2, cy - 3, 4, 5, '#d4996a');
        // Iconic red feather tucked into hatband
        px(headX - 6, cy - 5, 5, 2, '#b82828');
        px(headX - 7, cy - 6, 3, 2, '#e64545');
        // Nose/face peek under front brim (+X)
        px(headX + 5, cy - 2, 2, 4, '#f2c29b');
      }

      const tex = new THREE.CanvasTexture(c);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };

    const set = {
      empty: renderBoatFrame({ seated: false }),
      seatedIdle: renderBoatFrame({ seated: true, stroke: 0, splash: false }),
      rowFrames: [
        renderBoatFrame({ seated: true, stroke: -1.0, splash: false }), // 0: Reach forward
        renderBoatFrame({ seated: true, stroke: -0.2, splash: true }),  // 1: Dip & catch water
        renderBoatFrame({ seated: true, stroke: 1.0,  splash: true }),  // 2: Full two-handed pull back!
        renderBoatFrame({ seated: true, stroke: 0.2,  splash: false }), // 3: Smooth recovery
      ],
    };
    this._boatTexCache[key] = set;
    return set;
  }

  /**
   * Animated 16-bit pixel-art V-shaped white foam wake streaming behind the rowboat stern!
   */
  createBoatWakeMesh() {
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 28;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    for (let i = 0; i < 18; i++) {
      const x = 36 - i * 2;
      const spread = 2 + Math.floor(i * 0.62);
      const alpha = Math.max(0.18, 0.85 - i * 0.038);
      px(x, 13 - spread, 3, 2, `rgba(235, 253, 255, ${alpha.toFixed(2)})`);
      px(x, 14 + spread, 3, 2, `rgba(235, 253, 255, ${alpha.toFixed(2)})`);
      if (i % 2 === 0 && i < 12) {
        px(x, 13, 2, 2, `rgba(182, 244, 250, ${(alpha * 0.65).toFixed(2)})`);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    const geo = new THREE.PlaneGeometry(1.75, 1.25);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.82,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 32;
    mesh.frustumCulled = false;
    return mesh;
  }

  /**
   * Renders the currently equipped fishing rod (20 unique styles!) locked pixel-for-pixel
   * onto the active LPC slash/thrust animation frame's real hand grip position, and updates
   * this._rodTipWorld so the fishing line always originates from the exact rod tip!
   */
  drawDynamicHeldRod(rodId, dir, mode, phase, bend, thrashing, yOffset = 0, animFrameIdx = 0) {
    const style = ROD_VISUAL_STYLES[rodId] || ROD_VISUAL_STYLES.rod_01_driftwood;
    const quantPhase = Math.round(phase * 24);
    const quantBend = Math.round(bend * 20);
    const key = `${rodId}|${dir}|${mode}|${quantPhase}|${quantBend}|${thrashing ? 1 : 0}|${animFrameIdx}`;

    // Calibrated exact hand pixels on the 96x96 rod canvas (character feet at x=48, y=82;
    // head is y=38..52; real LPC thrust hands sit at y=63..66 — NEVER near the face!)
    const isLeft = dir === 'left';
    const isUp = dir === 'up';
    const isDown = dir === 'down';
    const signX = isLeft ? -1 : 1;

    const THRUST_HAND_R = [
      [53, 66], [55, 65], [56, 65], [57, 64], [59, 63], [60, 63], [58, 64], [56, 65],
    ];

    let gripX = 57;
    let gripY = 64;
    const fIdx = Math.max(0, animFrameIdx | 0);
    const [rxBase, ryBase] = THRUST_HAND_R[Math.min(THRUST_HAND_R.length - 1, fIdx)];

    if (isLeft) { gripX = 96 - rxBase; gripY = ryBase; }
    else if (isUp) { gripX = 52; gripY = 58; }
    else if (isDown) { gripX = 48; gripY = 66; }
    else { gripX = rxBase; gripY = ryBase; }

    // Compute rod angle (radians, 0 = straight right, -PI/2 = straight up) & dynamic tip bend
    let baseAngle = isLeft ? -Math.PI + 0.50 : -0.50;
    let tipBend = 0;

    if (isUp) {
      baseAngle = -Math.PI * 0.5 + 0.14;
    } else if (isDown) {
      baseAngle = Math.PI * 0.36;
    }

    if (mode === 'charge') {
      // Rod handle stays LOCKED in the fisherman's real front hands (NEVER floating behind back!)
      // while the rod shaft lifts high overhead and arches back with castPower (0..1)!
      const p = Math.max(0, Math.min(1, phase));
      if (isLeft) {
        gripX = 96 - 58;
        gripY = 63 - p * 2;
        baseAngle = (-Math.PI + 0.75) + p * 1.15; // sweeps from forward-up to high vertical-back!
      } else if (isUp) {
        gripX = 52;
        gripY = 58 - p * 2;
        baseAngle = -Math.PI * 0.5 + 0.15 + p * 0.35;
      } else if (isDown) {
        gripX = 48;
        gripY = 65 - p * 2;
        baseAngle = Math.PI * 0.15 - p * 1.15;
      } else {
        gripX = 58;
        gripY = 63 - p * 2;
        baseAngle = -0.75 - p * 1.15; // sweeps from forward-up (-43°) to high overhead-back (-109°)!
      }
      tipBend = -p * 5.5; // elastic back-flex under charge tension!
    } else if (mode === 'release') {
      // Snappy forward whip cast from high overhead down toward the water!
      const t = Math.max(0, Math.min(1, phase));
      const ease = 1 - Math.pow(1 - t, 3);
      if (isLeft) {
        gripX = 96 - (58 + ease * 2);
        gripY = 61 + ease * 2;
        baseAngle = (-Math.PI + 1.90) * (1 - ease) + (-Math.PI + 0.48) * ease;
      } else if (isUp) {
        baseAngle = (-Math.PI * 0.5 + 0.50) * (1 - ease) + (-Math.PI * 0.5 + 0.08) * ease;
      } else if (isDown) {
        baseAngle = (-1.0) * (1 - ease) + (Math.PI * 0.34) * ease;
      } else {
        gripX = 58 + ease * 2;
        gripY = 61 + ease * 2;
        baseAngle = (-1.90) * (1 - ease) + (-0.48) * ease;
      }
      tipBend = Math.sin(t * Math.PI) * 5.5;
    } else if (mode === 'wait') {
      const bob = Math.sin(phase) * 0.04;
      baseAngle += bob * (isLeft ? -1 : 1);
      tipBend = 2.5 + Math.sin(phase) * 0.8;
    } else if (mode === 'bite') {
      baseAngle += (isLeft ? -0.14 : 0.14);
      tipBend = 9.5;
    } else if (mode === 'fight') {
      const pullLift = this.holdingAction ? 0.22 : 0.04;
      const shake = Math.sin(phase * (thrashing ? 2.4 : 1.3)) * (thrashing ? 0.11 : 0.05);
      if (isLeft) baseAngle = -Math.PI + 0.72 + pullLift + shake;
      else if (isUp) baseAngle = -Math.PI * 0.5 + 0.12 + shake;
      else if (isDown) baseAngle = Math.PI * 0.28 - pullLift * 0.5 + shake;
      else baseAngle = -0.72 - pullLift + shake;
      tipBend = 10.5 + bend * 6.0 + (thrashing ? Math.sin(phase * 3.2) * 3.5 : 0);
    }

    const rodLen = 35;
    const endRawX = gripX + Math.cos(baseAngle) * rodLen;
    const endRawY = gripY + Math.sin(baseAngle) * rodLen;
    // Bend pulls rod tip downward/toward water naturally
    const tipX = Math.max(4, Math.min(91, endRawX + (isUp ? 0 : signX * tipBend * 0.18)));
    const tipY = Math.max(4, Math.min(91, endRawY + tipBend));

    // Exact 3D world-space rod tip coordinates projected along camera.up so fishing line attaches PIXEL-PERFECTLY!
    const scaleWorld = this.heldRodSprite.scale.x; // 3.55 world units across 96 px
    const pxToWorld = scaleWorld / 96;
    const tipOffsetX = (tipX - 48) * pxToWorld;
    // Sprite center.y = 0.14 -> canvas y = 96 * (1 - 0.14) = 82.56 maps to sprite anchor y = yOffset
    const tipOffsetY = (82.56 - tipY) * pxToWorld;
    this._rodTipWorld.x = this.x + tipOffsetX;
    this._rodTipWorld.y = this.y + yOffset + tipOffsetY * CAM_COS_PITCH;
    this._rodTipWorld.z = this.z - tipOffsetY * CAM_SIN_PITCH;

    if (this._lastRodDrawKey === key) return;
    this._lastRodDrawKey = key;

    const ctx = this.heldRodCtx;
    ctx.clearRect(0, 0, 96, 96);

    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };

    // Quadratic bezier control point along straight shaft for natural parabolic rod bend!
    const ctrlX = gripX + Math.cos(baseAngle) * (rodLen * 0.58);
    const ctrlY = gripY + Math.sin(baseAngle) * (rodLen * 0.58);

    // 1. Optional whip smear during release
    if (mode === 'release' && phase < 0.65) {
      ctx.fillStyle = 'rgba(235, 250, 255, 0.35)';
      for (let i = 6; i < 24; i++) {
        const t = i / 24;
        const bx = (1 - t) * (1 - t) * gripX + 2 * (1 - t) * t * ctrlX + t * t * tipX;
        const by = (1 - t) * (1 - t) * gripY + 2 * (1 - t) * t * ctrlY + t * t * tipY;
        px(bx - signX * 2, by - 3, 2, 2, 'rgba(235, 250, 255, 0.42)');
      }
    }

    // 2. Rod butt extending slightly behind hand grip
    const buttX = gripX - Math.cos(baseAngle) * 5;
    const buttY = gripY - Math.sin(baseAngle) * 5;
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      const rx = buttX + (gripX - buttX) * t;
      const ry = buttY + (gripY - buttY) * t;
      px(rx - 1, ry - 1, 4, 4, style.outline);
      px(rx, ry, 2, 2, style.grip);
    }

    // 3. Curved Rod Shaft (crisp 1px dark outline + primary shaft + highlight + optional bamboo segments)
    const steps = 36;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const rx = mt * mt * gripX + 2 * mt * t * ctrlX + t * t * tipX;
      const ry = mt * mt * gripY + 2 * mt * t * ctrlY + t * t * tipY;
      pts.push({ x: rx, y: ry, t });
    }
    // Outline pass
    for (const p of pts) {
      const thick = p.t < 0.35 ? 4 : p.t < 0.72 ? 3 : 2;
      px(p.x - Math.floor(thick / 2), p.y - Math.floor(thick / 2), thick + 1, thick + 1, style.outline);
    }
    // Core shaft pass
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const isSeg = style.segments && i > 4 && i < steps - 3 && i % 7 === 0;
      const col = isSeg ? style.accent : (p.t < 0.20 ? style.grip : style.shaft);
      const thick = p.t < 0.35 ? 2 : p.t < 0.78 ? 2 : 1;
      px(p.x, p.y, thick, thick, col);
      if (!isSeg && p.t >= 0.20 && p.t < 0.85 && i % 2 === 0) {
        px(p.x, p.y - 1, 1, 1, style.hi);
      }
      // Metallic line guide rings along the shaft
      if (i === 14 || i === 24 || i === 32) {
        px(p.x, p.y + 1, 2, 1, style.accent);
      }
    }

    // 4. Reel mounted cleanly right in front of the gripping hand
    const reelPt = pts[4];
    px(reelPt.x - 1, reelPt.y + 1, 5, 5, style.outline);
    px(reelPt.x, reelPt.y + 2, 3, 3, style.reel);
    px(reelPt.x + 1, reelPt.y + 2, 1, 1, style.hi);

    // 5. Special Tip Gem / Magical Glow for Biome, Boss & Endgame Rods!
    if (style.tipGlow) {
      px(tipX - 2, tipY - 2, 5, 5, style.tipGlow + '55');
      px(tipX - 1, tipY - 1, 3, 3, style.tipGlow);
      px(tipX, tipY, 1, 1, '#ffffff');
    } else {
      px(tipX, tipY, 2, 2, style.accent);
    }

    // 6. Clean gripping hands locked on the rod handle (both hands visibly holding the grip!)
    if (!isUp) {
      const h2 = pts[3];
      px(gripX - 1, gripY - 1, 4, 4, '#3b2216');
      px(gripX, gripY, 2, 2, '#f2c29b');
      px(h2.x - 1, h2.y - 1, 4, 4, '#3b2216');
      px(h2.x, h2.y, 2, 2, '#eab58c');
    }

    this.heldRodTex.needsUpdate = true;
  }

  toggleRowboat() {
    if (this.boatTransition) return false;
    if (this.state !== FISHING_STATES.IDLE && this.state !== FISHING_STATES.WALKING) return false;
    this.autoWalkTarget = null;

    if (!this.inBoat) {
      // Start smooth parabolic boarding hop from pier right into the boat seat!
      this.inBoat = true;
      this.boatVelX = 0;
      this.boatVelZ = 0;
      this.boatStandLerp = 0;
      this.shadowMesh.visible = false;
      this.boatTransition = {
        type: 'board',
        t: 0,
        dur: 0.36,
        fromX: this.x,
        fromY: this.y,
        fromZ: this.z,
        toX: this.boatX,
        toY: 0.25,
        toZ: this.boatZ - 0.04,
      };
      this.sfx.playStep();
      if (this.onToast) this.onToast(t('toast_boat_board'));
      return true;
    } else {
      const distPier = Math.hypot(this.boatX - BOAT_DOCK_POS.x, this.boatZ - BOAT_DOCK_POS.z);
      if (distPier > 3.2) {
        if (this.onToast) this.onToast(t('toast_boat_need_pier'));
        return false;
      }
      // Smooth parabolic hop from boat back onto the wooden pier!
      this.inBoat = false;
      this.boatVelX = 0;
      this.boatVelZ = 0;
      this.boatStandLerp = 0;
      this.boatTransition = {
        type: 'disembark',
        t: 0,
        dur: 0.34,
        fromX: this.x,
        fromY: this.y,
        fromZ: this.z,
        toX: BOAT_DOCK_POS.pierStandX,
        toY: DOCK_BOUNDS.deckY,
        toZ: BOAT_DOCK_POS.pierStandZ,
      };
      this.boatX = BOAT_DOCK_POS.x;
      this.boatZ = BOAT_DOCK_POS.z;
      this.sfx.playOarRow();
      if (this.onToast) this.onToast(t('toast_boat_moored'));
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
    // Steer cleanly around the Top-Right Auto-Rod Island!
    if (
      bx > AUTO_ISLAND.minX - 0.85 &&
      bx < AUTO_ISLAND.maxX + 0.85 &&
      bz > AUTO_ISLAND.minZ - 0.75 &&
      bz < AUTO_ISLAND.maxZ + 0.75
    ) {
      return false;
    }
    return true;
  }

  walkToPoint(tx, tz, landmarkKey = null) {
    if (this.inBoat) return;
    if (this.state !== FISHING_STATES.IDLE && this.state !== FISHING_STATES.WALKING) return;
    this.autoWalkTarget = { x: tx, z: tz, landmarkKey };
  }

  canCastFromHere() {
    if (this.world?.isInterior) return false;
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
    const bonus = 1 + (trophyBuffs?.castBonus || 0);
    // Starter rod reaches Mid-Depth from pier; upgraded rods/lines reach Deep Water; Boat reaches Abyss!
    const raw = (5.2 + (trophyBuffs?.castFlatBonus || 0)) * bonus;
    return this.inBoat ? raw + 1.8 : Math.min(9.6, raw);
  }

  createAimReticleMesh() {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    // Crisp 16-bit water target ring + crosshair
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 24; x++) {
        const d = Math.hypot(x - 11.5, y - 11.5);
        if (d >= 8.2 && d <= 10.2) {
          px(x, y, 1, 1, 'rgba(255, 248, 198, 0.92)');
        } else if (d >= 10.2 && d <= 11.2) {
          px(x, y, 1, 1, 'rgba(18, 42, 56, 0.65)');
        }
      }
    }
    px(11, 2, 2, 4, '#fff8c6');
    px(11, 18, 2, 4, '#fff8c6');
    px(2, 11, 4, 2, '#fff8c6');
    px(18, 11, 4, 2, '#fff8c6');
    px(11, 11, 2, 2, '#ff6b57');

    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    const geo = new THREE.PlaneGeometry(0.95, 0.95);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 340;
    mesh.frustumCulled = false;
    return mesh;
  }

  setCastAimFromWorld(aimWorldPoint) {
    if (!aimWorldPoint) return;
    const dx = aimWorldPoint.x - this.x;
    const dz = aimWorldPoint.z - this.z;
    const len = Math.hypot(dx, dz);

    // 9-Zone 360° Aiming around the player:
    // Zone 0 (Center/Near): short cast right beside the player into adjacent water
    // Zones 1..8 (N, NE, E, SE, S, SW, W, NW): full 360° directional cast!
    if (len < 1.35) {
      this.castNearZone = true;
      const fallbackX = this.facing === 'left' ? -1 : this.facing === 'right' ? 1 : 0;
      const fallbackZ = this.facing === 'up' ? -1 : this.facing === 'down' ? 1 : 0;
      const fx = len > 0.15 ? dx / len : (fallbackX || 1);
      const fz = len > 0.15 ? dz / len : fallbackZ;
      const fl = Math.hypot(fx, fz) || 1;
      this.castDirX = fx / fl;
      this.castDirZ = fz / fl;
    } else {
      this.castNearZone = false;
      // Snap cleanly into 8 compass sectors (45° each) around the player for crisp 9-zone feel
      const rawAng = Math.atan2(dz, dx);
      const sectorAng = Math.round(rawAng / (Math.PI / 4)) * (Math.PI / 4);
      // Blend 70% snapped 8-way sector + 30% exact mouse angle for natural 360° control
      const exactX = dx / len;
      const exactZ = dz / len;
      const bx = Math.cos(sectorAng) * 0.65 + exactX * 0.35;
      const bz = Math.sin(sectorAng) * 0.65 + exactZ * 0.35;
      const bl = Math.hypot(bx, bz) || 1;
      this.castDirX = bx / bl;
      this.castDirZ = bz / bl;
    }

    if (Math.abs(this.castDirX) >= Math.abs(this.castDirZ)) {
      if (!this.inBoat && !this.isOnWoodenDock() && this.castDirX < 0.15) {
        this.castDirX = 0.35;
        const nLen = Math.hypot(this.castDirX, this.castDirZ) || 1;
        this.castDirX /= nLen;
        this.castDirZ /= nLen;
      }
      this.facing = this.castDirX < 0 ? 'left' : 'right';
    } else {
      if (!this.inBoat && !this.isOnWoodenDock() && this.castDirX < 0.15) {
        this.castDirX = 0.25;
      }
      this.facing = this.castDirZ < 0 ? 'up' : 'down';
    }
  }

  computeCastTarget(upgrades, trophyBuffs) {
    const maxDist = this.getMaxCastDistance(upgrades, trophyBuffs);
    const minDist = this.castNearZone ? 1.35 : (this.inBoat ? 1.8 : 2.1);
    const effMax = this.castNearZone ? Math.min(3.0, maxDist) : maxDist;
    const dist = minDist + (effMax - minDist) * Math.max(0.08, this.castPower);

    let targetX = this.x + this.castDirX * dist;
    let targetZ = Math.max(-9.2, Math.min(9.2, this.z + this.castDirZ * dist));

    // Keep bobber off dry land — clamp gently to the nearest water edge along the cast line
    const minWaterX = getShoreX(targetZ) + 0.85;
    if (targetX < minWaterX) targetX = minWaterX;

    // Avoid landing directly on top of the wooden pier planks
    const onPierPlanks =
      !this.inBoat &&
      targetX >= DOCK_BOUNDS.minX - 0.15 &&
      targetX <= DOCK_BOUNDS.maxX + 0.15 &&
      targetZ >= DOCK_BOUNDS.minZ - 0.15 &&
      targetZ <= DOCK_BOUNDS.maxZ + 0.15;
    if (onPierPlanks) {
      if (Math.abs(this.castDirZ) > 0.35) {
        targetZ = this.castDirZ < 0 ? DOCK_BOUNDS.minZ - 0.65 : DOCK_BOUNDS.maxZ + 0.65;
      } else {
        targetX = DOCK_BOUNDS.maxX + 0.65;
      }
    }

    // Abyss (Zone 3, distFromShore >= 15.8) is strictly boat-only — pier casts stop at Deep Water!
    if (!this.inBoat) {
      const southPull = targetZ > 1.8 ? Math.min(2.4, (targetZ - 1.8) * 0.35) : 0;
      const maxPierX = getShoreX(targetZ) + 15.4 - southPull;
      if (targetX > maxPierX) targetX = maxPierX;
    }

    targetX = Math.min(21.5, targetX);
    return { x: targetX, z: targetZ };
  }

  isOnWoodenDock(px = this.x, pz = this.z) {
    return (
      !this.inBoat &&
      px >= DOCK_BOUNDS.minX + 0.15 &&
      px <= DOCK_BOUNDS.maxX + 0.15 &&
      pz >= DOCK_BOUNDS.minZ - 0.15 &&
      pz <= DOCK_BOUNDS.maxZ + 0.15
    );
  }

  isCastDirectionTowardWater(dirX, dirZ, aimWorldPoint = null) {
    if (this.inBoat) {
      if (aimWorldPoint && aimWorldPoint.x < getShoreX(aimWorldPoint.z) - 0.5) {
        return false;
      }
      return true;
    }
    const onDock = this.isOnWoodenDock();
    if (aimWorldPoint) {
      const clickOnWater = aimWorldPoint.x >= getShoreX(aimWorldPoint.z) - 0.15;
      const dx = aimWorldPoint.x - this.x;
      const dz = aimWorldPoint.z - this.z;
      const len = Math.hypot(dx, dz);
      // Forbid clicking on dry land behind the player to cast
      if (!clickOnWater && len >= 1.1) return false;
      if (!onDock && dx < -0.20) return false;
      if (onDock && dx < -0.35 && Math.abs(dz) < 0.75 && !clickOnWater) return false;
      return true;
    }
    if (onDock) {
      // On the pier: water is North, East, South — only West (back toward cabin) is facing away from water!
      return !(dirX < -0.25 && Math.abs(dirZ) < 0.65);
    }
    // On shore: lake lies to the East (dirX > 0.15)
    return dirX > 0.15;
  }

  beginCastCharge(aimWorldPoint = null) {
    this.autoWalkTarget = null;
    if (this.state !== FISHING_STATES.IDLE && this.state !== FISHING_STATES.WALKING) return false;
    if (!this.canCastFromHere()) {
      if (this.onToast) this.onToast(t('toast_walk_to_cast'));
      return false;
    }

    if (aimWorldPoint) {
      if (!this.isCastDirectionTowardWater(1, 0, aimWorldPoint)) {
        if (this.onToast) this.onToast(t('toast_face_water'));
        return false;
      }
      this.setCastAimFromWorld(aimWorldPoint);
    } else {
      // Full 360° keyboard aiming via held WASD/Arrow keys (or current facing direction)
      let kx = 0;
      let kz = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) kz -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) kz += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) kx -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) kx += 1;
      this.castNearZone = false;
      let testDirX = 1;
      let testDirZ = 0;
      if (kx !== 0 || kz !== 0) {
        const kl = Math.hypot(kx, kz);
        testDirX = kx / kl;
        testDirZ = kz / kl;
      } else {
        testDirX = this.facing === 'left' ? -1 : this.facing === 'right' ? 1 : 0;
        testDirZ = this.facing === 'up' ? -1 : this.facing === 'down' ? 1 : 0;
        if (testDirX === 0 && testDirZ === 0) testDirX = 1;
      }
      if (!this.isCastDirectionTowardWater(testDirX, testDirZ, null)) {
        if (this.onToast) this.onToast(t('toast_face_water'));
        return false;
      }
      this.castDirX = testDirX;
      this.castDirZ = testDirZ;
      if (kx !== 0 || kz !== 0) {
        if (Math.abs(kx) >= Math.abs(kz)) this.facing = kx < 0 ? 'left' : 'right';
        else this.facing = kz < 0 ? 'up' : 'down';
      }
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

  releaseCastCharge(upgrades, trophyBuffs) {
    if (this.state !== FISHING_STATES.CASTING || !this.castCharging) return;
    this.castCharging = false;
    this.castAnimTime = 0;
    if (this.aimReticleMesh) this.aimReticleMesh.visible = false;

    const { x: targetX, z: targetZ } = this.computeCastTarget(upgrades, trophyBuffs);

    this.bobber.active = true;
    this.bobber.inWater = false;
    this.bobber.startX = this.x + this.castDirX * 0.55;
    this.bobber.startZ = this.z + this.castDirZ * 0.35;
    this.bobber.targetX = targetX;
    this.bobber.targetZ = targetZ;
    this.bobber.x = this.bobber.startX;
    this.bobber.z = this.bobber.startZ;
    this.bobber.y = this.y + 1.0;
    this.bobber.flightT = 0;
    this.bobber.depthZone = this.lake.getDepthZone(targetX, targetZ);
    this.bobber.hotspotHit = this.lake.findHotspotAt(targetX, targetZ);

    if (this.bobberDryTex && this.bobberMat.map !== this.bobberDryTex) {
      this.bobberMat.map = this.bobberDryTex;
      this.bobberMat.needsUpdate = true;
    }
    this.bobberSprite.visible = true;
    this.fishingLine.visible = true;
    this.squashPop = 1.0; // Crisp Stardew release pop!
    this.sfx.playCast();
  }

  cancelFishing() {
    this.state = FISHING_STATES.IDLE;
    this.castCharging = false;
    if (this.aimReticleMesh) this.aimReticleMesh.visible = false;
    this.bobber.active = false;
    this.bobber.inWater = false;
    this.bobberSprite.visible = false;
    this.fishingLine.visible = false;
    this.caughtSprite.visible = false;
    this.caughtAuraSprite.visible = false;
    this.starburstSprite.visible = false;
    this.pendingCatch = null;
  }

  showTriumphForItem(item) {
    if (!item || !item.sprite) return;
    const cSpr = item.sprite;
    const rIdx = item.rarityIndex || 0;
    const isRare = rIdx >= 3;
    this.caughtSpriteMat.map = cSpr.texture;
    this.caughtSpriteMat.needsUpdate = true;
    const baseH = rIdx >= 5 ? 1.25 : 0.92;
    const aspect = cSpr.width / Math.max(1, cSpr.height);
    this.caughtSprite.scale.set(Math.min(2.4, baseH * aspect), baseH, 1);
    this.caughtSprite.position.set(this.x, this.y + 2.2, this.z + 0.05);
    this.caughtSprite.visible = true;

    this.triumphRarityIdx = rIdx;
    this.triumphColor = item.rarityColor || '#74f7ff';
    this.triumphSparkleAcc = 0;
    this.triumphTimer = isRare ? 2.2 : 1.55;

    this.starburstSprite.position.set(this.x, this.y + 2.18, this.z + 0.02);
    this.starburstSprite.visible = rIdx >= 1;

    if (isRare && this.catalog?.custom?.fishAura?.texture) {
      this.caughtAuraMat.map = this.catalog.custom.fishAura.texture;
      this.caughtAuraMat.color.set(this.triumphColor);
      this.caughtAuraMat.needsUpdate = true;
      const s = rIdx >= 5 ? 2.55 : 1.95;
      this.caughtAuraSprite.scale.set(s, s * 0.85, 1);
      this.caughtAuraSprite.position.set(this.x, this.y + 2.2, this.z + 0.04);
      this.caughtAuraSprite.visible = true;
    } else {
      this.caughtAuraSprite.visible = false;
    }
  }

  triggerHookAttempt(upgrades, trophyBuffs) {
    if (this.state !== FISHING_STATES.NIBBLING) return;
    if (this.nibbleStage === 'BITE_ACTIVE' && this.pendingCatch) {
      this.enterFightingState(upgrades, trophyBuffs, true);
    } else if (this.onToast) {
      this.onToast(t('toast_wait_bite'));
    }
  }

  enterFightingState(upgrades = {}, trophyBuffs = null, perfectHook = false) {
    this.state = FISHING_STATES.FIGHTING;
    this.fightAnimTime = 0;
    this.lastPerfectHook = Boolean(perfectHook);
    const reelLvl = upgrades?.reelStrength || 1;
    const safeBonus = Math.min(0.18, (reelLvl - 1) * 0.018 + (trophyBuffs?.safeZone || 0) * 0.22);

    const diff = this.pendingCatch?.difficulty ?? 0.35;
    const rIdx = this.pendingCatch?.rarityIndex ?? 1;

    let pattern = 'smooth';
    if (rIdx >= 5 || diff >= 0.68) pattern = 'boss';
    else if (rIdx >= 3 || diff >= 0.48) pattern = 'bouncer';
    else if (rIdx >= 2 || diff >= 0.30) pattern = 'dart';

    this.reel.barWidth = Math.min(0.48, Math.max(0.24, 0.29 + safeBonus - diff * 0.04));
    this.reel.barPos = 0.25;
    this.reel.barVel = 0;
    this.reel.fishPos = 0.38;
    this.reel.fishTarget = 0.62;
    this.reel.fishVel = 0;
    this.reel.fishRetargetTimer = 0.40;
    this.reel.progress = perfectHook ? 0.42 : 0.33;
    this.reel.splashTimer = 0;

    this.reel.thrashing = false;
    this.reel.thrashWarn = false;
    this.reel.thrashTimer = 0;
    this.reel.nextThrashCooldown =
      diff >= 0.28 ? Math.max(1.8, 3.2 - diff * 1.1) + Math.random() * 1.1 : 999;

    this.reel.pattern = pattern;
    this.reel.sweetSpotStreak = 0;
    this.reel.comboMult = 1.0;
    this.reel.inSweetSpot = false;
    this.reel.tension = 0;
    this.reel.starActive = false;
    this.reel.starPos = 0.5;
    this.reel.starProgress = 0;
    this.reel.starTimer = 0;
    this.reel.starCooldown = diff >= 0.22 ? 2.2 + Math.random() * 1.6 : 999;
    this.reel.starClaimed = false;
    this.reel.counterWindow = 0;

    this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, 1.45, 12);
  }

  updateFishingLine(endX, endY, endZ, taut = false) {
    this._lineTarget = { x: endX, y: endY, z: endZ, taut };
    this.syncFishingLineGeometry();
  }

  syncFishingLineGeometry() {
    if (!this._lineTarget || !this.fishingLine.visible) return;
    const { x: endX, y: endY, z: endZ, taut } = this._lineTarget;
    const tip = this._rodTipWorld;
    const dirSign = this.facing === 'left' ? -1 : 1;
    const startX = tip ? tip.x : (this.x + 1.15 * dirSign);
    const startY = tip ? tip.y : (this.y + 1.42);
    const startZ = tip ? tip.z : (this.z + 0.03);

    const pos = this.lineGeo.attributes.position.array;
    const snapPx = (v) => Math.round(v * 32) / 32;
    for (let i = 0; i < this.linePointsCount; i++) {
      const t = i / (this.linePointsCount - 1);
      pos[i * 3] = snapPx(startX + (endX - startX) * t);
      pos[i * 3 + 1] = snapPx(startY + (endY - startY) * t - Math.sin(t * Math.PI) * (taut ? 0.05 : 0.28));
      pos[i * 3 + 2] = snapPx(startZ + (endZ - startZ) * t);
    }
    this.lineGeo.attributes.position.needsUpdate = true;
  }

  update(dt, elapsedTime, gameContext) {
    const { upgrades, selectedBaitId, equippedRodId, useDonatBobber, trophyBuffs, modalOpen, envState, biomeId, boatUnlocked } = gameContext;
    if (equippedRodId) this.currentEquippedRodId = equippedRodId;
    if (typeof useDonatBobber === 'boolean') this.setDonatBobberEnabled(useDonatBobber);
    const pAnims = this.catalog?.sheet3?.player;

    // Show Unified 8-Directional Top-Down Rowboat ONLY after purchasing it (before purchase, signpost shows at pier!)
    const allowBoat = !this.world?.isInterior && (Boolean(boatUnlocked) || this.inBoat);
    this.boatGroup.visible = allowBoat;
    const boatSet = allowBoat ? this.getBoatSpriteSet(biomeId || 'peninsula') : null;

    // Allow cancelling NIBBLING/WAITING naturally if the player presses WASD or moves stick away
    if (
      this.state === FISHING_STATES.NIBBLING &&
      this.nibbleStage === 'WAITING' &&
      (this.keys['KeyW'] || this.keys['KeyS'] || this.keys['KeyA'] || this.keys['KeyD'] ||
       this.keys['ArrowUp'] || this.keys['ArrowDown'] || this.keys['ArrowLeft'] || this.keys['ArrowRight'] ||
       Math.hypot(this.touchMoveX || 0, this.touchMoveZ || 0) > 0.18)
    ) {
      this.cancelFishing();
    }

    if (this.triumphTimer > 0) {
      this.triumphTimer -= dt;
      this.starburstMat.rotation = elapsedTime * 2.0;
      const isRareTriumph = this.triumphRarityIdx >= 3 && this.triumphRarityIdx !== 5;
      if (isRareTriumph && this.caughtAuraSprite.visible) {
        const pulse = 1.0 + Math.sin(elapsedTime * 7.5) * 0.14;
        const baseScale = this.triumphRarityIdx >= 6 ? 2.55 : 1.95;
        this.caughtAuraSprite.scale.set(baseScale * pulse, baseScale * 0.85 * pulse, 1);
        this.caughtAuraMat.opacity = (this.triumphRarityIdx >= 6 ? 0.84 : 0.66) + Math.sin(elapsedTime * 6.0) * 0.14;
        this.caughtAuraSprite.position.set(this.caughtSprite.position.x, this.caughtSprite.position.y, this.caughtSprite.position.z - 0.01);
        if (this.particles) {
          this.triumphSparkleAcc -= dt;
          if (this.triumphSparkleAcc <= 0) {
            this.triumphSparkleAcc = this.triumphRarityIdx >= 6 ? 0.09 : 0.16;
            const ox = (Math.random() - 0.5) * 1.1;
            const oy = (Math.random() - 0.5) * 0.7;
            this.particles.spawnWaterGlint(
              this.caughtSprite.position.x + ox,
              this.caughtSprite.position.y + oy,
              this.caughtSprite.position.z + 0.05,
              this.triumphColor,
              this.triumphRarityIdx >= 6 ? 0.42 : 0.30
            );
          }
        }
      }
      if (this.triumphTimer <= 0 && this.state === FISHING_STATES.IDLE) {
        this.caughtSprite.visible = false;
        this.caughtAuraSprite.visible = false;
        this.starburstSprite.visible = false;
      }
    }

    // 0. SMOOTH PARABOLIC BOARDING / DISEMBARKING JUMP ANIMATION!
    if (this.boatTransition) {
      this.boatTransition.t += dt / this.boatTransition.dur;
      const tr = this.boatTransition;
      const p = Math.min(1, tr.t);
      const ease = 1 - Math.pow(1 - p, 2);
      this.x = tr.fromX + (tr.toX - tr.fromX) * ease;
      this.z = tr.fromZ + (tr.toZ - tr.fromZ) * ease;
      this.y = tr.fromY + (tr.toY - tr.fromY) * ease + Math.sin(p * Math.PI) * 0.95;
      this.facing = tr.toZ > tr.fromZ ? 'down' : 'up';
      if (p >= 1) {
        if (tr.type === 'board') {
          this.boatSplashDip = 1.0;
          this.particles.spawnRipple(this.boatX, this.boatZ, 1.45);
          this.sfx.playSplash(false);
          this.facing = this.boatFacingLeft ? 'left' : 'right';
        } else {
          this.shadowMesh.visible = true;
          this.sfx.playStep();
        }
        this.boatTransition = null;
      }
    }

    // 1. WALKING ON LAND/PIER OR SAILING WOODEN ROWBOAT ON THE LAKE!
    if (!this.boatTransition && (this.state === FISHING_STATES.IDLE || this.state === FISHING_STATES.WALKING) && !modalOpen) {
      let mx = this.touchMoveX || 0;
      let mz = this.touchMoveZ || 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) mz -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) mz += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) mx -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) mx += 1;

      if (this.inBoat) {
        let targetBx = 0;
        let targetBz = 0;
        if (mx !== 0 || mz !== 0) {
          this.triumphTimer = 0;
          this.caughtSprite.visible = false;
          this.caughtAuraSprite.visible = false;
          this.starburstSprite.visible = false;

          const len = Math.hypot(mx, mz);
          mx /= len;
          mz /= len;
          if (Math.abs(mx) > 0.1) {
            this.facing = mx < 0 ? 'left' : 'right';
            this.boatFacingLeft = mx < 0;
          } else if (Math.abs(mz) > 0.1) {
            this.facing = mz < 0 ? 'up' : 'down';
          }
          const boatSpeed = 5.0;
          targetBx = mx * boatSpeed;
          targetBz = mz * boatSpeed;
        }

        // Smooth aquatic inertia & glide (feels like a real wooden rowboat on water!)
        const boatBlend = (mx !== 0 || mz !== 0) ? Math.min(1, dt * 6.5) : Math.min(1, dt * 4.2);
        this.boatVelX += (targetBx - this.boatVelX) * boatBlend;
        this.boatVelZ += (targetBz - this.boatVelZ) * boatBlend;
        const boatSpd = Math.hypot(this.boatVelX, this.boatVelZ);

        if (boatSpd > 0.12) {
          const nx = this.boatX + this.boatVelX * dt;
          const nz = this.boatZ + this.boatVelZ * dt;
          if (this.isBoatWaterValid(nx, this.boatZ)) this.boatX = nx;
          else this.boatVelX = 0;
          if (this.isBoatWaterValid(this.boatX, nz)) this.boatZ = nz;
          else this.boatVelZ = 0;

          // Smooth 360° / 8-directional boat heading toward actual sailing vector!
          const targetAng = Math.atan2(-this.boatVelZ, this.boatVelX);
          let diff = targetAng - this.boatAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.boatAngle += diff * Math.min(1, dt * 10.5);

          // Sync fisherman facing direction to the 4 cardinal headings
          if (Math.abs(this.boatVelX) >= Math.abs(this.boatVelZ)) {
            this.facing = this.boatVelX < 0 ? 'left' : 'right';
          } else {
            this.facing = this.boatVelZ < 0 ? 'up' : 'down';
          }

          this.x = this.boatX;
          this.z = this.boatZ - 0.04;
          this.state = FISHING_STATES.WALKING;
          this.oarPhase += dt * (4.8 + boatSpd * 0.55);

          this.oarTimer -= dt;
          if (this.oarTimer <= 0) {
            this.oarTimer = 0.44;
            this.sfx.playOarRow();
            // Spawn ripple directly behind the rotated stern!
            const sternX = this.boatX - Math.cos(this.boatAngle) * 1.15;
            const sternZ = this.boatZ + Math.sin(this.boatAngle) * 1.15;
            this.particles.spawnRipple(sternX, sternZ, 1.15);
            this.lake.scareNear(this.boatX, this.boatZ, 1.8);
          }
        } else {
          this.boatVelX = 0;
          this.boatVelZ = 0;
          this.x = this.boatX;
          this.z = this.boatZ - 0.04;
          this.state = FISHING_STATES.IDLE;
        }
      } else {
        if (mx !== 0 || mz !== 0) {
          this.autoWalkTarget = null;
        } else if (this.autoWalkTarget) {
          const dx = this.autoWalkTarget.x - this.x;
          const dz = this.autoWalkTarget.z - this.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.30) {
            const arrivedKey = this.autoWalkTarget.landmarkKey;
            this.autoWalkTarget = null;
            this.velX *= 0.25;
            this.velZ *= 0.25;
            this.state = FISHING_STATES.IDLE;
            if (arrivedKey && this.onArriveLandmark) {
              this.onArriveLandmark(arrivedKey);
            }
          } else {
            mx = dx / dist;
            mz = dz / dist;
          }
        }

        const wantSprint = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
        const targetSpeed = wantSprint ? this.sprintSpeed : this.moveSpeed;
        let targetVx = 0;
        let targetVz = 0;

        if (mx !== 0 || mz !== 0) {
          this.triumphTimer = 0;
          this.caughtSprite.visible = false;
          this.caughtAuraSprite.visible = false;
          this.starburstSprite.visible = false;

          const len = Math.hypot(mx, mz);
          mx /= len;
          mz /= len;

          const nextFacing =
            Math.abs(mx) >= Math.abs(mz) ? (mx < 0 ? 'left' : 'right') : mz < 0 ? 'up' : 'down';
          if (nextFacing !== this.facing) {
            this.facing = nextFacing;
            this.squashPop = Math.max(this.squashPop, 0.55); // Subtle Stardew pivot feel
          }
          targetVx = mx * targetSpeed;
          targetVz = mz * targetSpeed;
        }

        // Smooth Stardew Valley velocity acceleration & crisp stop deceleration!
        const blend = (mx !== 0 || mz !== 0) ? Math.min(1, dt * 18.0) : Math.min(1, dt * 15.0);
        this.velX += (targetVx - this.velX) * blend;
        this.velZ += (targetVz - this.velZ) * blend;
        const speedNow = Math.hypot(this.velX, this.velZ);

        if (speedNow > 0.22) {
          const prevX = this.x;
          const prevZ = this.z;
          const nx = this.x + this.velX * dt;
          const nz = this.z + this.velZ * dt;
          if (this.world.isWalkable(nx, this.z)) this.x = nx;
          else this.velX = 0;
          if (this.world.isWalkable(this.x, nz)) this.z = nz;
          else this.velZ = 0;

          let movedDist = Math.hypot(this.x - prevX, this.z - prevZ);
          if (this.autoWalkTarget && movedDist < 0.002) {
            const slideZ = this.z + (mz >= 0 ? 1 : -1) * this.moveSpeed * dt;
            if (this.world.isWalkable(this.x, slideZ)) {
              this.z = slideZ;
              movedDist = Math.hypot(this.x - prevX, this.z - prevZ);
            } else {
              this.autoWalkTarget = null;
            }
          }

          this.y = this.world.getSurfaceY(this.x, this.z);

          // Stop walking animation immediately whenever blocked against an obstacle, tree, house, or shoreline!
          if (movedDist > 0.003) {
            this.state = FISHING_STATES.WALKING;
            this.isSprinting = wantSprint && speedNow > this.moveSpeed * 1.08;
            this.walkAnimTime += dt;

            // Strictly distance-driven walk/run phase (zero walking in place, zero foot sliding!)
            const stepRate = this.isSprinting ? 0.54 : 0.48;
            this.walkPhase += movedDist * stepRate;

            const curStrike = Math.floor(this.walkPhase * 1.0);
            if (curStrike !== this.stepStrikeIndex) {
              this.stepStrikeIndex = curStrike;
              this.sfx.playStep();
              const onDock =
                this.x >= DOCK_BOUNDS.minX &&
                this.x <= DOCK_BOUNDS.maxX &&
                this.z >= DOCK_BOUNDS.minZ &&
                this.z <= DOCK_BOUNDS.maxZ;
              if (!onDock && this.particles) {
                this.particles.spawnFootstepDust(this.x, this.y, this.z, '#e8cda0', this.isSprinting ? 3 : 2);
              }
            }
          } else {
            this.velX = 0;
            this.velZ = 0;
            this.isSprinting = false;
            this.state = FISHING_STATES.IDLE;
          }
        } else {
          this.velX = 0;
          this.velZ = 0;
          this.isSprinting = false;
          this.state = FISHING_STATES.IDLE;
        }
      }
    } else {
      this.velX = 0;
      this.velZ = 0;
      this.isSprinting = false;
    }

    // Decay subtle squash-stretch micro-pop smoothly at 60fps
    if (this.squashPop > 0) {
      this.squashPop = Math.max(0, this.squashPop - dt * 5.2);
    }

    // Update 8-Directional Rotating Rowboat Hull, Animated Wooden Oars & Stern Water Wake!
    if (this.boatSplashDip > 0) {
      this.boatSplashDip = Math.max(0, this.boatSplashDip - dt * 3.6);
    }
    const splashDipY = -Math.sin(this.boatSplashDip * Math.PI) * 0.14;
    const boatSpeedNow = Math.hypot(this.boatVelX, this.boatVelZ);
    const isRowingNow = this.inBoat && !this.boatTransition && boatSpeedNow > 0.15;
    const strokePulse = isRowingNow ? Math.sin(this.oarPhase) : 0;
    const boatBob = Math.sin(elapsedTime * 2.8) * 0.032 + (isRowingNow ? Math.abs(strokePulse) * 0.022 : 0) + splashDipY;
    const boatTilt =
      Math.sin(elapsedTime * 2.1) * 0.028 +
      (isRowingNow ? strokePulse * 0.042 : 0) +
      Math.sin(this.boatSplashDip * Math.PI * 2) * 0.06;

    // Smoothly reset moored boat angle to 0 (facing right along pier) when unoccupied
    if (!this.inBoat && !this.boatTransition) {
      let diff0 = 0 - this.boatAngle;
      while (diff0 > Math.PI) diff0 -= Math.PI * 2;
      while (diff0 < -Math.PI) diff0 += Math.PI * 2;
      this.boatAngle += diff0 * Math.min(1, dt * 6.0);
    }

    this.boatGroup.position.set(this.boatX, 0.20 + boatBob, this.boatZ);
    this.boatGroup.rotation.y = this.boatAngle;
    this.boatMesh.rotation.z = boatTilt;

    // Subtle hull squash/stretch pulse on splash landing & rowing surge!
    const hullScaleX = 1.0 + (isRowingNow ? Math.max(0, strokePulse) * 0.035 : 0);
    const hullScaleZ = 1.0 + Math.sin(this.boatSplashDip * Math.PI) * 0.06;

    // Unified Seated Rowing Sprite (when aboard) vs Classic Biome Moored Boat Texture (when docked at pier!)
    const fishingOrTriumphNow =
      this.state === FISHING_STATES.CASTING ||
      this.state === FISHING_STATES.NIBBLING ||
      this.state === FISHING_STATES.FIGHTING ||
      this.state === FISHING_STATES.REELING ||
      this.triumphTimer > 0;
    const showUnifiedSeatedRow = allowBoat && this.inBoat && !this.boatTransition && !fishingOrTriumphNow;

    if (!this.inBoat && !this.boatTransition) {
      // Docked at the pier: show the original biome-matched moored boat texture at its classic proportions!
      const bm = this.catalog?.biomes || {};
      const mooredSpr =
        biomeId === 'marsh' && bm.marsh_boat ? bm.marsh_boat :
        biomeId === 'fjord' && bm.fjord_boat ? bm.fjord_boat :
        biomeId === 'atoll' && bm.atoll_boat ? bm.atoll_boat :
        biomeId === 'chasm' && bm.chasm_boat ? bm.chasm_boat :
        biomeId === 'void'  && bm.void_boat  ? bm.void_boat  :
        bm.peninsula_boat || this.catalog?.custom?.rowboat;
      const desiredTex = mooredSpr?.texture || boatSet?.empty;
      if (desiredTex && this.boatMat.map !== desiredTex) {
        this.boatMat.map = desiredTex;
        this.boatMat.needsUpdate = true;
      }
      // Classic moored boat footprint (2.55 x 1.38 mapped onto 3.45 x 3.16 plane)
      this.boatMesh.scale.set(0.74, 1.0, 0.44);
    } else if (boatSet) {
      let desiredBoatTex = boatSet.empty;
      if (showUnifiedSeatedRow) {
        if (isRowingNow) {
          const normPhase = (((this.oarPhase / (Math.PI * 2)) % 1) + 1) % 1;
          const fIdx = Math.floor(normPhase * boatSet.rowFrames.length) % boatSet.rowFrames.length;
          desiredBoatTex = boatSet.rowFrames[fIdx];
        } else {
          desiredBoatTex = boatSet.seatedIdle;
        }
      }
      if (this.boatMat.map !== desiredBoatTex) {
        this.boatMat.map = desiredBoatTex;
        this.boatMat.needsUpdate = true;
      }
      this.boatMesh.scale.set(hullScaleX, 1.0, hullScaleZ);
    }
    // Hide standalone billboard sprite while seated inside the unified rowing boat; show it when standing to cast/fish or on land!
    this.sprite.visible = !showUnifiedSeatedRow;

    // Animated Stern Water Wake V-Foam (fixed at boat-local stern x = -1.55, rotates with boat!)
    if (this.boatWakeMesh) {
      this.boatWakeMesh.visible = allowBoat && isRowingNow;
      if (this.boatWakeMesh.visible) {
        this.boatWakeMesh.position.set(-1.55, -0.02, 0.0);
        this.boatWakeMesh.scale.set(0.88 + Math.abs(strokePulse) * 0.24, 1, 0.92 + Math.abs(strokePulse) * 0.16);
        this.boatWakeMesh.material.opacity = 0.55 + Math.abs(strokePulse) * 0.30;
      }
    }

    this.boatLanternGlow.position.x = 0.95;
    this.boatLanternGlow.material.opacity = envState?.phaseName === 'night' ? 0.36 : 0.14;
    if (this.inBoat && !this.boatTransition) {
      this.y = 0.25 + boatBob;
    }

    // 2. CASTING
    if (this.state === FISHING_STATES.CASTING) {
      if (this.castCharging) {
        // Allow live 360° keyboard re-aiming while charging cast!
        let kx = 0;
        let kz = 0;
        if (this.keys['KeyW'] || this.keys['ArrowUp']) kz -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) kz += 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) kx -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) kx += 1;
        if (kx !== 0 || kz !== 0) {
          const kl = Math.hypot(kx, kz);
          this.castDirX = kx / kl;
          this.castDirZ = kz / kl;
          this.castNearZone = false;
          if (Math.abs(kx) >= Math.abs(kz)) this.facing = kx < 0 ? 'left' : 'right';
          else this.facing = kz < 0 ? 'up' : 'down';
        }

        this.castPower += this.castPowerDir * dt * 1.28;
        if (this.castPower >= 1.0) { this.castPower = 1.0; this.castPowerDir = -1; }
        else if (this.castPower <= 0.08) { this.castPower = 0.08; this.castPowerDir = 1; }

        if (this.aimReticleMesh) {
          const aimPt = this.computeCastTarget(upgrades, trophyBuffs);
          this.aimReticleMesh.visible = true;
          this.aimReticleMesh.position.set(aimPt.x, 0.22, aimPt.z);
          const pulse = 0.92 + Math.sin(elapsedTime * 7.5) * 0.10;
          this.aimReticleMesh.scale.set(pulse, 1, pulse);
        }
      } else if (this.bobber.active && !this.bobber.inWater) {
        if (this.aimReticleMesh) this.aimReticleMesh.visible = false;
        this.castAnimTime += dt;
        this.bobber.flightT += dt * 2.25;
        const ft = Math.min(1, this.bobber.flightT);
        this.bobber.x = this.bobber.startX + (this.bobber.targetX - this.bobber.startX) * ft;
        this.bobber.z = this.bobber.startZ + (this.bobber.targetZ - this.bobber.startZ) * ft;
        this.bobber.y = (1 - ft) * (this.y + 1.0) + ft * 0.20 + Math.sin(ft * Math.PI) * 2.35;

        this.bobberSprite.position.set(this.bobber.x, this.bobber.y, this.bobber.z);
        this.updateFishingLine(this.bobber.x, this.bobber.y + 0.1, this.bobber.z, false);

        if (ft >= 1) {
          this.bobber.inWater = true;
          if (this.bobberSubmergedTex && this.bobberMat.map !== this.bobberSubmergedTex) {
            this.bobberMat.map = this.bobberSubmergedTex;
            this.bobberMat.needsUpdate = true;
          }
          this.bobber.hotspotHit = this.lake.findHotspotAt(this.bobber.x, this.bobber.z);
          this.state = FISHING_STATES.NIBBLING;
          this.nibbleStage = 'WAITING';

          const rainBite = envState?.isRaining ? 0.25 : 0;
          const hsSpeed = this.bobber.hotspotHit ? 2.0 : 1.0;
          const speedBoost = (1 + (trophyBuffs?.biteSpeed || 0) + rainBite) * hsSpeed;

          // Base starter wait: 4.5–7.0s (Worm T1), scaling smoothly down to ~1.9–3.0s on T5 Star-Bait!
          this.waitTimer = Math.max(0.85, (4.5 + Math.random() * 2.5) / speedBoost);
          this.nextRippleTimer = 0.75;
          this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, 1.25, 11);
          this.sfx.playSplash(false);

          if (this.bobber.hotspotHit && this.onToast) {
            this.onToast(
              this.bobber.hotspotHit.type === 'treasure'
                ? t('toast_bullseye_treasure')
                : t('toast_bullseye_frenzy')
            );
          }
        }
      }
    }

    // 3. NIBBLING & BITE -> SEAMLESS AUTOMATIC TRANSITION INTO MINIGAME!
    if (this.state === FISHING_STATES.NIBBLING) {
      const bobWave = Math.sin(elapsedTime * 4.5) * 0.04;
      let dip = 0;

      if (this.nibbleStage === 'WAITING') {
        this.waitTimer -= dt;
        this.nextRippleTimer -= dt;
        if (this.nextRippleTimer <= 0 && this.waitTimer > 0.25) {
          this.nextRippleTimer = 0.55 + Math.random() * 0.35;
          this.particles.spawnRipple(this.bobber.x, this.bobber.z, 0.95);
          this.sfx.playNibble();
          dip = -0.09;
        }
        if (this.waitTimer <= 0) {
          const hs = this.lake.findHotspotAt(this.bobber.x, this.bobber.z) || this.bobber.hotspotHit;
          const rareSightTier = this.lake.getNearbyRareFishBoost(this.bobber.x, this.bobber.z);
          this.pendingCatch = this.lake.rollCatch({
            depthZone: this.bobber.depthZone,
            upgrades,
            selectedBaitId,
            trophyBuffs,
            isAutoFisher: false,
            hotspotType: hs ? hs.type : null,
            rareSightTier,
            isNight: envState?.phaseName === 'night',
            isRaining: Boolean(envState?.isRaining),
          });
          this.nibbleStage = 'BITE_ACTIVE';
          this.biteWindowTimer = 0.48; // Brief dramatic ! HIT! flash, then opens the Tension Bar Minigame automatically!
          const isHigh = this.pendingCatch && this.pendingCatch.rarityIndex >= 5;
          this.sfx.playBite(isHigh);
          this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, isHigh ? 1.75 : 1.30, 12);
        }
      } else if (this.nibbleStage === 'BITE_ACTIVE') {
        dip = -0.16 + Math.sin(elapsedTime * 24) * 0.06;
        this.biteWindowTimer -= dt;
        if (this.biteWindowTimer <= 0 && this.pendingCatch) {
          this.enterFightingState(upgrades, trophyBuffs, false);
        }
      }

      if (this.bobber.active) {
        this.bobber.y = 0.20 + bobWave + dip;
        this.bobberSprite.position.set(this.bobber.x, this.bobber.y, this.bobber.z);
        this.updateFishingLine(this.bobber.x, this.bobber.y + 0.08, this.bobber.z, this.nibbleStage === 'BITE_ACTIVE');
      }
    }

    // 4. FIGHTING (High-Skill 4-Color LCD Duel: Patterns, Sweet-Spot Combo, Telegraphed Thrash & Bonus Star!)
    if (this.state === FISHING_STATES.FIGHTING && this.pendingCatch) {
      this.fightAnimTime += dt;
      const reelLvl = upgrades.reelStrength || 1;
      const pullBonus = 1 + (reelLvl - 1) * 0.11 + (trophyBuffs.reelPower || 0);
      const baseDiff = this.pendingCatch.difficulty ?? 0.35;

      // 4a. Telegraphed Thrash State Machine (Normal -> 0.55s Warning -> Thrash -> Counter-Pull!)
      if (this.reel.thrashing) {
        this.reel.thrashTimer -= dt;
        if (this.reel.thrashTimer <= 0) {
          this.reel.thrashing = false;
          this.reel.thrashWarn = false;
          this.reel.counterWindow = 1.1; // Reward clean release with brief counter-pull boost!
          this.reel.nextThrashCooldown = Math.max(2.0, 3.6 - baseDiff * 1.1) + Math.random() * 1.3;
        }
      } else if (this.reel.thrashWarn) {
        this.reel.thrashTimer -= dt;
        if (this.reel.thrashTimer <= 0) {
          this.reel.thrashWarn = false;
          this.reel.thrashing = true;
          this.reel.thrashTimer = 0.95 + Math.min(0.65, baseDiff * 0.55);
          this.sfx.playThrashWarn();
        }
      } else {
        this.reel.nextThrashCooldown -= dt;
        if (this.reel.nextThrashCooldown <= 0) {
          this.reel.thrashWarn = true;
          this.reel.thrashTimer = 0.55;
        }
      }

      if (this.reel.counterWindow > 0) {
        this.reel.counterWindow = Math.max(0, this.reel.counterWindow - dt);
      }

      // 4b. Snappy Capture Bar Physics with Elastic Edge Bounce
      const accel = this.holdingAction ? 3.15 : -2.85;
      this.reel.barVel += accel * dt;
      this.reel.barVel *= Math.pow(0.06, dt);
      this.reel.barPos += this.reel.barVel * dt;

      const maxBarPos = 1 - this.reel.barWidth;
      if (this.reel.barPos < 0) {
        this.reel.barPos = 0;
        this.reel.barVel = Math.abs(this.reel.barVel) * 0.36;
      } else if (this.reel.barPos > maxBarPos) {
        this.reel.barPos = maxBarPos;
        this.reel.barVel = -Math.abs(this.reel.barVel) * 0.36;
      }

      // 4c. Personality-Driven Fish AI (Smooth / Dart / Bouncer / Boss)
      const fishSlowMult = Math.max(0.58, 1 - (trophyBuffs?.fishSlow || 0));
      const diff = baseDiff * (this.reel.thrashing ? 1.48 : 1.0) * fishSlowMult;
      const pattern = this.reel.pattern || 'smooth';

      this.reel.fishRetargetTimer -= dt;
      if (this.reel.fishRetargetTimer <= 0) {
        if (pattern === 'boss') {
          this.reel.fishRetargetTimer = Math.max(0.18, 0.58 - diff * 0.28) + Math.random() * 0.22;
          const jumpFar = Math.random() < 0.65;
          this.reel.fishTarget = jumpFar
            ? (this.reel.fishPos < 0.5 ? 0.62 + Math.random() * 0.33 : 0.05 + Math.random() * 0.33)
            : 0.08 + Math.random() * 0.84;
        } else if (pattern === 'bouncer') {
          this.reel.fishRetargetTimer = Math.max(0.24, 0.72 - diff * 0.32) + Math.random() * 0.25;
          const dirSign = this.reel.fishPos < 0.5 ? 1 : -1;
          const step = (0.28 + Math.random() * 0.42) * dirSign;
          this.reel.fishTarget = Math.max(0.06, Math.min(0.94, this.reel.fishPos + step));
        } else if (pattern === 'dart') {
          const isSprint = Math.random() < 0.45;
          this.reel.fishRetargetTimer = isSprint
            ? 0.30 + Math.random() * 0.18
            : 0.75 + Math.random() * 0.35;
          const span = Math.min(0.88, 0.42 + diff * 0.48);
          this.reel.fishTarget = 0.06 + Math.random() * span;
        } else {
          this.reel.fishRetargetTimer = Math.max(0.35, 0.96 - diff * 0.40) + Math.random() * 0.38;
          const span = Math.min(0.84, 0.38 + diff * 0.44);
          this.reel.fishTarget = 0.08 + Math.random() * span;
        }
      }

      const springMult =
        pattern === 'boss' ? 4.4 :
        pattern === 'bouncer' ? 3.7 :
        pattern === 'dart' ? 3.2 : 2.5;
      const fishSpring = (this.reel.fishTarget - this.reel.fishPos) * (springMult + diff * 3.7) * fishSlowMult;
      this.reel.fishVel += fishSpring * dt;
      this.reel.fishVel *= Math.pow(pattern === 'boss' ? 0.13 : 0.17, dt);
      this.reel.fishPos = Math.max(0.04, Math.min(0.96, this.reel.fishPos + this.reel.fishVel * dt));

      // 4d. Capture Zone + Precision Center Sweet-Spot Combo
      const barCenter = this.reel.barPos + this.reel.barWidth * 0.5;
      const distFromCenter = Math.abs(this.reel.fishPos - barCenter);
      const inZone =
        this.reel.fishPos >= this.reel.barPos - 0.025 &&
        this.reel.fishPos <= this.reel.barPos + this.reel.barWidth + 0.025;
      const inSweetSpot = inZone && !this.reel.thrashing && distFromCenter <= this.reel.barWidth * 0.27;
      this.reel.inSweetSpot = inSweetSpot;

      if (inSweetSpot) {
        this.reel.sweetSpotStreak = Math.min(3.5, (this.reel.sweetSpotStreak || 0) + dt);
      } else {
        this.reel.sweetSpotStreak = Math.max(0, (this.reel.sweetSpotStreak || 0) - dt * 1.4);
      }
      this.reel.comboMult =
        this.reel.sweetSpotStreak >= 2.2 ? 1.65 :
        this.reel.sweetSpotStreak >= 0.9 ? 1.3 : 1.0;

      // 4e. Optional Bonus LCD Star Target (Skill Risk-Reward!)
      if (!this.reel.starClaimed) {
        if (this.reel.starActive) {
          this.reel.starTimer -= dt;
          const starInBar =
            this.reel.starPos >= this.reel.barPos - 0.02 &&
            this.reel.starPos <= this.reel.barPos + this.reel.barWidth + 0.02;
          if (starInBar && !this.reel.thrashing) {
            this.reel.starProgress = Math.min(1, this.reel.starProgress + dt * 1.45);
            if (this.reel.starProgress >= 1) {
              this.reel.starActive = false;
              this.reel.starClaimed = true;
              this.reel.progress = Math.min(0.98, this.reel.progress + 0.20);
              this.sfx.playCoin();
            }
          } else {
            this.reel.starProgress = Math.max(0, this.reel.starProgress - dt * 0.4);
          }
          if (this.reel.starTimer <= 0) {
            this.reel.starActive = false;
          }
        } else {
          this.reel.starCooldown -= dt;
          if (this.reel.starCooldown <= 0) {
            this.reel.starActive = true;
            this.reel.starPos = this.reel.fishPos < 0.5 ? 0.68 + Math.random() * 0.22 : 0.10 + Math.random() * 0.22;
            this.reel.starProgress = 0;
            this.reel.starTimer = 4.2;
          }
        }
      }

      // 4f. Progress & Line Tension Resolution
      const lineStrength = Math.min(0.85, trophyBuffs?.lineStrength || 0);
      const counterBoost = this.reel.counterWindow > 0 ? 1.35 : 1.0;
      const fillRate = (0.35 / this.pendingCatch.fightTime) * pullBonus * this.reel.comboMult * counterBoost;
      const drainRate = Math.max(0.07, (0.16 + baseDiff * 0.07 - (reelLvl - 1) * 0.012) * (1 - lineStrength * 0.45));

      if (this.reel.thrashing) {
        if (this.holdingAction) {
          this.reel.tension = Math.min(1, (this.reel.tension || 0) + dt * 1.0);
          this.reel.progress -= Math.max(0.08, (0.27 - (reelLvl - 1) * 0.016) * (1 - lineStrength * 0.55)) * dt;
        } else {
          this.reel.tension = Math.max(0, (this.reel.tension || 0) - dt * 0.9);
          this.reel.progress += 0.06 * dt;
        }
      } else {
        this.reel.tension = Math.max(0, (this.reel.tension || 0) - dt * 0.7);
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
        const rIdx = this.pendingCatch.rarityIndex || 0;
        const isRareCatch = rIdx >= 3;
        const baseH = rIdx >= 5 ? 1.25 : 0.92;
        const aspect = cSpr.width / Math.max(1, cSpr.height);
        this.caughtSprite.scale.set(Math.min(2.4, baseH * aspect), baseH, 1);
        this.caughtSprite.visible = true;

        this.triumphRarityIdx = rIdx;
        this.triumphColor = this.pendingCatch.rarityColor || '#74f7ff';
        this.triumphSparkleAcc = 0;
        if (isRareCatch && this.catalog?.custom?.fishAura?.texture) {
          this.caughtAuraMat.map = this.catalog.custom.fishAura.texture;
          this.caughtAuraMat.color.set(this.triumphColor);
          this.caughtAuraMat.needsUpdate = true;
          this.caughtAuraSprite.visible = true;
        } else {
          this.caughtAuraSprite.visible = false;
        }

        this.particles.spawnSplashSequence(this.bobber.x, this.bobber.z, 1.6, 12);
        this.sfx.playSplash(true);
      } else if (this.reel.progress <= 0) {
        if (this.onToast) {
          this.onToast(
            this.reel.thrashing
              ? t('toast_line_snapped')
              : t('toast_fish_escaped', { r: tRarity(this.pendingCatch.rarityId, this.pendingCatch.rarityName) })
          );
        }
        this.sfx.playEscape();
        if (this.onCatchFailed) this.onCatchFailed('escaped');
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
      const pendingRIdx = this.pendingCatch.rarityIndex || 0;
      if (pendingRIdx >= 3) {
        if (this.caughtAuraSprite.visible) {
          const s = pendingRIdx >= 5 ? 2.4 : 1.85;
          this.caughtAuraSprite.scale.set(s, s * 0.85, 1);
          this.caughtAuraSprite.position.set(fx, fy, fz - 0.01);
        }
        this.triumphSparkleAcc -= dt;
        if (this.triumphSparkleAcc <= 0 && this.particles) {
          this.triumphSparkleAcc = pendingRIdx >= 5 ? 0.045 : 0.085;
          this.particles.spawnWaterGlint(
            fx + (Math.random() - 0.5) * 0.65,
            fy + (Math.random() - 0.5) * 0.5,
            fz + 0.05,
            this.triumphColor,
            pendingRIdx >= 5 ? 0.44 : 0.32
          );
        }
      }

      if (t >= 1) {
        const landed = this.pendingCatch;
        const landedRIdx = landed.rarityIndex || 0;
        const isRareLanded = landedRIdx >= 3;
        this.pendingCatch = null;
        this.bobber.active = false;
        this.bobber.inWater = false;
        this.state = FISHING_STATES.IDLE;
        this.triumphTimer = isRareLanded ? 2.2 : 1.55;

        this.starburstSprite.position.set(this.x, this.y + 2.12, this.z + 0.02);
        this.starburstSprite.visible = landedRIdx >= 1;
        this.caughtSprite.position.set(this.x, this.y + 2.15, this.z + 0.05);
        if (this.caughtAuraSprite.visible) {
          this.caughtAuraSprite.position.set(this.x, this.y + 2.15, this.z + 0.04);
        }

        if (isRareLanded) {
          this.particles.spawnLootSparkles(this.x, this.y + 1.9, this.z, landedRIdx >= 6 ? 12 : 8, landedRIdx >= 6);
        }
        this.sfx.playCatch(landedRIdx >= 6 ? 5 : 2);
        if (landed) {
          landed._perfectHook = Boolean(this.lastPerfectHook);
          landed._sweetCombo = (this.reel.sweetSpotStreak || 0) >= 0.9 || Boolean(this.reel.starClaimed);
        }
        if (this.onCatchComplete) this.onCatchComplete(landed);
      }
    }

    // 6. CRISP STARDEW-STYLE PIXEL ANIMATION + SEATED-IN-BOAT / STAND-TO-CAST TRANSITION!
    this.group.position.set(this.x, this.y, this.z);
    this.sprite.renderOrder = 100 + Math.round((this.z + 20) * 10) + 4;

    const smooth = this.catalog?.smoothPlayer;
    const isFishingPose =
      this.state === FISHING_STATES.CASTING ||
      this.state === FISHING_STATES.NIBBLING ||
      this.state === FISHING_STATES.FIGHTING ||
      this.state === FISHING_STATES.REELING;

    // Smoothly stand up when casting/fishing/triumph in boat, and sit back down inside the hull when sailing/idle!
    const wantStandInBoat = isFishingPose || this.triumphTimer > 0;
    if (this.inBoat && !this.boatTransition) {
      const targetStand = wantStandInBoat ? 1.0 : 0.0;
      this.boatStandLerp += (targetStand - this.boatStandLerp) * Math.min(1, dt * 11.0);
    } else {
      this.boatStandLerp = 1.0;
    }

    // Seated on center bench (-0.12, using true bent-knee seated sprite!) -> stands up (-0.04) when casting/fishing!
    let yOffset = (this.inBoat && !this.boatTransition)
      ? (-0.12 * (1 - this.boatStandLerp) + -0.04 * this.boatStandLerp)
      : 0.0;

    let activeFishingFrameIdx = 0;

    if (smooth?.isSmoothLPC) {
      let chosenSpr = null;
      const dir = this.facing || 'right';

      if (this.triumphTimer > 0 && this.state === FISHING_STATES.IDLE && smooth.triumph.length > 0) {
        const idx = Math.floor(elapsedTime * 2.5) % smooth.triumph.length;
        chosenSpr = smooth.triumph[idx];
        yOffset += Math.abs(Math.sin(elapsedTime * 3.6)) * 0.06;
        this.caughtSprite.position.set(this.x, this.y + 2.28 + yOffset, this.z + 0.05);
        this.starburstSprite.position.set(this.x, this.y + 2.25 + yOffset, this.z + 0.02);
      } else if (this.state === FISHING_STATES.CASTING && smooth.cast) {
        // Two-handed LPC thrust stance with front hands extended gripping the rod!
        const cSeq = smooth.cast[dir] || smooth.cast.right;
        if (this.castCharging) {
          activeFishingFrameIdx = this.castPower > 0.5 ? 4 : 3;
        } else {
          activeFishingFrameIdx = Math.min(6, 5 + Math.floor(this.castAnimTime * 8.0));
        }
        chosenSpr = cSeq[Math.min(cSeq.length - 1, activeFishingFrameIdx)];
      } else if (this.state === FISHING_STATES.NIBBLING && smooth.reel) {
        // Real LPC Thrust Two-Handed Braced Fishing Hold (gentle breathing 3<->4, sharp brace 2 on bite!)
        const rSeq = smooth.reel[dir] || smooth.reel.right;
        activeFishingFrameIdx = this.nibbleStage === 'BITE_ACTIVE' ? 2 : (Math.sin(elapsedTime * 2.1) > 0.25 ? 4 : 3);
        chosenSpr = rSeq[Math.min(rSeq.length - 1, activeFishingFrameIdx)];
      } else if ((this.state === FISHING_STATES.FIGHTING || this.state === FISHING_STATES.REELING) && smooth.reel) {
        // Energetic Two-Handed Pulling & Bracing Cycle (thrust frames 2..6!)
        const rSeq = smooth.reel[dir] || smooth.reel.right;
        const fightCycle = [2, 3, 4, 5, 6, 5, 4, 3];
        const pullFps = this.reel.thrashing ? 11.0 : (this.holdingAction ? 8.5 : 5.5);
        activeFishingFrameIdx = fightCycle[Math.floor(this.fightAnimTime * pullFps) % fightCycle.length];
        chosenSpr = rSeq[Math.min(rSeq.length - 1, activeFishingFrameIdx)];
      } else if (isFishingPose) {
        const idleSeq = smooth.idle[dir] || smooth.idle.right;
        chosenSpr = idleSeq[0];
      } else if (this.inBoat && !this.boatTransition && !wantStandInBoat && smooth.seated) {
        // Unified 4-frame full-body seated rowing animation (head, shoulders, coat, and both real arms!)
        const sSeq = smooth.seated[dir] || smooth.seated.right;
        if (isRowingNow) {
          const normPhase = (((this.oarPhase / (Math.PI * 2)) % 1) + 1) % 1;
          const rowFrame = Math.floor(normPhase * sSeq.length) % sSeq.length;
          chosenSpr = sSeq[rowFrame];
          const lean = Math.sin(this.oarPhase) * 0.05;
          this.group.position.x = this.x + Math.cos(this.boatAngle) * lean;
          this.group.position.z = this.z - Math.sin(this.boatAngle) * lean;
        } else {
          // Resting seated frame (frame 3 = neutral seated posture with hands poised)
          chosenSpr = sSeq[Math.min(sSeq.length - 1, 3)];
        }
      } else if (this.state === FISHING_STATES.WALKING && !this.inBoat) {
        const strip = (this.isSprinting ? smooth.run : smooth.walk)[dir] || smooth.walk.right;
        const frameIdx = Math.floor(this.walkPhase * 4.0) % strip.length;
        chosenSpr = strip[frameIdx];
      } else {
        // Crisp standing Idle (or seated boat idle!)
        const idleSeq = smooth.idle[dir] || smooth.idle.right;
        const idleIdx = idleSeq.length > 1 ? (Math.sin(elapsedTime * 0.75) > 0.72 ? 1 : 0) : 0;
        chosenSpr = idleSeq[idleIdx];
      }

      if (chosenSpr) {
        this.applyPlayerFrame(chosenSpr, { scaleXMult: 1.0, scaleYMult: 1.0, yOffset });
      }
    } else if (pAnims) {
      let chosenSpr = null;
      if (this.triumphTimer > 0 && this.state === FISHING_STATES.IDLE && pAnims.triumphPoses.length > 0) {
        const idx = Math.floor(elapsedTime * 6) % pAnims.triumphPoses.length;
        chosenSpr = pAnims.triumphPoses[idx];
        this.caughtSprite.position.set(this.x, this.y + 2.15, this.z + 0.05);
        this.starburstSprite.position.set(this.x, this.y + 2.12, this.z + 0.02);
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
      if (chosenSpr) this.applyPlayerFrame(chosenSpr, { scaleXMult: 1.0, scaleYMult: 1.0, yOffset });
    }

    // Update Dynamic Equipped Fishing Rod + Gripping Hand Overlay!
    if (this.heldRodSprite) {
      if (isFishingPose) {
        const dir = this.facing || 'right';
        let mode = 'wait';
        let phase = elapsedTime * 2.2;
        let bend = 0.2;
        if (this.state === FISHING_STATES.CASTING) {
          mode = this.castCharging ? 'charge' : 'release';
          phase = this.castCharging ? this.castPower : Math.min(1, this.castAnimTime * 3.5);
        } else if (this.state === FISHING_STATES.NIBBLING) {
          mode = this.nibbleStage === 'BITE_ACTIVE' ? 'bite' : 'wait';
        } else if (this.state === FISHING_STATES.FIGHTING || this.state === FISHING_STATES.REELING) {
          mode = 'fight';
          phase = this.fightAnimTime * 7.5;
          bend = this.holdingAction ? 0.95 : 0.45;
        }
        this.drawDynamicHeldRod(this.currentEquippedRodId, dir, mode, phase, bend, Boolean(this.reel.thrashing), yOffset, activeFishingFrameIdx);
        this.heldRodSprite.visible = true;
        this.heldRodSprite.position.set(0, yOffset, 0);
        // Rod stays cleanly in front of fisherman's hands (except when facing UP)
        this.heldRodSprite.renderOrder = this.sprite.renderOrder + (dir === 'up' ? -1 : 1);
        // Sync fishing line geometry AFTER _rodTipWorld is computed so line attaches PIXEL-PERFECTLY!
        this.syncFishingLineGeometry();
      } else {
        this.heldRodSprite.visible = false;
      }
    }

    // Sync Evening/Night Red-Orange Glow Bloom on Floating Bobber
    if (this.bobberGlowSprite) {
      const pName = gameContext?.envState?.phaseName || 'day';
      const showGlow = this.bobberSprite.visible && this.bobber.inWater && (pName === 'night' || pName === 'sunset' || pName === 'dawn');
      this.bobberGlowSprite.visible = showGlow;
      if (showGlow) {
        this.bobberGlowSprite.position.set(
          this.bobberSprite.position.x,
          this.bobberSprite.position.y + 0.04,
          this.bobberSprite.position.z
        );
        const baseOp = pName === 'night' ? 0.78 : 0.48;
        this.bobberGlowMat.opacity = baseOp + Math.sin(elapsedTime * 5.0) * 0.10;
      }
    }
  }
}
