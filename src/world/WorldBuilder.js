import * as THREE from 'three';
import { canvasToPixelTexture, quantizeSpriteToPPU } from '../gfx/SpriteAtlasSlicer.js';
import { SheetAssetCatalog } from '../gfx/SheetAssetCatalog.js';
import {
  buildCabinInteriorScene,
  CABIN_PROXIMITY_GLOW_SPECS,
  build3DAquariumFish,
  makeAquariumShadowTexture,
  cabinPxToX,
  cabinPyToZ,
  cabinPwToW,
  cabinPhToD,
} from './CabinInteriorBuilder.js';
import { t } from '../i18n.js';

// Camera pitch foreshortening factor (camera at y=24, z=+20 -> sin(50.19°) = 0.76822)
// Dividing flat XZ plane depth by CAM_SIN_PITCH gives exact 1:1 square pixels matching camera-facing sprites!
const CAM_SIN_PITCH = 24.0 / Math.hypot(24.0, 20.0);
const UNIFIED_PPU = 36;

// Strict 9-Layer Render Pipeline (Stage 1):
// 1. Water bed & underwater fish (0..12)
// 2. Water surface: caustics, pier shadow, bubbles, foam, ripples, floating props (14..27)
// 3. Cached ground decals strictly below shadows (30..31)
// 4. Boat wake/shadow, pier deck, boat hull & colored #162630 shadows (32..39)
// 5. Y-sorted game objects (100..400 -> 100 + Math.round((z + 20) * 10))
// 6. World-lit particles (405..410)
// 7. Smooth lighting, Golden Hour color grade, additive glows, God Rays & soft vignette (415..426)
// 8. Emissive particles, world icons, border fog & rain (430..470)
// 9. DOM HTML/CSS UI strictly above WebGL canvas (immune to scene lighting/vignette)
export const RENDER_LAYERS = {
  TERRAIN_AND_WATER_BASE: 0,
  SUBMERGED_PROPS: 7,
  FISH_BED_SHADOWS: 8,
  WATER_FX_SURFACE: 14,
  PIER_WATER_SHADOW: 18,
  UNDERWATER_BUBBLES: 19,
  WATER_FOAM: 20,
  WATER_FLOATING_PROPS: 22,
  WATER_GLINTS: 25,
  GROUND_DECALS: 30,
  PIER_DECK: 34,
  FOREST_CANOPY_SHADOW: 36,
  CONTACT_SHADOWS: 38,
  PLAYER_SHADOW: 39,
  YSORT_BASE: 100,
  LIGHTING_MULTIPLY: 415,
  COLOR_GRADE_OVERLAY: 418,
  GLOW_PORTAL_BASE: 420,
  GLOW_PORTAL_CORE: 421,
  GLOW_LANTERNS: 422,
  GOD_RAYS: 425,
  PARTICLES_EMISSIVE: 430,
  BORDER_FOG: 460,
  VIGNETTE: 465,
};

// =============================================================================
// CRISP 40x24 PIXEL-ART TILE GRID (32x32 px per tile, 1 tile = 1.0 world unit)
// World X: -20 .. +20 (tx = 0..39) | World Z: -12 .. +12 (tz = 0..23)
// =============================================================================
export const MAP_COLS = 40;
export const MAP_ROWS = 24;
export const TILE_PX = 32;
export const MAP_MIN_X = -20;
export const MAP_MIN_Z = -12;

// Deterministic shoreline column tx for each tile row tz = 0..23
// Flat vertical bank at tx = 22 (wx = +2.0) across rows 10..15 so the Wooden Pier anchors cleanly!
const SHORE_COL_BY_ROW = [
  26, 25, 24, 24, 23, 23, 22, 22,
  22, 22, 22, 22, 22, 22, 22, 22,
  22, 21, 21, 21, 21, 22, 22, 23,
];

export function getShoreTileX(tz) {
  const row = Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(tz)));
  return SHORE_COL_BY_ROW[row];
}

// Smoothly aligned to the exact 32x32 tile shoreline edge (land is x < getShoreX(z), pond is x > getShoreX(z))
export function getShoreX(z) {
  const tz = Math.max(0, Math.min(MAP_ROWS - 1, Math.floor(z - MAP_MIN_Z)));
  return MAP_MIN_X + SHORE_COL_BY_ROW[tz];
}

export const DOCK_BOUNDS = {
  minX: 1.65,
  maxX: 7.25,
  minZ: 0.45,
  maxZ: 1.48,
  deckY: 0.30,
};

// Cozy Top-Right Water Island (3x3 tiles: x = 9.0..12.0, z = -7.0..-4.0) hosting the Biome Auto-Rod!
export const AUTO_ISLAND = {
  minTx: 29,
  maxTx: 31,
  minTz: 5,
  maxTz: 7,
  minX: 9.0,
  maxX: 12.0,
  minZ: -7.0,
  maxZ: -4.0,
  centerX: 10.5,
  centerZ: -5.5,
};

export function isAutoIslandTile(tx, tz) {
  return (
    tx >= AUTO_ISLAND.minTx &&
    tx <= AUTO_ISLAND.maxTx &&
    tz >= AUTO_ISLAND.minTz &&
    tz <= AUTO_ISLAND.maxTz
  );
}

export function getLandmarksForBiome(biomeId) {
  const base = {
    portal: {
      x: -8.5, z: -4.6,
      standX: -8.5, standZ: -2.2,
      interactRadius: 2.9,
      promptHeight: 4.5,
      label: t('lm_portal'),
    },
    shop: {
      x: -1.5, z: -5.2,
      standX: -1.5, standZ: -3.2,
      interactRadius: 2.7,
      promptHeight: 4.8,
      label: t('lm_shop'),
    },
    chest: {
      x: 0.35, z: -3.57,
      standX: 0.35, standZ: -2.45,
      interactRadius: 2.3,
      promptHeight: 1.65,
      label: t('lm_chest'),
    },
    fisherman: {
      x: -3.35, z: -3.25,
      standX: -3.35, standZ: -2.05,
      interactRadius: 2.45,
      promptHeight: 2.35,
      label: t('lm_fisherman'),
    },
    pier_sign: {
      x: 4.45, z: 0.30,
      standX: 4.45, standZ: 0.95,
      interactRadius: 1.75,
      promptHeight: 1.25,
      label: t('lm_pier_sign'),
    },
  };
  // Keep identical clean landmark layout across all 6 biomes!
  return base;
}

export const LANDMARKS = getLandmarksForBiome('peninsula');

export function getCabinLandmarks() {
  return {
    cabin_tv: {
      x: -3.30, z: -3.40,
      standX: -3.30, standZ: -2.00,
      interactRadius: 2.40,
      promptHeight: 1.8,
      label: t('lm_cabin_tv'),
    },
    cabin_leaderboard: {
      x: -5.85, z: -1.75,
      standX: -4.40, standZ: -1.65,
      interactRadius: 2.35,
      promptHeight: 2.3,
      label: t('lm_cabin_leaderboard'),
    },
    cabin_rods: {
      x: -5.35, z: 1.95,
      standX: -3.55, standZ: 2.05,
      interactRadius: 2.85,
      promptHeight: 2.0,
      label: t('lm_cabin_rods'),
    },
    cabin_clock: {
      x: 0.08, z: -4.60,
      standX: 0.08, standZ: -1.80,
      interactRadius: 2.3,
      promptHeight: 2.5,
      label: t('lm_cabin_clock'),
    },
    cabin_chest: {
      x: 0.08, z: -3.20,
      standX: 0.08, standZ: -1.95,
      interactRadius: 2.3,
      promptHeight: 1.65,
      label: t('lm_cabin_chest'),
    },
    cabin_window: {
      x: 2.21, z: -4.25,
      standX: 2.21, standZ: -2.20,
      interactRadius: 2.3,
      promptHeight: 2.4,
      label: t('lm_cabin_window'),
    },
    cabin_aquarium: {
      x: 4.36, z: -3.75,
      standX: 4.36, standZ: -2.10,
      interactRadius: 2.65,
      promptHeight: 2.2,
      label: t('lm_cabin_aquarium'),
    },
    cabin_workbench: {
      x: 5.74, z: -0.85,
      standX: 4.25, standZ: -0.85,
      interactRadius: 2.5,
      promptHeight: 2.2,
      label: t('lm_cabin_workbench'),
    },
    cabin_bestiary: {
      x: 5.82, z: 3.80,
      standX: 3.95, standZ: 3.80,
      interactRadius: 2.6,
      promptHeight: 2.2,
      label: t('lm_cabin_bestiary'),
    },
    cabin_exit: {
      x: 0.0, z: 6.15,
      standX: 0.0, standZ: 5.20,
      interactRadius: 2.2,
      promptHeight: 1.5,
      label: t('lm_cabin_exit'),
    },
  };
}

function hash2D(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function rgbStr(rgb) {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function tintRgb(rgb, tr, tg, tb) {
  return [
    Math.min(255, Math.max(0, Math.round(rgb[0] * tr))),
    Math.min(255, Math.max(0, Math.round(rgb[1] * tg))),
    Math.min(255, Math.max(0, Math.round(rgb[2] * tb))),
  ];
}

export class WorldBuilder {
  constructor(scene, catalog) {
    this.scene = scene;
    this.catalog = catalog;
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.colliders = [];
    this.occupiedFootprints = [];
    this.crateSpriteMat = null;
    this.crateSpriteObj = null;
    this.chestIsOpen = false;
    this.chestIsUnlocked = false;
    this.chestAlertSprite = null;
    this.pierSignAlertSprite = null;
    this.crossroadsAlertSprite = null;
    this.boatIsUnlocked = false;
    this.boatSignGroup = null;
    this.boatArrowSprite = null;
    this.vortexSpriteMat = null;
    this.waterFoamMesh = null;
    this.waterFoamFrames = [];
    this.kelpEntries = [];
    this.shopkeeperEntry = null;
    this.borderFogMeshes = [];
    this.atmosphereMat = null;
    this.colorGradeMat = null;
    this.sunbeamShaderMat = null;
    this.vignetteMat = null;
    this.waterFxShaderMat = null;
    this.forestShadowMesh = null;
    this.lamppostEntries = [];
    this.nightLightEntries = [];
    this.portalGlowEntries = [];
    this.shadowEntries = [];
    this.swayEntries = [];
    this._smoothGlowCache = {};
    this.ambientTimer = 0;
    this.bubbleTimer = 0;
    this.portalMoteTimer = 0;
    this.rainSpawnAcc = 0;
    this.fireflyTimer = 0;
    this.currentBiome = null;
    this.isInterior = false;
    this.cabinWindowSkyMat = null;
    this.cabinWindowShaderMat = null;
    this.cabinTvShaderMat = null;
    this.cabinAquariumWaterMat = null;
    this.cabinAquariumGlassMat = null;
    this.cabinAquariumGlowMat = null;
    this.cabinTvGlowMat = null;
    this.cabinFireGlowMat = null;
    this.cabinLanternGlows = [];
    this.cabinProximityGlow = null;
    this.cabinAquariumSwimmers = [];
    this.cabinAquariumBubbles = [];
    this.cabinAquariumGroup = null;
    this._cabinMoteTimer = 0;
  }

  setCatalog(catalog) {
    this.catalog = catalog;
  }

  clearWorld() {
    // Properly dispose all per-scene geometries, materials, and owned CanvasTextures to prevent GPU memory leaks!
    const disposedGeos = new Set();
    const disposedMats = new Set();
    const disposedTex = new Set();
    const disposeMat = (mat) => {
      if (!mat || disposedMats.has(mat)) return;
      disposedMats.add(mat);
      if (mat.map && mat.map.userData?.disposeOnClear && !disposedTex.has(mat.map)) {
        disposedTex.add(mat.map);
        mat.map.dispose();
      }
      mat.dispose();
    };
    this.worldGroup.traverse((node) => {
      if (node.geometry && !disposedGeos.has(node.geometry)) {
        disposedGeos.add(node.geometry);
        node.geometry.dispose();
      }
      if (Array.isArray(node.material)) {
        node.material.forEach(disposeMat);
      } else if (node.material) {
        disposeMat(node.material);
      }
    });
    if (Array.isArray(this.waterFoamFrames)) {
      for (const tex of this.waterFoamFrames) {
        if (tex && !disposedTex.has(tex)) {
          disposedTex.add(tex);
          tex.dispose();
        }
      }
    }
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.colliders = [];
    this.occupiedFootprints = [];
    this.lamppostEntries = [];
    this.nightLightEntries = [];
    this.portalGlowEntries = [];
    this.shadowEntries = [];
    this.swayEntries = [];
    this.kelpEntries = [];
    this.shopkeeperEntry = null;
    this.borderFogMeshes = [];
    this.vortexSpriteMat = null;
    this.crateSpriteMat = null;
    this.crateSpriteObj = null;
    this.chestIsOpen = false;
    this.chestIsUnlocked = false;
    this.chestAlertSprite = null;
    this.pierSignAlertSprite = null;
    this.crossroadsAlertSprite = null;
    this.boatIsUnlocked = false;
    this.boatSignGroup = null;
    this.boatArrowSprite = null;
    this.waterFoamMesh = null;
    this.waterFoamFrames = [];
    this.forestShadowMesh = null;
    this.atmosphereMat = null;
    this.colorGradeMat = null;
    this.sunbeamShaderMat = null;
    this.vignetteMat = null;
    this.waterFxShaderMat = null;
    this.isInterior = false;
    this.cabinWindowSkyMat = null;
    this.cabinWindowShaderMat = null;
    this.cabinTvShaderMat = null;
    this.cabinAquariumWaterMat = null;
    this.cabinAquariumGlassMat = null;
    this.cabinAquariumGlowMat = null;
    this.cabinTvGlowMat = null;
    this.cabinFireGlowMat = null;
    this.cabinLanternGlows = [];
    this.cabinProximityGlow = null;
    this.cabinAquariumSwimmers = [];
    this.cabinAquariumBubbles = [];
    this.cabinAquariumGroup = null;
    this._cabinMoteTimer = 0;
  }

  setChestOpen(isOpen) {
    this.chestIsOpen = Boolean(isOpen);
    if (!this.chestIsUnlocked) return;
    const ex = this.catalog?.extra || {};
    const raw = this.chestIsOpen ? ex.chest_open : ex.chest_closed;
    const spr = raw ? quantizeSpriteToPPU(raw, 1.45, UNIFIED_PPU) : null;
    if (this.crateSpriteMat && spr) {
      this.crateSpriteMat.map = spr.texture;
      this.crateSpriteMat.needsUpdate = true;
    }
  }

  setChestUnlocked(unlocked) {
    this.chestIsUnlocked = Boolean(unlocked);
    const ex = this.catalog?.extra || {};
    if (this.crateSpriteMat && this.crateSpriteObj) {
      const targetH = this.chestIsUnlocked ? 1.45 : 1.12;
      const raw = this.chestIsUnlocked
        ? (this.chestIsOpen ? ex.chest_open : ex.chest_closed)
        : (this.getQuestionSignBoardSprite(ex.arrow_sign) || ex.arrow_sign || ex.fish_sign);
      if (raw) {
        const spr = quantizeSpriteToPPU(raw, targetH, UNIFIED_PPU);
        const w = targetH * (spr.width / Math.max(1, spr.height));
        this.crateSpriteMat.map = spr.texture;
        this.crateSpriteMat.needsUpdate = true;
        this.crateSpriteObj.scale.set(w, targetH, 1);
      }
    }
    if (this.chestAlertSprite) {
      this.chestAlertSprite.visible = !this.chestIsUnlocked;
    }
  }

  setBoatUnlocked(unlocked) {
    this.boatIsUnlocked = Boolean(unlocked);
    if (this.boatSignGroup) {
      this.boatSignGroup.visible = !this.boatIsUnlocked;
    }
    if (this.boatArrowSprite) {
      this.boatArrowSprite.visible = !this.boatIsUnlocked;
    }
  }

  getQuestionSignBoardSprite(baseSpr) {
    if (!baseSpr || !baseSpr.canvas) return baseSpr;
    if (this._questionSignCache && this._questionSignCache.src === baseSpr) {
      return this._questionSignCache.sprite;
    }
    const srcC = baseSpr.canvas;
    const c = document.createElement('canvas');
    c.width = srcC.width;
    c.height = srcC.height;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(srcC, 0, 0);

    // Paint cleanly over the red directional arrow on the wooden board & stamp a crisp 16-bit '?'
    const w = c.width;
    const h = c.height;
    const patchX = Math.round(w * 0.16);
    const patchY = Math.round(h * 0.30);
    const patchW = Math.round(w * 0.62);
    const patchH = Math.round(h * 0.18);
    ctx.fillStyle = '#9c5b2b';
    ctx.fillRect(patchX, patchY, patchW, patchH);
    ctx.fillStyle = '#ad6834';
    ctx.fillRect(patchX + 2, patchY + 1, patchW - 4, Math.max(2, Math.round(patchH * 0.38)));
    ctx.fillStyle = '#854b22';
    ctx.fillRect(patchX + 2, patchY + Math.round(patchH * 0.68), patchW - 4, Math.max(2, Math.round(patchH * 0.25)));

    // Crisp 16-bit cream-gold '?' centered on the plank
    const ps = Math.max(2, Math.round(w / 30));
    const qx = Math.round(w * 0.41);
    const qy = Math.round(h * 0.27);
    const q = (gx, gy, gw, gh, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(qx + gx * ps, qy + gy * ps, gw * ps, gh * ps);
    };
    // Dark outline
    q(1, 0, 4, 1, '#2a160b');
    q(0, 1, 6, 3, '#2a160b');
    q(2, 3, 4, 2, '#2a160b');
    q(2, 5, 2, 2, '#2a160b');
    q(2, 7, 2, 2, '#2a160b');
    // Cream-gold glyph fill
    q(1, 1, 3, 1, '#fff3b8');
    q(1, 2, 1, 1, '#f5c451');
    q(3, 2, 2, 1, '#f5c451');
    q(2, 3, 2, 1, '#f5c451');
    q(2, 4, 1, 1, '#d9962b');
    q(2, 6, 1, 1, '#fff3b8');

    const texture = canvasToPixelTexture(c, 1, 1, false);
    const sprite = {
      ...baseSpr,
      canvas: c,
      texture,
      dataUrl: c.toDataURL(),
    };
    this._questionSignCache = { src: baseSpr, sprite };
    return sprite;
  }

  createSignQuestionTexture(variant = 'gold') {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 20;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const palettes = {
      gold:    { outline: '#1c1208', base: '#f59e0b', mid: '#ffe259', hi: '#fff9c4' },
      emerald: { outline: '#0e2416', base: '#16a34a', mid: '#4ade80', hi: '#dcfce7' },
      sky:     { outline: '#0f2338', base: '#0284c7', mid: '#38bdf8', hi: '#e0f2fe' },
    };
    const pal = palettes[variant] || palettes.gold;
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    // Crisp 16-bit floating '?' outline
    px(4, 1, 8, 2, pal.outline);
    px(2, 2, 12, 4, pal.outline);
    px(8, 5, 6, 4, pal.outline);
    px(6, 7, 6, 3, pal.outline);
    px(5, 9, 6, 4, pal.outline);
    px(5, 14, 6, 5, pal.outline);

    // Colored '?' body
    px(4, 2, 8, 2, pal.mid);
    px(5, 2, 5, 1, pal.hi);
    px(3, 3, 3, 2, pal.mid);
    px(10, 3, 3, 3, pal.base);
    px(10, 3, 2, 2, pal.mid);
    px(9, 6, 4, 2, pal.base);
    px(7, 8, 4, 2, pal.mid);
    px(6, 10, 4, 2, pal.base);
    px(6, 10, 2, 2, pal.mid);

    // Bottom dot
    px(6, 15, 4, 3, pal.base);
    px(6, 15, 3, 2, pal.mid);
    px(6, 15, 1, 1, pal.hi);

    const tex = canvasToPixelTexture(c, 1, 1, false);
    tex.userData.disposeOnClear = true;
    return tex;
  }

  createChestExclamationTexture() {
    return this.createSignQuestionTexture('gold');
  }

  hasFootprintOverlap(x, z, rx, rz) {
    for (const fp of this.occupiedFootprints) {
      if (Math.abs(x - fp.x) < rx + fp.rx && Math.abs(z - fp.z) < rz + fp.rz) {
        return true;
      }
    }
    return false;
  }

  registerFootprint(x, z, rx, rz) {
    this.occupiedFootprints.push({ x, z, rx, rz });
  }

  /**
   * Places a crisp 16-bit sprite with a grounded pixel-oval contact shadow & exact foot-pivot Y-sorting!
   */
  placeSprite(
    spr,
    heightWorld,
    x,
    y,
    z,
    {
      castShadow = true,
      shadowScale = 1.0,
      renderBias = 0,
      customRenderOrder = null,
      tint = '#ffffff',
      opacity = 1.0,
      flipX = false,
      rotation = 0,
      windSway = 0,
      footprint = null,
      addCollider = false,
    } = {}
  ) {
    if (!spr) return null;
    if (footprint && this.hasFootprintOverlap(x, z, footprint.rx, footprint.rz)) {
      return null;
    }
    // Lock EVERY world sprite to the exact same 32 px/unit pixel grid (zero mixels across entire map!)
    spr = quantizeSpriteToPPU(spr, heightWorld, UNIFIED_PPU);

    const aspect = spr.width / Math.max(1, spr.height);
    const widthWorld = heightWorld * aspect;

    const group = new THREE.Group();
    group.position.set(x, y, z);

    if (castShadow) {
      const shData = SheetAssetCatalog.getProjectedShadow(spr, { contactScale: shadowScale, alpha: 0.42 });
      if (shData) {
        const shW = widthWorld * shData.scaleW;
        const shD = Math.max(0.48, heightWorld * shData.scaleH);
        const shGeo = new THREE.PlaneGeometry(shW, shD);
        shGeo.rotateX(-Math.PI / 2);
        const shMat = new THREE.MeshBasicMaterial({
          map: shData.texture,
          transparent: true,
          blending: THREE.MultiplyBlending,
          premultipliedAlpha: false,
          depthTest: false,
          depthWrite: false,
        });
        const sh = new THREE.Mesh(shGeo, shMat);
        // Subtle sun-aligned SE shadow offset matching top-left ~38 deg sunlight
        const baseX = Math.min(0.24, heightWorld * 0.055);
        const baseZ = 0.11;
        sh.position.set(baseX, 0.012, baseZ);
        sh.renderOrder = RENDER_LAYERS.CONTACT_SHADOWS;
        sh.frustumCulled = false;
        group.add(sh);
        this.shadowEntries.push({ mesh: sh, mat: shMat, baseX, baseZ, heightWorld });
      }
    }

    const mat = new THREE.SpriteMaterial({
      map: spr.texture,
      color: new THREE.Color(tint),
      transparent: true,
      opacity,
      rotation,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.center.set(0.5, rotation !== 0 ? 0.5 : 0.02); // Center pivot when rotated 90°, foot-pivot otherwise!
    sprite.scale.set(flipX ? -widthWorld : widthWorld, heightWorld, 1);
    sprite.renderOrder =
      customRenderOrder !== null
        ? customRenderOrder
        : 100 + Math.round((z + 20) * 10) + renderBias;
    sprite.frustumCulled = false;
    group.add(sprite);
    if (windSway > 0) {
      this.swayEntries.push({ mat, baseRot: rotation, amp: windSway, phase: x * 0.73 + z * 0.51 });
    }

    this.worldGroup.add(group);

    if (footprint) {
      this.registerFootprint(x, z, footprint.rx, footprint.rz);
      if (addCollider) {
        this.colliders.push({
          minX: x - footprint.rx,
          maxX: x + footprint.rx,
          minZ: z - footprint.rz,
          maxZ: z + footprint.rz,
        });
      }
    }

    return { group, sprite, mat, widthWorld };
  }

  /**
   * Generates a silky-smooth multi-stop radial glow texture (THREE.LinearFilter)
   * for additive portal glows, cabin/path lanterns, and biome light halos!
   */
  createSmoothRadialGlowTexture(stops, size = 128) {
    const key = `${size}_${stops.map(([p, c]) => `${p}:${c}`).join('|')}`;
    if (this._smoothGlowCache[key]) return this._smoothGlowCache[key];

    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;

    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.98);
    for (const [offset, col] of stops) {
      grad.addColorStop(offset, col);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;

    this._smoothGlowCache[key] = tex;
    return tex;
  }

  /**
   * Legacy alias routed to smooth white radial glow so all world light pools render smoothly.
   */
  createPosterizedGlowTexture(size = 128) {
    return this.createSmoothRadialGlowTexture([
      [0.0, 'rgba(255, 255, 255, 0.92)'],
      [0.28, 'rgba(255, 255, 255, 0.58)'],
      [0.62, 'rgba(255, 255, 255, 0.18)'],
      [1.0, 'rgba(255, 255, 255, 0.0)'],
    ], size);
  }

  /**
   * Pre-bakes a single cached offscreen Multiply shadow canvas (640x384) ONCE per biome:
   * overlapping cool deep blue-green (#162630) forest canopy shade in the bottom-left woods
   * and around forest edges, contrasting cleanly against the sunlit sandy walking path!
   */
  buildForestCanopyShadowMesh(forestSpots, biome) {
    const PX = 16; // 16px per world tile -> 640x384 smooth cached shadow map
    const W = MAP_COLS * PX;
    const H = MAP_ROWS * PX;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;

    // Pure white base = 1.0 identity for THREE.MultiplyBlending
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const toPxX = (wx) => (wx - MAP_MIN_X) * PX;
    const toPxY = (wz) => (wz - MAP_MIN_Z) * PX;

    const stampCoolShadow = (wx, wz, rxW, rzW, alpha) => {
      const cx = toPxX(wx);
      const cy = toPxY(wz);
      const rx = rxW * PX;
      const ry = rzW * PX;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1.0, ry / Math.max(1, rx));
      const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      // Cool deep blue-green woodland shade #162630 (22, 38, 48)
      grad.addColorStop(0.0, `rgba(22, 38, 48, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(22, 38, 48, ${(alpha * 0.65).toFixed(3)})`);
      grad.addColorStop(1.0, 'rgba(22, 38, 48, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // 1. Overlapping canopy shadows cast slightly SE (+0.32, +0.38) from every forest tree
    for (const [tx, tz, pIdx] of forestSpots) {
      const isLowerLeftWoods = tx < -0.5 && tz > 1.8;
      const isNorthOrWestEdge = tx < -11.5 || tz < -6.0;
      const rx = (pIdx % 2 === 0 ? 2.25 : 1.95);
      const rz = rx * 0.74;
      const alpha = isLowerLeftWoods ? 0.40 : isNorthOrWestEdge ? 0.32 : 0.28;
      stampCoolShadow(tx + 0.32, tz + 0.38, rx, rz, alpha);
    }

    // 2. Pooled cool forest floor shade across the dense bottom-left pine woods
    //    (stops cleanly below the sandy path z~1.4 so the path glows warmly in contrast!)
    stampCoolShadow(-12.5, 6.4, 6.4, 4.6, 0.36);
    stampCoolShadow(-7.6, 7.6, 5.8, 4.0, 0.34);
    stampCoolShadow(-3.2, 7.8, 4.2, 3.3, 0.28);
    // West & north canopy floor depth
    stampCoolShadow(-15.2, -1.0, 3.8, 7.2, 0.26);
    stampCoolShadow(-13.8, -8.5, 5.5, 2.8, 0.24);
    stampCoolShadow(-2.0, -8.8, 4.8, 2.2, 0.22);

    // 3. Soft grounded ambient occlusion around major landmarks (Cabin, Portal plaza edge, Island)
    stampCoolShadow(-1.25, -4.95, 2.65, 1.35, 0.26);
    stampCoolShadow(-8.35, -4.45, 2.85, 1.75, 0.22);
    stampCoolShadow(10.60, -5.25, 1.55, 1.15, 0.16);

    // 4. Keep open shallow water crystal-clean: erase any shadow bleed past shoreline (except auto-island!)
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    for (let py = 0; py < H; py++) {
      const wz = MAP_MIN_Z + py / PX;
      const shoreX = getShoreX(wz);
      const fadeStart = (shoreX - 0.35 - MAP_MIN_X) * PX;
      const fadeEnd = (shoreX + 0.15 - MAP_MIN_X) * PX;
      for (let px0 = Math.max(0, Math.floor(fadeStart)); px0 < W; px0++) {
        const wx = MAP_MIN_X + px0 / PX;
        // Preserve island shadow on the top-right auto-rod island
        if (
          wx >= AUTO_ISLAND.minX - 0.1 && wx <= AUTO_ISLAND.maxX + 0.1 &&
          wz >= AUTO_ISLAND.minZ - 0.1 && wz <= AUTO_ISLAND.maxZ + 0.1
        ) {
          continue;
        }
        const t = Math.max(0, Math.min(1, (px0 - fadeStart) / Math.max(1, fadeEnd - fadeStart)));
        if (t <= 0) continue;
        const idx = (py * W + px0) * 4;
        d[idx] = Math.round(d[idx] + (255 - d[idx]) * t);
        d[idx + 1] = Math.round(d[idx + 1] + (255 - d[idx + 1]) * t);
        d[idx + 2] = Math.round(d[idx + 2] + (255 - d[idx + 2]) * t);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.disposeOnClear = true;
    tex.needsUpdate = true;

    const geo = new THREE.PlaneGeometry(MAP_COLS, MAP_ROWS);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: false,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.255, 0);
    mesh.renderOrder = RENDER_LAYERS.FOREST_CANOPY_SHADOW;
    mesh.frustumCulled = false;
    this.worldGroup.add(mesh);
    this.forestShadowMesh = mesh;
  }

  /**
   * Generates a crisp 16-bit glowing golden-amber cottage window pane with wood mullions.
   */
  createIslandLanternSprite() {
    if (this._islandLanternSprite) return this._islandLanternSprite;
    const c = document.createElement('canvas');
    c.width = 12;
    c.height = 16;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    // Tiny wrought-iron top ring & cap
    px(5, 1, 2, 1, '#261a14');
    px(3, 2, 6, 2, '#3b281d');
    px(4, 2, 4, 1, '#5e412f');
    // Iron cage frame
    px(2, 4, 8, 8, '#261a14');
    // Glowing golden-amber lantern glass core
    px(3, 5, 6, 6, '#ff9c2a');
    px(4, 5, 4, 5, '#ffd452');
    px(5, 6, 2, 3, '#fff7c2');
    // Base pedestal
    px(2, 12, 8, 2, '#3b281d');
    px(3, 14, 6, 1, '#1e130d');
    const texture = new THREE.CanvasTexture(c);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    this._islandLanternSprite = { canvas: c, texture, width: 12, height: 16 };
    return this._islandLanternSprite;
  }

  createGlowingWindowTexture() {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 18;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#361f12';
    ctx.fillRect(0, 0, 16, 18);
    ctx.fillStyle = '#f5a638';
    ctx.fillRect(2, 2, 12, 14);
    ctx.fillStyle = '#ffe585';
    ctx.fillRect(3, 3, 10, 10);
    ctx.fillStyle = '#fff6c2';
    ctx.fillRect(4, 4, 3, 4);
    ctx.fillRect(9, 4, 3, 4);
    // Crisp dark wooden window cross mullions
    ctx.fillStyle = '#472a18';
    ctx.fillRect(7, 2, 2, 14);
    ctx.fillRect(2, 8, 12, 2);
    return canvasToPixelTexture(c, 1, 1, false);
  }

  /**
   * Soft Colored Multiply Water Shadow beneath Wooden Pier & Pilings (#162630 cool deep blue-green)
   */
  createDockPixelShadowMesh(dockW, dockH) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;

    // Pure white base = 1.0 identity for MultiplyBlending
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 64);

    // Soft cool #162630 shadow cast beneath the pier deck onto shallow water
    const deckGrad = ctx.createLinearGradient(0, 10, 0, 48);
    deckGrad.addColorStop(0.0, 'rgba(22, 38, 48, 0.0)');
    deckGrad.addColorStop(0.22, 'rgba(22, 38, 48, 0.42)');
    deckGrad.addColorStop(0.75, 'rgba(22, 38, 48, 0.34)');
    deckGrad.addColorStop(1.0, 'rgba(22, 38, 48, 0.0)');
    ctx.fillStyle = deckGrad;
    ctx.fillRect(8, 10, 112, 38);

    // Deeper contact shadows under each piling
    [20, 48, 76, 104].forEach((px0) => {
      const pg = ctx.createRadialGradient(px0, 42, 2, px0, 44, 14);
      pg.addColorStop(0.0, 'rgba(22, 38, 48, 0.40)');
      pg.addColorStop(1.0, 'rgba(22, 38, 48, 0.0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(px0, 44, 14, 0, Math.PI * 2);
      ctx.fill();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.disposeOnClear = true;
    tex.needsUpdate = true;

    const geo = new THREE.PlaneGeometry(dockW * 1.06, dockH * 1.18);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: false,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((DOCK_BOUNDS.minX + DOCK_BOUNDS.maxX) * 0.5 + 0.16, 0.145, 1.52);
    mesh.renderOrder = RENDER_LAYERS.PIER_WATER_SHADOW;
    mesh.frustumCulled = false;
    return mesh;
  }

  /**
   * Builds a 2-Frame Crisp Pixel-Art Animated Water Surface & Shoreline White Foam Overlay!
   * Strictly THREE.NearestFilter — NO blurry gradients, NO smooth airbrushed noise!
   */
  buildAnimatedWaterOverlayFrames(biome) {
    const W = MAP_COLS * TILE_PX;
    const H = MAP_ROWS * TILE_PX;
    const frames = [];

    for (let f = 0; f < 2; f++) {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      const fill = (x, y, w, h, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
      };

      const isWaterTile = (tx, tz) => {
        // Clamp tz so bottom/top map borders NEVER produce stray horizontal shoreline foam!
        const cTz = Math.max(0, Math.min(MAP_ROWS - 1, tz));
        if (tx < 0) return false;
        if (tx >= MAP_COLS) return true;
        return tx >= SHORE_COL_BY_ROW[cTz];
      };

      const BIOME_FOAM = {
        peninsula: { foam: 'rgba(232, 253, 255, 0.86)', mist: 'rgba(146, 236, 240, 0.50)', glint: ['rgba(196, 255, 250, 0.55)', 'rgba(136, 226, 236, 0.38)', 'rgba(104, 186, 214, 0.28)', 'rgba(84, 158, 192, 0.20)'] },
        marsh:     { foam: 'rgba(204, 248, 222, 0.78)', mist: 'rgba(104, 214, 162, 0.44)', glint: ['rgba(162, 242, 198, 0.48)', 'rgba(98, 198, 154, 0.34)', 'rgba(66, 152, 126, 0.26)', 'rgba(46, 114, 102, 0.18)'] },
        fjord:     { foam: 'rgba(240, 250, 255, 0.90)', mist: 'rgba(170, 224, 255, 0.52)', glint: ['rgba(220, 246, 255, 0.58)', 'rgba(146, 206, 246, 0.40)', 'rgba(96, 164, 220, 0.30)', 'rgba(72, 128, 186, 0.22)'] },
        atoll:     { foam: 'rgba(242, 255, 252, 0.90)', mist: 'rgba(140, 248, 236, 0.54)', glint: ['rgba(210, 255, 248, 0.60)', 'rgba(126, 234, 230, 0.42)', 'rgba(86, 188, 206, 0.30)', 'rgba(66, 146, 178, 0.22)'] },
        chasm:     { foam: 'rgba(255, 216, 128, 0.80)', mist: 'rgba(242, 134, 54, 0.48)',  glint: ['rgba(255, 198, 102, 0.54)', 'rgba(232, 120, 52, 0.38)',  'rgba(186, 74, 38, 0.28)',  'rgba(138, 42, 28, 0.22)'] },
        void:      { foam: 'rgba(218, 196, 255, 0.80)', mist: 'rgba(146, 112, 242, 0.46)', glint: ['rgba(196, 174, 255, 0.52)', 'rgba(134, 112, 226, 0.38)', 'rgba(92, 74, 184, 0.28)',  'rgba(66, 52, 142, 0.22)'] },
      };
      const bf = BIOME_FOAM[biome?.id] || BIOME_FOAM.peninsula;

      for (let tz = 0; tz < MAP_ROWS; tz++) {
        const sx = SHORE_COL_BY_ROW[tz];
        for (let tx = sx; tx < MAP_COLS; tx++) {
          if (!isWaterTile(tx, tz)) continue;
          const ox = tx * TILE_PX;
          const oy = tz * TILE_PX;
          const dist = tx - sx;

          const landL = !isWaterTile(tx - 1, tz);
          const landR = !isWaterTile(tx + 1, tz);
          const landT = !isWaterTile(tx, tz - 1);
          const landB = !isWaterTile(tx, tz + 1);
          const foamCol = bf.foam;
          const mistCol = bf.mist;

          // 1. Crisp 2-Frame Animated Shoreline Foam Hugging ALL Shoreline & Island Edges!
          if (landL) {
            const yStart = landT ? 4 : 0;
            const yEnd = landB ? TILE_PX - 4 : TILE_PX;
            for (let py = yStart; py < yEnd; py += 4) {
              const wob = ((py / 4 + tz + f) % 2) * 2;
              fill(ox + 2 + wob, oy + py, 2, 4, foamCol);
              fill(ox + 5 + wob, oy + py + 1, 2, 2, mistCol);
            }
          }
          if (landR) {
            const yStart = landT ? 4 : 0;
            const yEnd = landB ? TILE_PX - 4 : TILE_PX;
            for (let py = yStart; py < yEnd; py += 4) {
              const wob = ((py / 4 + tz + f) % 2) * 2;
              fill(ox + TILE_PX - 4 - wob, oy + py, 2, 4, foamCol);
              fill(ox + TILE_PX - 7 - wob, oy + py + 1, 2, 2, mistCol);
            }
          }
          if (landT) {
            const xStart = landL ? 4 : 0;
            for (let px0 = xStart; px0 < TILE_PX; px0 += 4) {
              const wob = ((px0 / 4 + tx + f) % 2) * 2;
              fill(ox + px0, oy + 2 + wob, 4, 2, foamCol);
              fill(ox + px0 + 1, oy + 5 + wob, 2, 2, mistCol);
            }
          }
          if (landB) {
            const xStart = landL ? 4 : 0;
            for (let px0 = xStart; px0 < TILE_PX; px0 += 4) {
              const wob = ((px0 / 4 + tx + f) % 2) * 2;
              fill(ox + px0, oy + TILE_PX - 4 - wob, 4, 2, foamCol);
              fill(ox + px0 + 1, oy + TILE_PX - 7 - wob, 2, 2, mistCol);
            }
          }
          if (landL && landT) fill(ox + 4, oy + 4, 2, 2, foamCol);
          if (landL && landB) fill(ox + 4, oy + TILE_PX - 6, 2, 2, foamCol);

          // 2. Crisp 16-Bit Horizontal Pixel Wave Glints across all sea bands (NO broken vertical seams!)
          const depthBand = dist;
          const seed = hash2D(tx * 13 + 7, tz * 17 + 3);
          if (dist >= 1 && seed > 0.58) {
            const wx0 = ox + 4 + Math.floor(seed * 14) + (f === 1 ? 2 : 0);
            const wy0 = oy + 6 + Math.floor(hash2D(tx + 31, tz + 19) * 18);
            const waveCol =
              depthBand <= 4 ? bf.glint[0] :
              depthBand <= 7 ? bf.glint[1] :
              depthBand <= 10 ? bf.glint[2] :
              bf.glint[3];
            fill(wx0, wy0, 8, 2, waveCol);
            if (depthBand <= 6) {
              fill(wx0 + 2, wy0 - 1, 4, 1, foamCol);
            }
          }

          // 3. Subtle 16-bit '+' Sparkle Pixel on Shallow & Upper Mid Water
          if (dist >= 2 && depthBand <= 8 && seed > 0.935 && ((tx + tz + f) % 2 === 0)) {
            const spx = ox + 15;
            const spy = oy + 15;
            fill(spx - 2, spy, 5, 1, foamCol);
            fill(spx, spy - 2, 1, 5, foamCol);
          }
        }
      }

      // 4. Organic Curved Animated Pixel Foam Hugging ONLY the Bottom/Side Waterline of the Top-Right Islet
      // (Never draws white dots over the top grass/bush/auto-rod!)
      const islCx = (10.5 - MAP_MIN_X) * TILE_PX;
      const islCz = (-5.5 - MAP_MIN_Z) * TILE_PX;
      const islRx = 1.92 * TILE_PX;
      const islRz = 1.52 * TILE_PX;
      for (let a = 0; a < 64; a++) {
        const ang = (a / 64) * Math.PI * 2;
        if (Math.sin(ang) < 0.14) continue;
        const nPert = 1 + Math.sin(ang * 3 + 0.7) * 0.08 + Math.cos(ang * 5 - 0.4) * 0.05;
        const wob = ((a + f) % 2 === 0 ? 1.5 : 3.5);
        const fx = Math.round((islCx + Math.cos(ang) * (islRx * nPert + wob)) / 2) * 2;
        const fy = Math.round((islCz + Math.sin(ang) * (islRz * nPert + wob + 4)) / 2) * 2;
        fill(fx, fy, 4, 2, bf.foam);
        if (a % 2 === f) {
          fill(fx + Math.round(Math.cos(ang) * 3), fy + Math.round(Math.sin(ang) * 3), 2, 2, bf.mist);
        }
      }

      // 5. Crisp Contact Foam & Ripple Ticks Around Wooden Pier Pilings & Moored Rowboat Hull!
      const pilingWorldPts = [
        [2.45, 2.05], [3.65, 2.05], [4.85, 2.05], [6.05, 2.05], [7.25, 2.05],
      ];
      pilingWorldPts.forEach(([pxW, pzW], idx) => {
        const pxS = Math.round((pxW - MAP_MIN_X) * TILE_PX);
        const pyS = Math.round((pzW - MAP_MIN_Z) * TILE_PX);
        const shift = ((idx + f) % 2) * 2;
        fill(pxS - 5 - shift, pyS, 10 + shift * 2, 2, bf.foam);
        fill(pxS - 3, pyS + 2, 6, 1, bf.mist);
      });
      // Moored rowboat waterline ripple ring (matches BOAT_DOCK_POS = 4.55, 3.15)
      const boatPx = Math.round((4.55 - MAP_MIN_X) * TILE_PX);
      const boatPy = Math.round((3.15 - MAP_MIN_Z) * TILE_PX) + 10;
      const bw = f === 0 ? 22 : 26;
      fill(boatPx - bw, boatPy, bw * 2, 2, bf.foam);
      fill(boatPx - bw + 6, boatPy + 2, (bw - 6) * 2, 1, bf.mist);

      frames.push(canvasToPixelTexture(c, 1, 1, false));
    }
    return frames;
  }

  /**
   * Builds the Crisp 40x24 Pixel-Art Tiled Terrain Canvas (1280 x 768 px, 32x32 tiles):
   * - 4 clean 16-bit grass tile variants (clover, tufts, wildflower clusters — ZERO blurry noise!)
   * - Proper 9-slice autotiled pixel-art dirt paths with pebbled borders
   * - Symmetrical cobblestone circle plaza under the North-West Rift Portal
   * - Clean flat dirt/stone yard + front porch step for North-Center Angler's Cabin
   * - Distinct 16-bit stepped water depth bands (Shallow Turquoise -> Mid Teal -> Deep Cerulean -> Deep Indigo)
   */
  /**
   * Optional Clean Hook for Future Art Swap:
   * If a pre-painted 1280x768 PNG exists at `public/assets/terrain_<biomeId>.png`,
   * load it with strict NearestFilter (no mipmaps) and seamlessly swap it onto the terrain plane
   * without touching animated water foam, colliders, or GLSL day/night lighting.
   */
  tryLoadExternalTerrainOverride() {
    // External static terrain overrides are optional and not shipped; skip network probe to avoid 404 console spam.
  }

  buildTiledTerrainCanvas(biome, isTutorial) {
    const W = MAP_COLS * TILE_PX;
    const H = MAP_ROWS * TILE_PX;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const BIOME_TERRAIN_PALETTES = {
      peninsula: {
        gBase: '#428648', gLight: '#549a54', gDark: '#306a3a', gShade: '#224e30',
        dBase: '#c4ae88', dLight: '#d8c49e', dDark: '#a48e6c', dEdge: '#705c44', dRim: '#2e6238',
        bankDark: '#1e382a', bankSoil: '#70563e', bankHi: '#9b6b42', shoreShadow1: '#1c6b74', shoreShadow2: '#298e96',
        // 4 Distinct Depth Zone Colors: Shallows -> Mid-Depth -> Deep -> Abyss
        wShallow: '#52decb', wShalHi: '#74ede0', wMidA: '#2596b8', wMidB: '#15528a', wMidTrench: '#104273', wDeep: '#081c3d', wTrench: '#041029',
        flagRim: '#445360', flagMid: '#8598a6', flagHi: '#a9bcc9', flagSpec: '#c4d5e0', flagShade: '#697b8b',
      },
      marsh: {
        gBase: '#33482d', gLight: '#435e38', gDark: '#253621', gShade: '#192618',
        dBase: '#5d5342', dLight: '#736752', dDark: '#473f32', dEdge: '#2e2921', dRim: '#23331f',
        bankDark: '#16241a', bankSoil: '#4a3d2e', bankHi: '#69563f', shoreShadow1: '#114d3d', shoreShadow2: '#1b6e56',
        wShallow: '#42c290', wShalHi: '#5cd9a6', wMidA: '#1f8564', wMidB: '#114d47', wMidTrench: '#0c3b38', wDeep: '#061c21', wTrench: '#031114',
        flagRim: '#28362a', flagMid: '#556958', flagHi: '#6f8572', flagSpec: '#879e89', flagShade: '#3e4f41',
      },
      fjord: {
        gBase: '#dceaf7', gLight: '#eef7ff', gDark: '#bdd4eb', gShade: '#9dbbd9',
        dBase: '#c4d9ed', dLight: '#daeafa', dDark: '#a3bed9', dEdge: '#7a9ab8', dRim: '#99b8d6',
        bankDark: '#3d5873', bankSoil: '#8ca9c7', bankHi: '#b5d0eb', shoreShadow1: '#236694', shoreShadow2: '#398bc2',
        wShallow: '#70d4ff', wShalHi: '#96e3ff', wMidA: '#2e84c9', wMidB: '#164682', wMidTrench: '#103769', wDeep: '#081838', wTrench: '#040e24',
        flagRim: '#4a647d', flagMid: '#8ea8c2', flagHi: '#b8d1e8', flagSpec: '#d9ecff', flagShade: '#6c87a3',
      },
      atoll: {
        gBase: '#ecd28c', gLight: '#f7e1a1', gDark: '#d6b66d', gShade: '#ba9852',
        dBase: '#c99f68', dLight: '#deb67e', dDark: '#a8814f', dEdge: '#7a5934', dRim: '#b89454',
        bankDark: '#7a5e32', bankSoil: '#c49f5e', bankHi: '#e3c07d', shoreShadow1: '#1c969c', shoreShadow2: '#30bfc2',
        wShallow: '#54f5e0', wShalHi: '#80fff0', wMidA: '#1cb5c4', wMidB: '#11608a', wMidTrench: '#0c4d70', wDeep: '#082447', wTrench: '#04162e',
        flagRim: '#785a36', flagMid: '#c4a476', flagHi: '#dec295', flagSpec: '#f2dbb3', flagShade: '#9e7f54',
      },
      chasm: {
        gBase: '#3d3330', gLight: '#4f423e', gDark: '#2b2321', gShade: '#1d1716',
        dBase: '#2a2730', dLight: '#3c3845', dDark: '#1d1b22', dEdge: '#121016', dRim: '#211b1a',
        bankDark: '#171110', bankSoil: '#472a20', bankHi: '#733f2a', shoreShadow1: '#7d2f14', shoreShadow2: '#a8441d',
        wShallow: '#e07e34', wShalHi: '#f59c4e', wMidA: '#9c3c1e', wMidB: '#591719', wMidTrench: '#400f12', wDeep: '#1f050a', wTrench: '#120205',
        flagRim: '#17141a', flagMid: '#3f3a47', flagHi: '#595263', flagSpec: '#756c80', flagShade: '#2b2730',
      },
      void: {
        gBase: '#283052', gLight: '#36416e', gDark: '#1d233d', gShade: '#13172b',
        dBase: '#3c4363', dLight: '#505980', dDark: '#2c314a', dEdge: '#1b1f33', dRim: '#1f2542',
        bankDark: '#12142b', bankSoil: '#363b63', bankHi: '#565d94', shoreShadow1: '#23317a', shoreShadow2: '#3449a8',
        wShallow: '#6284e8', wShalHi: '#80a1ff', wMidA: '#3e35ad', wMidB: '#1d1466', wMidTrench: '#140d4d', wDeep: '#07041c', wTrench: '#03010f',
        flagRim: '#1b1e36', flagMid: '#484f78', flagHi: '#656fa1', flagSpec: '#8894cf', flagShade: '#323759',
      },
    };
    const pal = BIOME_TERRAIN_PALETTES[biome.id] || BIOME_TERRAIN_PALETTES.peninsula;

    const G_BASE   = pal.gBase;
    const G_LIGHT  = pal.gLight;
    const G_DARK   = pal.gDark;
    const G_SHADE  = pal.gShade;

    const D_BASE   = pal.dBase;
    const D_LIGHT  = pal.dLight;
    const D_DARK   = pal.dDark;
    const D_EDGE   = pal.dEdge;
    const D_RIM    = pal.dRim;

    const BANK_DARK = pal.bankDark;
    const BANK_SOIL = pal.bankSoil;
    const SHORE_SH1 = pal.shoreShadow1;
    const SHORE_SH2 = pal.shoreShadow2;

    const W_SHALLOW     = pal.wShallow;
    const W_SHAL_HI     = pal.wShalHi;
    const W_MID_A       = pal.wMidA;
    const W_MID_B       = pal.wMidB;
    const W_DEEP_SEA    = pal.wDeep;
    const W_DEEP_TRENCH = pal.wTrench;

    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };

    // -------------------------------------------------------------------------
    // 1. DEFINE DETERMINISTIC 40x24 TILE MAP LAYOUT (Dirt Paths & Homestead Yard)
    // -------------------------------------------------------------------------
    const isPath = Array.from({ length: MAP_ROWS }, () => new Uint8Array(MAP_COLS));

    const markPath = (x0, z0, x1, z1) => {
      for (let tz = Math.max(0, z0); tz <= Math.min(MAP_ROWS - 1, z1); tz++) {
        for (let tx = Math.max(0, x0); tx <= Math.min(SHORE_COL_BY_ROW[tz] - 1, x1); tx++) {
          isPath[tz][tx] = 1;
        }
      }
    };

    // North-Center Homestead Clean Dirt Yard under Angler's Cabin & Unobstructed Loot Chest (tx=16..20, tz=6..8)
    markPath(16, 6, 20, 8);
    // Vertical main path from Cabin Porch straight south to Crossroads (tx=17..19, tz=8..13)
    markPath(17, 8, 19, 13);
    // Horizontal main road from Portal approach east directly to the Wooden Pier bank! (tx=10..21, tz=12..13)
    markPath(10, 12, 21, 13);
    // Vertical path connecting Symmetrical Portal Plaza south to the main road (tx=10..12, tz=8..13)
    markPath(10, 8, 12, 13);
    // Optional Biome 2+ spur for Trophy Board
    if (!isTutorial) {
      markPath(14, 7, 16, 8);
    }

    // Helper: crisp 32x32 grass base tile (4 clean Stardew-style variants!)
    const drawGrassTile = (tx, tz) => {
      const ox = tx * TILE_PX;
      const oy = tz * TILE_PX;
      px(ox, oy, TILE_PX, TILE_PX, G_BASE);

      // Richer 32-bit HD coastal turf micro-shading matching our best pixel-art sprites
      for (let gy0 = 2; gy0 < TILE_PX; gy0 += 6) {
        for (let gx0 = 2; gx0 < TILE_PX; gx0 += 6) {
          const h0 = hash2D(tx * 17 + gx0, tz * 29 + gy0);
          if (h0 > 0.78) {
            px(ox + gx0, oy + gy0, 3, 2, G_LIGHT);
            px(ox + gx0 + 1, oy + gy0 + 2, 2, 1, G_DARK);
          } else if (h0 < 0.20) {
            px(ox + gx0, oy + gy0, 3, 2, G_DARK);
          } else if (h0 > 0.48 && h0 < 0.55) {
            px(ox + gx0, oy + gy0, 2, 1, G_SHADE);
          }
        }
      }

      const v = Math.floor(hash2D(tx * 19 + 5, tz * 23 + 11) * 100);

      if (v < 36) {
        // Variant A: Clean 3-blade pixel grass tuft
        const gx = ox + 6 + (v % 14);
        const gy = oy + 10 + ((v * 3) % 14);
        px(gx, gy + 2, 6, 2, G_DARK);
        px(gx + 1, gy, 2, 3, G_LIGHT);
        px(gx + 4, gy + 1, 2, 2, G_LIGHT);
      } else if (v < 58) {
        // Variant B: Small Stardew clover cluster
        const cx = ox + 8 + (v % 12);
        const cy = oy + 8 + ((v * 5) % 12);
        px(cx, cy + 2, 6, 4, G_DARK);
        px(cx + 1, cy, 2, 2, G_LIGHT);
        px(cx + 4, cy + 1, 2, 2, G_LIGHT);
        px(cx + 2, cy + 3, 2, 2, G_LIGHT);
      } else if (v > 88 && (biome.id === 'peninsula' || biome.id === 'marsh' || biome.id === 'atoll')) {
        // Variant C: Tiny 16-bit wildflower cluster (ONLY on grassy/coastal biomes, never on snow/lava/void!)
        const fx = ox + 10 + (v % 10);
        const fy = oy + 10 + ((v * 7) % 10);
        const petal = v > 96 ? '#f25c54' : v > 92 ? '#ffe052' : '#fff7e0';
        const core = v > 96 ? '#ffe066' : '#e08e24';
        px(fx - 2, fy + 2, 8, 3, G_SHADE);
        px(fx - 1, fy + 1, 6, 2, G_DARK);
        // Flower 1
        px(fx, fy - 1, 3, 3, petal);
        px(fx + 1, fy, 1, 1, core);
        // Flower 2
        px(fx + 5, fy + 1, 3, 3, petal);
        px(fx + 6, fy + 2, 1, 1, core);
      }
      // Fallen autumn leaf flecks near the southern/western autumn trees (peninsula biome)
      if (biome.id === 'peninsula' && tz >= 14 && tx <= 18 && v >= 60 && v <= 76) {
        const lx = ox + 5 + ((v * 7) % 18);
        const ly = oy + 6 + ((v * 11) % 16);
        px(lx, ly, 2, 2, v % 2 === 0 ? '#c96a2b' : '#a84522');
        px(lx + 4, ly + 3, 2, 1, '#e39b3b');
      }
    };

    // Helper: organic autotiled 32x32 pixel-art dirt path with rounded corners, worn patches & grass overhang!
    const drawAutotiledDirt = (tx, tz) => {
      const ox = tx * TILE_PX;
      const oy = tz * TILE_PX;

      // Paint grass base first so corners & borders blend organically into grass!
      drawGrassTile(tx, tz);

      const nU = tz > 0 && isPath[tz - 1][tx] === 1;
      const nD = tz < MAP_ROWS - 1 && isPath[tz + 1][tx] === 1;
      const nL = tx > 0 && isPath[tz][tx - 1] === 1;
      const nR = (tx < MAP_COLS - 1 && isPath[tz][tx + 1] === 1) || (tx + 1 === SHORE_COL_BY_ROW[tz] && tz >= 12 && tz <= 13);

      const padL = nL ? 0 : 5;
      const padR = nR ? 0 : 5;
      const padT = nU ? 0 : 5;
      const padB = nD ? 0 : 5;

      const x0 = ox + padL;
      const y0 = oy + padT;
      const rw = TILE_PX - padL - padR;
      const rh = TILE_PX - padT - padB;

      // Main pebbled dirt interior
      px(x0, y0, rw, rh, D_BASE);

      // Subtle organic worn dirt patches inside the path
      const wSeed = hash2D(tx * 29 + 3, tz * 37 + 13);
      if (wSeed > 0.45) {
        const wx = x0 + 2 + Math.floor(wSeed * Math.max(2, rw - 10));
        const wy = y0 + 2 + Math.floor(hash2D(tx + 13, tz + 23) * Math.max(2, rh - 8));
        px(wx, wy, Math.min(10, rw - 4), Math.min(6, rh - 4), D_DARK);
        px(wx + 2, wy + 1, Math.min(6, rw - 6), Math.min(3, rh - 5), D_LIGHT);
      }

      // Organic pixel-wobbled edges + stray grass blades overlapping exposed dirt borders!
      if (!nU) {
        for (let sx = 0; sx < rw; sx += 4) {
          const j = Math.floor(hash2D(tx * 41 + sx, tz * 17) * 3);
          px(x0 + sx, y0 - 2 + j, 4, 2, D_RIM);
          px(x0 + sx, y0 + j, 4, 2, D_EDGE);
          if (j === 2) px(x0 + sx + 1, y0 + 2, 2, 2, G_DARK);
        }
      }
      if (!nD) {
        for (let sx = 0; sx < rw; sx += 4) {
          const j = Math.floor(hash2D(tx * 43 + sx, tz * 19 + 5) * 3);
          px(x0 + sx, y0 + rh - 2 - j, 4, 2, D_EDGE);
          px(x0 + sx, y0 + rh - j, 4, 2, D_RIM);
          if (j === 2) px(x0 + sx + 1, y0 + rh - 4, 2, 2, G_DARK);
        }
      }
      if (!nL) {
        for (let sy = 0; sy < rh; sy += 4) {
          const j = Math.floor(hash2D(tx * 19 + 7, tz * 41 + sy) * 3);
          px(x0 - 2 + j, y0 + sy, 2, 4, D_RIM);
          px(x0 + j, y0 + sy, 2, 4, D_EDGE);
          if (j === 2) px(x0 + 2, y0 + sy + 1, 2, 2, G_DARK);
        }
      }
      if (!nR) {
        for (let sy = 0; sy < rh; sy += 4) {
          const j = Math.floor(hash2D(tx * 23 + 3, tz * 47 + sy) * 3);
          px(x0 + rw - 2 - j, y0 + sy, 2, 4, D_EDGE);
          px(x0 + rw - j, y0 + sy, 2, 4, D_RIM);
          if (j === 2) px(x0 + rw - 4, y0 + sy + 1, 2, 2, G_DARK);
        }
      }

      // Rounded Outer Corners (carve away sharp 90-degree corners back to organic grass!)
      if (!nU && !nL) {
        px(x0 - 2, y0 - 2, 8, 8, G_BASE);
        px(x0 + 4, y0 + 2, 2, 2, D_EDGE);
        px(x0 + 2, y0 + 4, 2, 2, D_EDGE);
        px(x0 + 2, y0 + 2, 2, 2, D_RIM);
      }
      if (!nU && !nR) {
        px(x0 + rw - 6, y0 - 2, 8, 8, G_BASE);
        px(x0 + rw - 6, y0 + 2, 2, 2, D_EDGE);
        px(x0 + rw - 4, y0 + 4, 2, 2, D_EDGE);
        px(x0 + rw - 4, y0 + 2, 2, 2, D_RIM);
      }
      if (!nD && !nL) {
        px(x0 - 2, y0 + rh - 6, 8, 8, G_BASE);
        px(x0 + 4, y0 + rh - 4, 2, 2, D_EDGE);
        px(x0 + 2, y0 + rh - 6, 2, 2, D_EDGE);
        px(x0 + 2, y0 + rh - 4, 2, 2, D_RIM);
      }
      if (!nD && !nR) {
        px(x0 + rw - 6, y0 + rh - 6, 8, 8, G_BASE);
        px(x0 + rw - 6, y0 + rh - 4, 2, 2, D_EDGE);
        px(x0 + rw - 4, y0 + rh - 6, 2, 2, D_EDGE);
        px(x0 + rw - 4, y0 + rh - 4, 2, 2, D_RIM);
      }

      // Rounded Inner Corners (when two cardinal neighbors are dirt but diagonal corner is grass!)
      const nUL = tz > 0 && tx > 0 && isPath[tz - 1][tx - 1] === 1;
      const nUR = tz > 0 && tx < MAP_COLS - 1 && isPath[tz - 1][tx + 1] === 1;
      const nDL = tz < MAP_ROWS - 1 && tx > 0 && isPath[tz + 1][tx - 1] === 1;
      const nDR = tz < MAP_ROWS - 1 && tx < MAP_COLS - 1 && isPath[tz + 1][tx + 1] === 1;

      const drawInnerCorner = (cx, cy) => {
        px(cx, cy, 6, 6, G_BASE);
        px(cx + (cx === ox ? 6 : -2), cy, 2, 6, D_EDGE);
        px(cx, cy + (cy === oy ? 6 : -2), 6, 2, D_EDGE);
      };
      if (nU && nL && !nUL) drawInnerCorner(ox, oy);
      if (nU && nR && !nUR) drawInnerCorner(ox + TILE_PX - 6, oy);
      if (nD && nL && !nDL) drawInnerCorner(ox, oy + TILE_PX - 6);
      if (nD && nR && !nDR) drawInnerCorner(ox + TILE_PX - 6, oy + TILE_PX - 6);

      // Crisp 16-bit dirt pebble details inside the tile
      const ps = hash2D(tx * 31 + 17, tz * 13 + 7);
      if (ps > 0.35) {
        const px1 = ox + 8 + Math.floor(ps * 14);
        const py1 = oy + 8 + Math.floor(hash2D(tx + 9, tz + 41) * 14);
        px(px1, py1, 3, 2, D_LIGHT);
        px(px1 + 1, py1 + 2, 2, 1, D_DARK);
      }
      if (ps < 0.55) {
        const px2 = ox + 6 + Math.floor(hash2D(tx + 53, tz + 11) * 16);
        const py2 = oy + 6 + Math.floor(hash2D(tx + 19, tz + 67) * 16);
        px(px2, py2, 2, 2, D_DARK);
      }

      // Biome-matched Flagstones along center path tiles (never blue slate on sand/lava!)
      if ((tx + tz * 2) % 3 === 0 && (nU || nD) && (nL || nR)) {
        const sx = ox + 7 + Math.floor(hash2D(tx * 7, tz * 13) * 6);
        const sy = oy + 8 + Math.floor(hash2D(tx * 11, tz * 5) * 6);
        px(sx - 1, sy, 14, 9, pal.flagRim);
        px(sx, sy - 1, 12, 11, pal.flagRim);
        px(sx, sy, 12, 9, pal.flagMid);
        px(sx + 1, sy + 1, 9, 3, pal.flagHi);
        px(sx + 2, sy + 1, 5, 1, pal.flagSpec);
        px(sx + 2, sy + 7, 9, 2, pal.flagShade);
        px(sx + 6, sy + 4, 2, 2, pal.flagShade);
      }
    };

    function nT_or(b) { return b; }

    // -------------------------------------------------------------------------
    // 2. RENDER ALL 40x24 CRISP PIXEL TILES (LAND + AUTOTILED SHORELINE + WATER!)
    // -------------------------------------------------------------------------
    const isWaterTile = (tx, tz) => {
      // Clamp tz so top & bottom edges never register as fake land!
      const cTz = Math.max(0, Math.min(MAP_ROWS - 1, tz));
      if (tx < 0) return false;
      if (tx >= MAP_COLS) return true;
      return tx >= SHORE_COL_BY_ROW[cTz];
    };

    for (let tz = 0; tz < MAP_ROWS; tz++) {
      const shoreTx = SHORE_COL_BY_ROW[tz];
      for (let tx = 0; tx < MAP_COLS; tx++) {
        const ox = tx * TILE_PX;
        const oy = tz * TILE_PX;

        if (tx >= shoreTx) {
          // 4-ZONE STEPPED 16-BIT WATER DEPTH BANDS (Synced 1:1 with LakePopulation.getDepthZone!)
          // Zone 0: Shallows (< 7.2) | Zone 1: Mid-Depth (7.2–11.8) | Zone 2: Deep (11.8–15.8) | Zone 3: Abyss (>= 15.8)
          const smoothShoreAtY = (py) => {
            const rowF = Math.max(0, Math.min(MAP_ROWS - 1.001, py / TILE_PX));
            const r0 = Math.floor(rowF);
            const r1 = Math.min(MAP_ROWS - 1, r0 + 1);
            const frac = rowF - r0;
            return (SHORE_COL_BY_ROW[r0] * (1 - frac) + SHORE_COL_BY_ROW[r1] * frac) * TILE_PX;
          };

          for (let ly = 0; ly < TILE_PX; ly += 2) {
            const wy = oy + ly;
            const worldZ = wy / TILE_PX - MAP_ROWS * 0.5;
            const southPull = worldZ > 1.8 ? Math.min(2.4, (worldZ - 1.8) * 0.35) : 0;
            const shorePx = smoothShoreAtY(wy);
            const waveCurve = Math.sin(wy * 0.022) * 11 + Math.cos(wy * 0.011) * 7;
            for (let lx = 0; lx < TILE_PX; lx += 2) {
              const wx = ox + lx;
              const dTiles = (wx - shorePx + waveCurve) / TILE_PX + southPull;
              const bayer = (((wx >> 1) + (wy >> 1)) & 1) === 0;
              let col = W_SHALLOW;
              if (dTiles >= 15.96) col = W_DEEP_SEA;
              else if (dTiles >= 15.64) col = bayer ? W_DEEP_SEA : W_MID_B;
              else if (dTiles >= 11.96) col = W_MID_B;
              else if (dTiles >= 11.64) col = bayer ? W_MID_B : W_MID_A;
              else if (dTiles >= 7.36) col = W_MID_A;
              else if (dTiles >= 7.04) col = bayer ? W_MID_A : W_SHALLOW;
              px(wx, wy, 2, 2, col);
            }
          }

          const distShore = tx - shoreTx;
          const tileWorldZ = tz - MAP_ROWS * 0.5;
          const tileDepth = distShore + (tileWorldZ > 1.8 ? Math.min(2.4, (tileWorldZ - 1.8) * 0.35) : 0);

          // Subtle shallow sunlit sandy ripples on Zone 0 Shallows tiles
          if (tileDepth < 6.5 && (tx + tz) % 2 === 0) {
            px(ox + 6, oy + 10, 10, 2, W_SHAL_HI);
            px(ox + 16, oy + 22, 8, 2, W_SHAL_HI);
          }

          // Organic 16-bit underwater shelf/trench depth shading in Zone 2 (Deep) & Zone 3 (Abyss)
          if (tileDepth >= 12.2) {
            const hDepth = hash2D(tx * 19 + 5, tz * 23 + 11);
            if (hDepth > 0.52) {
              const sw = 12 + Math.floor(hDepth * 10);
              const sh = 6 + Math.floor(hash2D(tx + 7, tz + 3) * 6);
              const sx0 = ox + 4 + Math.floor(hash2D(tx + 3, tz + 17) * (TILE_PX - sw - 4));
              const sy0 = oy + 4 + Math.floor(hash2D(tx + 11, tz + 5) * (TILE_PX - sh - 4));
              const trenchCol = tileDepth >= 16.0 ? W_DEEP_TRENCH : pal.wMidTrench;
              px(sx0, sy0, sw, sh, trenchCol);
              px(sx0 + 2, sy0 - 2, sw - 4, 2, trenchCol);
              px(sx0 + 2, sy0 + sh, sw - 4, 2, trenchCol);
            }
          }

          // Crisp submerged bank drop shadow along ALL water edges touching land (left, top, bottom, corners!)
          const landL = !isWaterTile(tx - 1, tz);
          const landT = !isWaterTile(tx, tz - 1);
          const landB = !isWaterTile(tx, tz + 1);
          const landTL = !isWaterTile(tx - 1, tz - 1);
          const landBL = !isWaterTile(tx - 1, tz + 1);
          if (landL) {
            px(ox, oy, 3, TILE_PX, SHORE_SH1);
            px(ox + 3, oy, 2, TILE_PX, SHORE_SH2);
          }
          if (landT) {
            px(ox, oy, TILE_PX, 4, SHORE_SH1);
            px(ox, oy + 4, TILE_PX, 2, SHORE_SH2);
          }
          if (landB) {
            px(ox, oy + TILE_PX - 3, TILE_PX, 3, SHORE_SH1);
            px(ox, oy + TILE_PX - 5, TILE_PX, 2, SHORE_SH2);
          }
          if (!landL && !landT && landTL) {
            px(ox, oy, 4, 4, SHORE_SH1);
            px(ox + 4, oy, 2, 4, SHORE_SH2);
            px(ox, oy + 4, 4, 2, SHORE_SH2);
          }
          if (!landL && !landB && landBL) {
            px(ox, oy + TILE_PX - 4, 4, 4, SHORE_SH1);
            px(ox + 4, oy + TILE_PX - 4, 2, 4, SHORE_SH2);
          }
        } else {
          if (isPath[tz][tx] === 1) {
            drawAutotiledDirt(tx, tz);
          } else {
            drawGrassTile(tx, tz);
          }

          // FULL 16-BIT AUTOTILED SHORELINE & ISLAND BANK BORDERS & ROUNDED CORNERS!
          const wE  = isWaterTile(tx + 1, tz);
          const wW  = isWaterTile(tx - 1, tz);
          const wS  = isWaterTile(tx, tz + 1);
          const wN  = isWaterTile(tx, tz - 1);
          const wSE = isWaterTile(tx + 1, tz + 1);
          const wNE = isWaterTile(tx + 1, tz - 1);
          const BANK_HI = pal.bankHi;

          // East (Right) 3D-Feel Vertical Earthen Shoreline Bank (8px rocky cliff + overhanging grass!)
          if (wE) {
            px(ox + TILE_PX - 10, oy, 2, TILE_PX, G_DARK);
            px(ox + TILE_PX - 8, oy, 2, TILE_PX, BANK_HI);
            px(ox + TILE_PX - 6, oy, 4, TILE_PX, BANK_SOIL);
            px(ox + TILE_PX - 2, oy, 2, TILE_PX, BANK_DARK);
            for (let sy = 2; sy < TILE_PX; sy += 6) {
              px(ox + TILE_PX - 10, oy + sy, 3, 3, G_SHADE);
              if (sy % 12 === 2) px(ox + TILE_PX - 6, oy + sy + 1, 2, 2, BANK_DARK);
            }
          }

          // South (Bottom) 3/4-View Earthy Bank Cliff Lip (10px vertical rocky face + hanging grass!)
          if (wS) {
            px(ox, oy + TILE_PX - 11, TILE_PX, 2, G_DARK);
            px(ox, oy + TILE_PX - 9, TILE_PX, 2, BANK_HI);
            px(ox, oy + TILE_PX - 7, TILE_PX, 5, BANK_SOIL);
            px(ox, oy + TILE_PX - 2, TILE_PX, 2, BANK_DARK);
            for (let sx = 2; sx < TILE_PX; sx += 6) {
              px(ox + sx, oy + TILE_PX - 10, 3, 3, G_DARK);
              if (sx % 12 === 2) px(ox + sx + 1, oy + TILE_PX - 6, 2, 2, BANK_DARK);
            }
          }

          // North (Top) Upper Shoreline Rim
          if (wN) {
            px(ox, oy, TILE_PX, 2, BANK_DARK);
            px(ox, oy + 2, TILE_PX, 2, BANK_SOIL);
            px(ox, oy + 4, TILE_PX, 2, G_DARK);
            for (let sx = 3; sx < TILE_PX; sx += 6) {
              px(ox + sx, oy + 4, 2, 2, G_SHADE);
            }
          }

          // Outer Rounded Pixel-Art Corners (East+South & East+North)
          if (wE && wS) {
            // Carve crisp 6x6 rounded water corner + wrap dark bank border cleanly around the curve
            px(ox + TILE_PX - 4, oy + TILE_PX - 4, 4, 4, W_SHALLOW);
            px(ox + TILE_PX - 6, oy + TILE_PX - 2, 2, 2, W_SHALLOW);
            px(ox + TILE_PX - 2, oy + TILE_PX - 6, 2, 2, W_SHALLOW);
            px(ox + TILE_PX - 6, oy + TILE_PX - 6, 2, 2, BANK_SOIL);
            px(ox + TILE_PX - 4, oy + TILE_PX - 6, 2, 2, BANK_DARK);
            px(ox + TILE_PX - 6, oy + TILE_PX - 4, 2, 2, BANK_DARK);
            px(ox + TILE_PX - 8, oy + TILE_PX - 8, 2, 2, G_DARK);
          }
          if (wE && wN) {
            px(ox + TILE_PX - 4, oy, 4, 4, W_SHALLOW);
            px(ox + TILE_PX - 6, oy, 2, 2, W_SHALLOW);
            px(ox + TILE_PX - 2, oy + 4, 2, 2, W_SHALLOW);
            px(ox + TILE_PX - 6, oy + 4, 2, 2, BANK_SOIL);
            px(ox + TILE_PX - 4, oy + 4, 2, 2, BANK_DARK);
            px(ox + TILE_PX - 6, oy + 2, 2, 2, BANK_DARK);
          }
          if (wW && wS) {
            px(ox, oy + TILE_PX - 4, 4, 4, W_MID_A);
            px(ox + 4, oy + TILE_PX - 2, 2, 2, W_MID_A);
            px(ox, oy + TILE_PX - 6, 2, 2, W_MID_A);
            px(ox + 4, oy + TILE_PX - 6, 2, 2, BANK_SOIL);
            px(ox + 2, oy + TILE_PX - 6, 2, 2, BANK_DARK);
            px(ox + 4, oy + TILE_PX - 4, 2, 2, BANK_DARK);
          }
          if (wW && wN) {
            px(ox, oy, 4, 4, W_MID_A);
            px(ox + 4, oy, 2, 2, W_MID_A);
            px(ox, oy + 4, 2, 2, W_MID_A);
            px(ox + 4, oy + 4, 2, 2, BANK_SOIL);
            px(ox + 2, oy + 4, 2, 2, BANK_DARK);
            px(ox + 4, oy + 2, 2, 2, BANK_DARK);
          }

          // Inner Concave Corners (where diagonal neighbor is water -> crisp soil/grass corner bevel!)
          if (!wE && !wS && wSE) {
            px(ox + TILE_PX - 2, oy + TILE_PX - 2, 2, 2, BANK_DARK);
            px(ox + TILE_PX - 4, oy + TILE_PX - 2, 2, 2, BANK_SOIL);
            px(ox + TILE_PX - 2, oy + TILE_PX - 4, 2, 2, BANK_SOIL);
            px(ox + TILE_PX - 6, oy + TILE_PX - 4, 2, 2, G_DARK);
            px(ox + TILE_PX - 4, oy + TILE_PX - 6, 2, 2, G_DARK);
          }
          if (!wE && !wN && wNE) {
            px(ox + TILE_PX - 2, oy, 2, 2, BANK_DARK);
            px(ox + TILE_PX - 4, oy, 2, 2, BANK_SOIL);
            px(ox + TILE_PX - 2, oy + 2, 2, 2, BANK_SOIL);
            px(ox + TILE_PX - 6, oy + 2, 2, 2, G_DARK);
            px(ox + TILE_PX - 4, oy + 4, 2, 2, G_DARK);
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // 2.5. ORGANIC IRREGULAR OVAL TOP-RIGHT ROCKY ISLET (Auto-Fisher Island!)
    //      Replaces rigid square tiles with rounded grass overhang, 3D earthen/rocky
    //      cliff face, dark water shadow, pebbles & tiny pixel shrubs!
    // -------------------------------------------------------------------------
    {
      const islCx = (10.5 - MAP_MIN_X) * TILE_PX;
      const islCz = (-5.5 - MAP_MIN_Z) * TILE_PX;
      const islRx = 1.82 * TILE_PX;
      const islRz = 1.36 * TILE_PX;
      const cliffDrop = 10;

      const islRadiusAt = (dx, dy) => {
        const ang = Math.atan2(dy, dx);
        const pert = 1 + Math.sin(ang * 3 + 0.7) * 0.08 + Math.cos(ang * 5 - 0.4) * 0.05;
        return Math.hypot(dx / (islRx * pert), dy / (islRz * pert));
      };

      const bx0 = Math.max(0, Math.floor(islCx - islRx * 1.25));
      const bx1 = Math.min(W - 2, Math.ceil(islCx + islRx * 1.25));
      const by0 = Math.max(0, Math.floor(islCz - islRz * 1.25));
      const by1 = Math.min(H - 2, Math.ceil(islCz + islRz * 1.25 + cliffDrop + 12));

      // Pass A: Dark water shadow underneath the islet
      for (let y = by0; y <= by1; y += 2) {
        for (let x = bx0; x <= bx1; x += 2) {
          const rSh = islRadiusAt(x - islCx, y - (islCz + cliffDrop + 4));
          if (rSh <= 1.07) {
            px(x, y, 2, 2, rSh <= 0.96 ? SHORE_SH1 : SHORE_SH2);
          }
        }
      }

      // Pass B: 3D Rocky Earthen Cliff Wall (vertical bank face under grass)
      for (let y = by0; y <= by1; y += 2) {
        for (let x = bx0; x <= bx1; x += 2) {
          const rWall = islRadiusAt(x - islCx, y - (islCz + cliffDrop));
          if (rWall <= 1.02) {
            const rockN = hash2D(x * 13, y * 17);
            const col =
              rWall > 0.93 ? BANK_DARK :
              rockN > 0.65 ? pal.flagMid :
              rockN > 0.30 ? BANK_SOIL : pal.bankHi;
            px(x, y, 2, 2, col);
          }
        }
      }

      // Pass C: Lush Organic Grass Cap with Overhanging Rim & Tiny Pebbles/Shrubs
      for (let y = by0; y <= by1; y += 2) {
        for (let x = bx0; x <= bx1; x += 2) {
          const rTop = islRadiusAt(x - islCx, y - islCz);
          if (rTop <= 1.0) {
            const gN = hash2D(x * 19 + 3, y * 23 + 7);
            let col = G_BASE;
            if (rTop > 0.87) col = G_DARK;
            else if (gN > 0.80) col = G_LIGHT;
            else if (gN < 0.18) col = G_DARK;
            px(x, y, 2, 2, col);
          }
        }
      }

      // Small pixel pebbles & cozy grass tufts on the islet
      [
        [-28, -8, pal.flagMid], [24, 14, pal.flagMid], [-14, 18, pal.flagHi],
        [30, -10, pal.flagShade], [-34, 8, pal.flagHi],
      ].forEach(([dx, dy, c]) => {
        px(Math.round(islCx + dx), Math.round(islCz + dy), 6, 4, pal.flagRim);
        px(Math.round(islCx + dx + 1), Math.round(islCz + dy + 1), 4, 2, c);
      });
    }

    // -------------------------------------------------------------------------
    // 3. NORTH-WEST SYMMETRICAL COBBLESTONE CIRCLE PLAZA (Centered on Rift Portal!)
    // -------------------------------------------------------------------------
    const portalCx = (-8.5 - MAP_MIN_X) * TILE_PX;
    const portalCz = (-4.5 - MAP_MIN_Z) * TILE_PX;
    const plazaR = 2.45 * TILE_PX;

    for (let y = Math.floor(portalCz - plazaR - 8); y <= Math.ceil(portalCz + plazaR + 8); y += 2) {
      for (let x = Math.floor(portalCx - plazaR - 8); x <= Math.ceil(portalCx + plazaR + 8); x += 2) {
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const dx = x - portalCx;
        const dy = y - portalCz;
        const d = Math.hypot(dx, dy);
        if (d > plazaR + 6) continue;

        if (d > plazaR + 1) {
          // Dark shadowed ground transition & creeping moss tendrils around the stone plaza base!
          const ang = Math.atan2(dy, dx);
          const mossHit = Math.sin(ang * 9 + 0.5) > 0.35 && hash2D(x * 7, y * 11) > 0.35;
          px(x, y, 2, 2, mossHit ? G_DARK : 'rgba(18, 28, 24, 0.55)');
        } else if (d > plazaR - 3) {
          // Biome-harmonized stone outer border ring (never green summer moss on snow/lava/void!)
          const m = hash2D(x * 13, y * 17) > 0.62;
          const accentRing =
            biome.id === 'fjord' ? '#6c9ec4' :
            biome.id === 'chasm' ? '#7a3520' :
            biome.id === 'void'  ? '#4e337a' :
            '#2d6a3c';
          px(x, y, 2, 2, m ? accentRing : '#3a4350');
        } else if (d > plazaR - 9) {
          // Symmetrical dressed border stones around the circle
          const ang = Math.atan2(dy, dx);
          const seam = Math.abs(((ang / (Math.PI / 10)) % 1 + 1) % 1) < 0.14;
          px(x, y, 2, 2, seam ? '#4c5766' : '#96a2b2');
        } else if (d > plazaR - 17 && d < plazaR - 13) {
          // Arcane Riftwater glowing cyan-violet runic inlay ring etched into the plaza stones!
          const ang = Math.atan2(dy, dx);
          const glyph = Math.abs(Math.sin(ang * 8)) > 0.35;
          px(x, y, 2, 2, glyph ? '#4be8e2' : '#4a5a6e');
        } else {
          // Crisp interior cobblestone pavers with subtle radial stone pattern
          const row = Math.floor(y / 10);
          const col = Math.floor((x + (row % 2) * 7) / 14);
          const lx = (x + (row % 2) * 7) % 14;
          const ly = y % 10;
          if (lx < 2 || ly < 2) {
            px(x, y, 2, 2, '#545f6e');
          } else {
            const st = hash2D(col * 17 + 3, row * 29 + 7);
            const stoneCol = st > 0.65 ? '#aeb9c8' : st > 0.30 ? '#97a3b3' : '#8591a2';
            px(x, y, 2, 2, stoneCol);
          }
        }
      }
    }

    // -------------------------------------------------------------------------
    // 4. NORTH-CENTER HOMESTEAD FRONT DOORMAT (Cozy woven welcome mat before Cabin Door)
    // -------------------------------------------------------------------------
    const matX = Math.round((-1.5 - MAP_MIN_X) * TILE_PX) - 22;
    const matY = Math.round((-5.1 - MAP_MIN_Z) * TILE_PX) + 2;
    const matW = 44;
    const matH = 20;
    // Soft ground shadow beneath doormat
    px(matX - 1, matY + matH, matW + 2, 2, 'rgba(38, 24, 15, 0.42)');
    // Short woven side fringe tassels (left & right)
    for (let fy = matY + 2; fy < matY + matH - 2; fy += 4) {
      px(matX - 3, fy, 3, 2, '#b98f5c');
      px(matX - 2, fy + 1, 2, 1, '#8c6438');
      px(matX + matW, fy, 3, 2, '#b98f5c');
      px(matX + matW, fy + 1, 2, 1, '#8c6438');
    }
    // Crisp dark stitched outer border
    px(matX - 1, matY - 1, matW + 2, matH + 2, '#422218');
    // Warm crimson/terracotta fabric trim
    px(matX, matY, matW, matH, '#8c342b');
    px(matX, matY, matW, 2, '#a94438');
    px(matX, matY + matH - 2, matW, 2, '#69241d');
    // Coir / burlap woven center field
    px(matX + 4, matY + 3, matW - 8, matH - 6, '#c79a62');
    // Subtle pixel-art woven fiber texture & inner stitching
    for (let wy = matY + 4; wy < matY + matH - 4; wy += 2) {
      for (let wx = matX + 5; wx < matX + matW - 5; wx += 4) {
        const alt = ((wx + wy) >> 1) % 2 === 0;
        px(wx, wy, 2, 1, alt ? '#d8b07a' : '#b2834c');
      }
    }
    // Classic small geometric center motif (subtle dark weave diamond + flanking bars)
    const mcx = matX + Math.floor(matW / 2);
    const mcy = matY + Math.floor(matH / 2);
    px(mcx - 10, mcy - 1, 5, 2, '#7a3026');
    px(mcx + 5, mcy - 1, 5, 2, '#7a3026');
    px(mcx - 2, mcy - 2, 4, 4, '#7a3026');
    px(mcx - 1, mcy - 1, 2, 2, '#dfb882');

    // -------------------------------------------------------------------------
    // 5. LOOT CHEST ROUND STONE PEDESTAL (Raised circular stone plinth beneath Loot Chest)
    // -------------------------------------------------------------------------
    const chestCx = Math.round((0.35 - MAP_MIN_X) * TILE_PX);
    const chestCz = Math.round((-3.65 - MAP_MIN_Z) * TILE_PX);
    const pedCy = chestCz - 6;
    const pedRx = 28;
    const pedRy = 18;
    const pedH = 6; // raised stone pedestal front riser height

    // 5a. Soft cast shadow beneath the round pedestal
    for (let y = pedCy - pedRy; y <= pedCy + pedRy + pedH + 4; y += 2) {
      for (let x = chestCx - pedRx - 4; x <= chestCx + pedRx + 4; x += 2) {
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const nd = Math.hypot((x - chestCx) / (pedRx + 3), (y - (pedCy + pedH + 2)) / (pedRy + 1));
        if (nd <= 1.0) {
          px(x, y, 2, 2, 'rgba(30, 26, 22, 0.34)');
        }
      }
    }

    // 5b. Cylindrical stone riser side wall (gives crisp 3D raised plinth thickness)
    for (let dy = pedH; dy >= 1; dy -= 2) {
      for (let y = pedCy - pedRy + dy - 2; y <= pedCy + pedRy + dy + 2; y += 2) {
        for (let x = chestCx - pedRx - 2; x <= chestCx + pedRx + 2; x += 2) {
          if (x < 0 || x >= W || y < 0 || y >= H) continue;
          const dx = x - chestCx;
          const ly = y - (pedCy + dy);
          if (ly < 0) continue; // only lower/front half forms the visible side wall
          const nd = Math.hypot(dx / (pedRx + 2), ly / (pedRy + 2));
          if (nd > 1.0) continue;
          const ndInner = Math.hypot(dx / pedRx, ly / pedRy);
          if (ndInner > 1.0) {
            px(x, y, 2, 2, '#39404d');
          } else {
            const ang = Math.atan2(ly, dx);
            const seam = Math.abs(((ang / (Math.PI / 6)) % 1 + 1) % 1) < 0.13;
            const col = seam ? '#434b59' : (dy >= pedH - 1 ? '#535c6b' : '#6b7585');
            px(x, y, 2, 2, col);
          }
        }
      }
    }

    // 5c. Top circular dressed stone surface with radial curb blocks & inner medallion
    for (let y = pedCy - pedRy - 2; y <= pedCy + pedRy + 2; y += 2) {
      for (let x = chestCx - pedRx - 2; x <= chestCx + pedRx + 2; x += 2) {
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const dx = x - chestCx;
        const dy = y - pedCy;
        const ndOuter = Math.hypot(dx / (pedRx + 2), dy / (pedRy + 2));
        if (ndOuter > 1.0) continue;
        const nd = Math.hypot(dx / pedRx, dy / pedRy);

        if (nd > 1.0) {
          // Crisp dark stone rim outline
          px(x, y, 2, 2, '#39404d');
        } else if (nd > 0.66) {
          // Outer ring of wedge-cut border stones
          const ang = Math.atan2(dy, dx);
          const seam = Math.abs(((ang / (Math.PI / 6)) % 1 + 1) % 1) < 0.11;
          if (seam) {
            px(x, y, 2, 2, '#555f6e');
          } else if (dy < -pedRy * 0.42 && nd > 0.84) {
            // Sunlit upper-front bevel highlight
            px(x, y, 2, 2, '#c0cad6');
          } else {
            const seg = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 12);
            px(x, y, 2, 2, seg % 2 === 0 ? '#9faab8' : '#909baa');
          }
        } else if (nd > 0.58) {
          // Crisp circular inner mortar groove
          px(x, y, 2, 2, '#5a6473');
        } else {
          // Flat center stone pad beneath the chest
          const st = hash2D(x * 13 + 5, y * 19 + 3);
          const col = st > 0.72 ? '#adb8c6' : st > 0.30 ? '#98a3b2' : '#8b96a6';
          px(x, y, 2, 2, col);
        }
      }
    }

    const terrainTex = canvasToPixelTexture(canvas, 1, 1, false);
    terrainTex.userData.disposeOnClear = true;
    return {
      texture: terrainTex,
      centerX: 0,
      centerZ: 0,
      width: MAP_COLS,
      depth: MAP_ROWS,
    };
  }

  buildBiome(biome, hasCrateLoot = false, opts = {}) {
    this.clearWorld();
    this.currentBiome = biome;
    this.chestIsUnlocked = Boolean(opts.chestUnlocked);
    this.boatIsUnlocked = Boolean(opts.boatUnlocked);
    this.scene.background = new THREE.Color(biome.skyBg);

    const isTutorial = biome.id === 'peninsula';
    const s2 = this.catalog.sheet2;
    const s1 = this.catalog.sheet1;
    const custom = this.catalog.custom;
    const ex = this.catalog.extra || {};
    const bm = this.catalog.biomes || {};
    const biomeTint = biome.tint || '#ffffff';

    // Stitch any 1-bay biome pier PNG into a seamless 2-bay horizontal pier matching DOCK_BOUNDS!
    const getBiomeDockSprite = () => {
      const rawPier =
        biome.id === 'marsh' ? bm.marsh_pier :
        biome.id === 'fjord' ? bm.fjord_pier :
        biome.id === 'atoll' ? bm.atoll_pier :
        biome.id === 'chasm' ? bm.chasm_pier :
        biome.id === 'void'  ? bm.void_pier  :
        null;
      if (!rawPier || !rawPier.canvas) return custom?.woodenDock || null;
      const src = rawPier.canvas;
      const sw = src.width;
      const sh = src.height;
      // Crop out top ~29% upper ramp/steps and trim inner seam edge cleanly so 2 bays stitch without twin center posts!
      const cropY = Math.round(sh * 0.29);
      const cropH = sh - cropY;
      const trim = Math.round(sw * 0.11);
      const halfW = sw - trim;
      const pc = document.createElement('canvas');
      pc.width = halfW * 2;
      pc.height = cropH;
      const pctx = pc.getContext('2d');
      pctx.imageSmoothingEnabled = false;
      pctx.drawImage(src, 0, cropY, halfW, cropH, 0, 0, halfW, cropH);
      pctx.drawImage(src, trim, cropY, halfW, cropH, halfW, 0, halfW, cropH);
      const pierTex = canvasToPixelTexture(pc, 1, 1, false);
      pierTex.userData.disposeOnClear = true;
      return {
        canvas: pc,
        texture: pierTex,
        width: pc.width,
        height: pc.height,
      };
    };
    const activeDockSprite = getBiomeDockSprite();

    // =========================================================================
    // LAYER 0: CRISP 40x24 TILED PIXEL-ART TERRAIN & STEPPED WATER BANDS
    // Modular Hook: drop a pre-painted 1280x768 PNG at public/assets/terrain_<biomeId>.png
    // to seamlessly replace the procedural terrain without affecting water foam or lighting!
    // =========================================================================
    const tiledMap = this.buildTiledTerrainCanvas(biome, isTutorial);
    if (tiledMap.texture) {
      tiledMap.texture.minFilter = THREE.NearestFilter;
      tiledMap.texture.magFilter = THREE.NearestFilter;
      tiledMap.texture.generateMipmaps = false;
    }
    const mapGeo = new THREE.PlaneGeometry(tiledMap.width, tiledMap.depth);
    mapGeo.rotateX(-Math.PI / 2);
    const mapMat = new THREE.MeshBasicMaterial({
      map: tiledMap.texture,
      depthTest: false,
      depthWrite: false,
    });
    const mapMesh = new THREE.Mesh(mapGeo, mapMat);
    mapMesh.position.set(tiledMap.centerX, 0.0, tiledMap.centerZ);
    mapMesh.renderOrder = 0;
    mapMesh.frustumCulled = false;
    this.worldGroup.add(mapMesh);
    this.tryLoadExternalTerrainOverride(biome?.id || 'peninsula', mapMat);

    // =========================================================================
    // LAYER 1.2: SUBMERGED POND-BED DECOR (BELOW FISH SILHOUETTES & WATER FOAM!)
    // =========================================================================
    const placeSubmerged = (spr, h, x, z, opacity = 0.78, tint = '#b8f4f2', order = 7) => {
      if (!spr) return null;
      const qSpr = quantizeSpriteToPPU(spr, h, UNIFIED_PPU);
      if (qSpr.texture) {
        qSpr.texture.minFilter = THREE.NearestFilter;
        qSpr.texture.magFilter = THREE.NearestFilter;
        qSpr.texture.generateMipmaps = false;
      }
      const w = h * (qSpr.width / Math.max(1, qSpr.height));
      const mat = new THREE.MeshBasicMaterial({
        map: qSpr.texture,
        color: new THREE.Color(tint),
        transparent: true,
        opacity,
        depthTest: false,
        depthWrite: false,
      });
      // Compensate camera pitch so flat underwater sprites render at true 1:1 square pixel aspect!
      const geo = new THREE.PlaneGeometry(w, h / CAM_SIN_PITCH);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.06, z);
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      this.worldGroup.add(mesh);
      return { mesh, mat };
    };

    // Biome-harmonized submerged pond-bed decor (well clear of moored rowboat at x=4.55, z=3.15!)
    const SUBMERGED_TINTS = {
      peninsula: { shallow: '#469c9e', mid: '#0b2f45', kelp: '#43968e', kelpDeep: '#103f57' },
      marsh:     { shallow: '#3a8c6c', mid: '#09241e', kelp: '#3b8c6b', kelpDeep: '#0c332b' },
      fjord:     { shallow: '#589ec7', mid: '#0c274a', kelp: '#5196bf', kelpDeep: '#11335c' },
      atoll:     { shallow: '#45b8b4', mid: '#0b384f', kelp: '#44b5ae', kelpDeep: '#0f485e' },
      chasm:     { shallow: '#b86434', mid: '#360d0a', kelp: null,      kelpDeep: null },
      void:      { shallow: '#6b65c4', mid: '#120b3b', kelp: null,      kelpDeep: null },
    };
    const subTint = SUBMERGED_TINTS[biome.id] || SUBMERGED_TINTS.peninsula;

    // Shallow Zone (strictly clear of the boat mooring zone z=2.2..4.2, x=3.2..6.0!)
    if (ex.underwater_driftwood && biome.id !== 'chasm' && biome.id !== 'void') {
      placeSubmerged(ex.underwater_driftwood, 1.30, getShoreX(6.1) + 3.4, 6.1, 0.78, subTint.shallow, 7);
    }
    if (ex.sunken_bottle_skull && biome.id !== 'chasm') {
      placeSubmerged(ex.sunken_bottle_skull, 0.90, getShoreX(-4.6) + 2.6, -4.6, 0.80, subTint.shallow, 7);
    }
    if (ex.sunken_anchor && biome.id !== 'chasm') {
      placeSubmerged(ex.sunken_anchor, 1.18, getShoreX(-2.8) + 4.1, -2.8, 0.76, subTint.shallow, 7);
    }
    // Mid-Depth Line: subtle dark underwater rocks & seabed silhouettes matched to biome water
    if (ex.underwater_rocks) {
      placeSubmerged(ex.underwater_rocks, 1.55, getShoreX(-3.5) + 6.4, -3.5, 0.32, subTint.mid, 7);
      placeSubmerged(ex.underwater_rocks, 1.45, getShoreX(-6.4) + 6.1, -6.4, 0.28, subTint.mid, 7);
      placeSubmerged(ex.underwater_rocks, 1.60, getShoreX(6.4) + 6.5, 6.4, 0.30, subTint.mid, 7);
    }
    if (ex.sunken_chest && biome.id !== 'chasm') {
      placeSubmerged(ex.sunken_chest, 1.12, getShoreX(-1.1) + 7.6, -1.1, 0.30, subTint.mid, 7);
    }
    if (ex.kelp_1 && ex.kelp_2 && subTint.kelp) {
      [
        [getShoreX(-6.8) + 2.15, -6.8, 1.08, 1, 0.76, subTint.kelp],
        [getShoreX(-4.8) + 3.00, -4.8, 1.05, 0, 0.78, subTint.kelp],
        [getShoreX(-2.2) + 2.35, -2.2, 1.12, 0, 0.78, subTint.kelp],
        [getShoreX(6.8) + 2.25,   6.8, 1.12, 0, 0.76, subTint.kelp],
        [getShoreX(1.8) + 6.80,   1.8, 1.10, 1, 0.38, subTint.kelpDeep],
        [getShoreX(-3.8) + 7.10, -3.8, 1.08, 0, 0.35, subTint.kelpDeep],
        [getShoreX(5.4) + 6.90,   5.4, 1.14, 1, 0.35, subTint.kelpDeep],
      ].forEach(([kx, kz, kh, phase, op, tintCol]) => {
        const entry = placeSubmerged(ex.kelp_1, kh, kx, kz, op, tintCol, 8);
        if (entry) this.kelpEntries.push({ mat: entry.mat, phase });
      });
    }

    // =========================================================================
    // LAYER 1.5: NATURAL FOREST CLEARING BORDER (Zero stamped cliff seams!)
    // =========================================================================
    // Map edges are enclosed organically by dense, multi-layered forest canopy,
    // boulders, and bushes in Layer 4, paired with tight camera & walk clamping.

    // =========================================================================
    // LAYER 1.8: CRISP PIXEL-ART WOODEN PIER SHADOW OVER WATER
    // =========================================================================
    if (custom?.woodenDock) {
      const dockW = DOCK_BOUNDS.maxX - DOCK_BOUNDS.minX + 0.16;
      const dockH = dockW * (custom.woodenDock.height / custom.woodenDock.width);
      this.worldGroup.add(this.createDockPixelShadowMesh(dockW, dockH));
    }

    // =========================================================================
    // LAYER 2: ANIMATED 2-FRAME PIXEL-ART WATER FOAM & WAVE SURFACE (NearestFilter!)
    // =========================================================================
    this.waterFoamFrames = this.buildAnimatedWaterOverlayFrames(biome);
    const foamGeo = new THREE.PlaneGeometry(MAP_COLS, MAP_ROWS);
    foamGeo.rotateX(-Math.PI / 2);
    const foamMat = new THREE.MeshBasicMaterial({
      map: this.waterFoamFrames[0],
      transparent: true,
      opacity: 1.0,
      depthTest: false,
      depthWrite: false,
    });
    this.waterFoamMesh = new THREE.Mesh(foamGeo, foamMat);
    this.waterFoamMesh.position.set(0, 0.15, 0);
    this.waterFoamMesh.renderOrder = 20;
    this.waterFoamMesh.frustumCulled = false;
    this.worldGroup.add(this.waterFoamMesh);

    // =========================================================================
    // LAYER 2.5: BIOME SHALLOW WATER PROPS (Lilypads / Ice Floes / Coral Reefs / Lava Rocks / Crystals!)
    // =========================================================================
    if (biome.id === 'fjord' && bm.fjord_ice_floe) {
      [
        { xOff: 1.85, z: -7.6, h: 0.92 },
        { xOff: 2.45, z: -4.4, h: 1.05 },
        { xOff: 1.70, z: -2.2, h: 0.85 },
        { xOff: 2.30, z: 5.8,  h: 0.96 },
        { xOff: 1.80, z: 7.9,  h: 0.88 },
      ].forEach((fl) => {
        const lx = getShoreX(fl.z) + fl.xOff;
        this.placeSprite(bm.fjord_ice_floe, fl.h, lx, 0.16, fl.z, { castShadow: false, customRenderOrder: 22 });
      });
    } else if (biome.id === 'atoll' && bm.atoll_coral) {
      [
        { xOff: 1.75, z: -6.8, h: 1.08 },
        { xOff: 2.55, z: -4.2, h: 1.15 },
        { xOff: 1.95, z: -2.1, h: 0.96 },
        { xOff: 2.25, z: 5.5,  h: 1.10 },
        { xOff: 1.65, z: 7.6,  h: 1.02 },
      ].forEach((cr) => {
        const lx = getShoreX(cr.z) + cr.xOff;
        this.placeSprite(bm.atoll_coral, cr.h, lx, 0.16, cr.z, { castShadow: false, customRenderOrder: 22 });
      });
    } else if (biome.id === 'chasm' && bm.chasm_lava_rock) {
      [
        { xOff: 2.00, z: -6.4, h: 1.05 },
        { xOff: 2.65, z: -3.8, h: 1.18 },
        { xOff: 1.85, z: -1.9, h: 0.95 },
        { xOff: 2.35, z: 5.6,  h: 1.12 },
        { xOff: 1.80, z: 7.8,  h: 1.00 },
      ].forEach((lr) => {
        const lx = getShoreX(lr.z) + lr.xOff;
        this.placeSprite(bm.chasm_lava_rock, lr.h, lx, 0.16, lr.z, { castShadow: false, customRenderOrder: 22 });
      });
    } else if (biome.id === 'void' && bm.void_crystal) {
      [
        { xOff: 2.15, z: -6.6, h: 0.98 },
        { xOff: 1.80, z: -3.9, h: 1.08 },
        { xOff: 2.55, z: -1.8, h: 0.92 },
        { xOff: 2.10, z: 5.8,  h: 1.04 },
        { xOff: 1.75, z: 7.9,  h: 0.96 },
      ].forEach((vc) => {
        const lx = getShoreX(vc.z) + vc.xOff;
        this.placeSprite(bm.void_crystal, vc.h, lx, 0.16, vc.z, { castShadow: false, customRenderOrder: 22 });
        // Subtle cosmic crystal glow on the water crystals!
        if (!this._pendingBiomeCrystalGlows) this._pendingBiomeCrystalGlows = [];
        this._pendingBiomeCrystalGlows.push({ x: lx, y: 0.45, z: vc.z, color: 0xc060ff, w: 2.6, h: 2.2, nightOp: 0.46, duskOp: 0.28, dayOp: 0.16 });
      });
    } else if (custom?.lilyPadLotus && custom?.lilyPadPlain) {
      [
        { spr: custom.lilyPadPlain, xOff: 1.45, z: -8.2, h: 0.68 },
        { spr: custom.lilyPadLotus, xOff: 2.35, z: -6.8, h: 0.84 },
        { spr: custom.lilyPadLotus, xOff: 1.55, z: -4.2, h: 0.86 },
        { spr: custom.lilyPadPlain, xOff: 2.05, z: -2.4, h: 0.64 },
        { spr: custom.lilyPadLotus, xOff: 1.65, z: 6.2,  h: 0.84 },
        { spr: custom.lilyPadPlain, xOff: 2.40, z: 7.5,  h: 0.68 },
        { spr: custom.lilyPadLotus, xOff: 1.50, z: 8.6,  h: 0.82 },
      ].forEach((lp) => {
        const lx = getShoreX(lp.z) + lp.xOff;
        this.placeSprite(lp.spr, lp.h, lx, 0.16, lp.z, {
          castShadow: false,
          customRenderOrder: 22,
        });
      });
      if (biome.id === 'marsh' && bm.marsh_log) {
        [
          { xOff: 2.55, z: -4.8, h: 0.96 },
          { xOff: 2.30, z: 5.4,  h: 0.92 },
        ].forEach((lg) => {
          this.placeSprite(bm.marsh_log, lg.h, getShoreX(lg.z) + lg.xOff, 0.16, lg.z, {
            castShadow: false,
            customRenderOrder: 22,
          });
        });
      }
    }
    // Extra north & south shoreline reeds & mossy pebbles ONLY in temperate/marsh biomes (not in lava/snow/void!)
    if (ex.cattails && (biome.id === 'peninsula' || biome.id === 'marsh')) {
      [
        { xOff: 0.55, z: -8.4, h: 1.05 },
        { xOff: 0.65, z: -6.4, h: 1.12 },
        { xOff: 0.55, z: -5.1, h: 1.02 },
        { xOff: 0.60, z: 7.2,  h: 1.10 },
        { xOff: 0.50, z: 8.5,  h: 1.04 },
      ].forEach((ct) => {
        const cx = getShoreX(ct.z) + ct.xOff;
        this.placeSprite(ex.cattails, ct.h, cx, 0.18, ct.z, {
          castShadow: false,
          customRenderOrder: 100 + Math.round((ct.z + 20) * 10),
        });
      });
    }
    if (ex.mossy_pebbles && (biome.id === 'peninsula' || biome.id === 'marsh')) {
      [
        { xOff: -0.55, z: -7.6, h: 0.62 },
        { xOff: -0.60, z: -5.8, h: 0.58 },
        { xOff: -0.55, z: 6.6,  h: 0.64 },
        { xOff: -0.65, z: 8.2,  h: 0.60 },
      ].forEach((mp) => {
        const mx = getShoreX(mp.z) + mp.xOff;
        this.placeSprite(ex.mossy_pebbles, mp.h, mx, 0.28, mp.z, {
          castShadow: false,
          customRenderOrder: RENDER_LAYERS.GROUND_DECALS,
        });
      });
    }

    // =========================================================================
    // LAYER 3: WOODEN PIER FIRMLY ANCHORED INTO FLAT BANK (IDENTICAL LAYOUT ACROSS ALL 6 BIOMES!)
    // =========================================================================
    if (activeDockSprite) {
      const dockW = DOCK_BOUNDS.maxX - DOCK_BOUNDS.minX + 0.16;
      const dockScreenH = dockW * (activeDockSprite.height / activeDockSprite.width);
      const qDock = quantizeSpriteToPPU(activeDockSprite, dockScreenH, UNIFIED_PPU);
      const dockGeo = new THREE.PlaneGeometry(dockW, dockScreenH / CAM_SIN_PITCH);
      dockGeo.rotateX(-Math.PI / 2);
      const dockMesh = new THREE.Mesh(
        dockGeo,
        new THREE.MeshBasicMaterial({
          map: qDock.texture,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        })
      );
      dockMesh.position.set((DOCK_BOUNDS.minX + DOCK_BOUNDS.maxX) * 0.5, 0.245, 1.30);
      dockMesh.renderOrder = 34;
      dockMesh.frustumCulled = false;
      this.worldGroup.add(dockMesh);
    }

    // Reserve clean buffer zone around the entire Wooden Pier entrance so NO rock/reed/bush ever overlaps planks!
    this.registerFootprint(2.0, 1.0, 1.6, 2.0);

    // =========================================================================
    // LAYER 4: DETERMINISTIC NON-OVERLAPPING LANDMARKS, FOREST & NATURE PROPS
    // =========================================================================
    // 1. North-West Plaza: Rune Rift Portal centered on Symmetrical Cobblestone Circle!
    const vortexFrames = s2.portal.vortexFrames;
    if (vortexFrames && vortexFrames.length > 0) {
      this.vortexSpriteMat = new THREE.SpriteMaterial({
        map: vortexFrames[0].texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const vortexSpr = new THREE.Sprite(this.vortexSpriteMat);
      vortexSpr.center.set(0.5, 0.02);
      vortexSpr.scale.set(3.25, 3.25, 1);
      vortexSpr.position.set(-8.5, 0.82, -5.02);
      vortexSpr.renderOrder = 100 + Math.round((-5.0 + 20) * 10) - 1;
      vortexSpr.frustumCulled = false;
      this.worldGroup.add(vortexSpr);
    }
    this.placeSprite(s2.portal.arch, 4.35, -8.5, 0.30, -5.0, {
      renderBias: 1,
      shadowScale: 1.05,
      footprint: { rx: 2.35, rz: 1.25 },
      addCollider: true,
    });
    if (s2.portal.monolith) {
      this.placeSprite(s2.portal.monolith, 2.25, -10.85, 0.30, -4.1, {
        shadowScale: 0.78,
        footprint: { rx: 0.65, rz: 0.55 },
        addCollider: true,
      });
      this.placeSprite(s2.portal.monolith, 2.25, -6.15, 0.30, -4.1, {
        flipX: true,
        shadowScale: 0.78,
        footprint: { rx: 0.65, rz: 0.55 },
        addCollider: true,
      });
    }

    // 2. North-Center Homestead: Biome-Specific Angler's Cabin on Clean Flat Yard
    const cabinSpr =
      biome.id === 'marsh' && bm.marsh_cabin ? bm.marsh_cabin :
      biome.id === 'fjord' && bm.fjord_cabin ? bm.fjord_cabin :
      biome.id === 'atoll' && bm.atoll_cabin ? bm.atoll_cabin :
      biome.id === 'chasm' && bm.chasm_cabin ? bm.chasm_cabin :
      biome.id === 'void'  && bm.void_cabin  ? bm.void_cabin  :
      s2.props.cabinFront;
    this.placeSprite(cabinSpr, 4.85, -1.5, 0.30, -5.5, {
      shadowScale: 1.15,
      footprint: { rx: 1.80, rz: 1.15 },
      addCollider: true,
    });

    // Hanging Fish Sign above Peninsula Cabin Entrance (matches default cabin door height!)
    if (ex.fish_sign && biome.id === 'peninsula') {
      this.placeSprite(ex.fish_sign, 0.72, -1.5, 2.55, -5.42, {
        castShadow: false,
        customRenderOrder: 100 + Math.round((-5.5 + 20) * 10) + 2,
      });
    }

    // Cozy Homestead Props around Cabin (nudged clear of painted porch crates on Marsh!)
    if (ex.crate_stack) {
      const crateX = biome.id === 'marsh' ? -4.45 : -4.05;
      this.placeSprite(ex.crate_stack, 1.24, crateX, 0.30, -4.85, {
        shadowScale: 0.90,
        footprint: { rx: 0.62, rz: 0.45 },
        addCollider: true,
      });
    }
    if (ex.barrel_pair) {
      const barrelX = biome.id === 'marsh' ? 1.28 : 0.98;
      this.placeSprite(ex.barrel_pair, 1.05, barrelX, 0.30, -5.25, {
        shadowScale: 0.88,
        footprint: { rx: 0.58, rz: 0.42 },
        addCollider: true,
      });
    }
    if (ex.arrow_sign) {
      this.placeSprite(ex.arrow_sign, 1.15, -4.85, 0.30, 0.15, {
        shadowScale: 0.55,
        footprint: { rx: 0.32, rz: 0.30 },
        addCollider: true,
      });
    }
    // Small wooden Catch Odds Signpost right in the middle of the wooden pier!
    if (ex.fish_sign) {
      this.placeSprite(ex.fish_sign, 0.88, 4.45, 0.30, 0.30, {
        castShadow: false,
        customRenderOrder: 100 + Math.round((0.30 + 20) * 10) + 1,
      });
    }

    // Harbor Shopkeeper NPC warmly greeting the player beside the Cabin Porch!
    if (ex.npc_idle_1) {
      const npcPlaced = this.placeSprite(ex.npc_idle_1, 1.82, -3.35, 0.30, -3.25, {
        shadowScale: 0.72,
        footprint: { rx: 0.42, rz: 0.35 },
        addCollider: true,
      });
      if (npcPlaced) {
        this.shopkeeperEntry = {
          mat: npcPlaced.mat,
          sprite: npcPlaced.sprite,
          x: -3.35,
          z: -3.25,
          height: 1.82,
          baseW: Math.abs(npcPlaced.sprite.scale.x),
        };
      }
    }

    // 3. Unobstructed Loot Chest resting firmly on its round stone pedestal (or Signpost + '?' badge until bought for 1,000g!)
    const chestH = this.chestIsUnlocked ? 1.45 : 1.12;
    const chestSpr = this.chestIsUnlocked
      ? (ex.chest_closed || s1.artifacts[4] || s1.artifacts[3] || s2.props.fishFilledCrate)
      : (this.getQuestionSignBoardSprite(ex.arrow_sign) || ex.arrow_sign || ex.fish_sign || ex.chest_closed);
    const chestPlaced = this.placeSprite(chestSpr, chestH, 0.35, 0.26, -3.57, {
      shadowScale: this.chestIsUnlocked ? 0.94 : 0.60,
      footprint: { rx: 0.62, rz: 0.50 },
      addCollider: true,
    });
    if (chestPlaced) {
      this.crateSpriteMat = chestPlaced.mat;
      this.crateSpriteObj = chestPlaced.sprite;
    }
    // Floating 16-bit '?' badge above the pedestal signpost until Chest is purchased
    const exclMat = new THREE.SpriteMaterial({
      map: this.createSignQuestionTexture('gold'),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.chestAlertSprite = new THREE.Sprite(exclMat);
    this.chestAlertSprite.scale.set(0.56, 0.70, 1);
    this.chestAlertSprite.position.set(0.35, 1.72, -3.57);
    this.chestAlertSprite.renderOrder = 442;
    this.chestAlertSprite.frustumCulled = false;
    this.chestAlertSprite.visible = !this.chestIsUnlocked;
    this.worldGroup.add(this.chestAlertSprite);

    // Side Pier Wooden Signpost + golden '?' badge at bottom-left corner of pier until Boat is bought for 5,000g!
    if (ex.arrow_sign || ex.fish_sign) {
      const boatSignSpr = this.getQuestionSignBoardSprite(ex.arrow_sign) || ex.arrow_sign || ex.fish_sign;
      const boatSignPlaced = this.placeSprite(boatSignSpr, 0.96, 2.25, 0.30, 1.40, {
        castShadow: false,
        customRenderOrder: 100 + Math.round((1.40 + 20) * 10) + 2,
      });
      if (boatSignPlaced) {
        this.boatSignGroup = boatSignPlaced.group;
        this.boatSignGroup.visible = !this.boatIsUnlocked;
      }
      const baMat = new THREE.SpriteMaterial({
        map: this.createSignQuestionTexture('gold'),
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      this.boatArrowSprite = new THREE.Sprite(baMat);
      this.boatArrowSprite.scale.set(0.54, 0.68, 1);
      this.boatArrowSprite.position.set(2.25, 1.54, 1.40);
      this.boatArrowSprite.renderOrder = 442;
      this.boatArrowSprite.frustumCulled = false;
      this.boatArrowSprite.visible = !this.boatIsUnlocked;
      this.worldGroup.add(this.boatArrowSprite);
    }

    // Biome-specific Lantern by Old Barnaby (keeping the RED auto-rod shore zone completely open!)
    const lamps = s2.props.lamppostsAndSign;
    const warmLamp =
      biome.id === 'marsh' && bm.marsh_lantern ? bm.marsh_lantern :
      biome.id === 'fjord' && bm.fjord_lantern ? bm.fjord_lantern :
      biome.id === 'chasm' && bm.chasm_brazier ? bm.chasm_brazier :
      biome.id === 'void'  && bm.void_orb_lamp ? bm.void_orb_lamp :
      (lamps[1] || lamps[0]);
    const isCustomBiomeLamp =
      (biome.id === 'marsh' && Boolean(bm.marsh_lantern)) ||
      (biome.id === 'fjord' && Boolean(bm.fjord_lantern)) ||
      (biome.id === 'chasm' && Boolean(bm.chasm_brazier)) ||
      (biome.id === 'void'  && Boolean(bm.void_orb_lamp));

    const lampHaloColor =
      biome.id === 'marsh' ? 0x7eff9e :
      biome.id === 'fjord' ? 0xffe29c :
      biome.id === 'chasm' ? 0xff8a3d :
      biome.id === 'void'  ? 0xb374ff :
      0xffc86b;
    // Smooth Additive Radial Glow Textures (THREE.LinearFilter — silky lighting over crisp pixel sprites!)
    const smoothWhiteGlowTex = this.createPosterizedGlowTexture(128);
    const portalGlowTex = this.createSmoothRadialGlowTexture([
      [0.0, 'rgba(240, 218, 255, 0.94)'],
      [0.26, 'rgba(192, 132, 252, 0.72)'], // #c084fc
      [0.58, 'rgba(126, 34, 206, 0.34)'],  // #7e22ce
      [1.0, 'rgba(126, 34, 206, 0.0)'],
    ], 128);
    const amberLanternGlowTex = this.createSmoothRadialGlowTexture([
      [0.0, 'rgba(255, 224, 140, 0.94)'],
      [0.28, 'rgba(255, 190, 85, 0.74)'],  // #ffbe55
      [0.62, 'rgba(255, 136, 0, 0.34)'],   // #ff8800
      [1.0, 'rgba(255, 136, 0, 0.0)'],
    ], 128);

    const addLightPool = (
      x,
      y,
      z,
      scaleW,
      scaleH,
      hexColor,
      nightOp,
      duskOp,
      renderOrder = RENDER_LAYERS.GLOW_LANTERNS,
      flicker = 0.04,
      dayOp = 0.0,
      customTex = null
    ) => {
      const mat = new THREE.SpriteMaterial({
        map: customTex || smoothWhiteGlowTex,
        color: customTex ? 0xffffff : hexColor,
        transparent: true,
        opacity: dayOp,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      });
      const spr = new THREE.Sprite(mat);
      spr.scale.set(scaleW, scaleH, 1);
      spr.position.set(x, y, z);
      spr.renderOrder = renderOrder;
      spr.frustumCulled = false;
      this.worldGroup.add(spr);
      this.nightLightEntries.push({ mat, nightOp, duskOp, dayOp, flicker, phase: Math.random() * Math.PI * 2 });
      return mat;
    };

    // Flush any water-side biome crystal glows collected earlier
    if (this._pendingBiomeCrystalGlows?.length) {
      for (const cg of this._pendingBiomeCrystalGlows) {
        addLightPool(cg.x, cg.y, cg.z, cg.w, cg.h, cg.color, cg.nightOp, cg.duskOp, RENDER_LAYERS.GLOW_PORTAL_CORE, 0.04, cg.dayOp || 0);
      }
      this._pendingBiomeCrystalGlows = [];
    }

    // 1) Dynamic Rift Portal Additive Glow (#c084fc -> #7e22ce -> transparent):
    //    Illuminates cobblestone plaza, stone arch & nearby grass with smooth sin(time) radius + brightness pulse!
    const plazaGlowGeo = new THREE.PlaneGeometry(8.6, 6.4);
    plazaGlowGeo.rotateX(-Math.PI / 2);
    const plazaGlowMat = new THREE.MeshBasicMaterial({
      map: portalGlowTex,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const plazaGlowMesh = new THREE.Mesh(plazaGlowGeo, plazaGlowMat);
    plazaGlowMesh.position.set(-8.5, 0.36, -4.20);
    plazaGlowMesh.renderOrder = RENDER_LAYERS.GLOW_PORTAL_BASE;
    plazaGlowMesh.frustumCulled = false;
    this.worldGroup.add(plazaGlowMesh);
    this.portalGlowEntries.push({
      obj: plazaGlowMesh,
      mat: plazaGlowMat,
      baseScaleX: 1.0,
      baseScaleY: 1.0,
      baseScaleZ: 1.0,
      dayOp: 0.42,
      duskOp: 0.58,
      nightOp: 0.72,
      pulseScale: 0.065,
      pulseOp: 0.055,
      speed: 2.1,
      phase: 0.0,
    });

    const portalCoreMat = new THREE.SpriteMaterial({
      map: portalGlowTex,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const portalCoreSpr = new THREE.Sprite(portalCoreMat);
    portalCoreSpr.scale.set(8.2, 7.2, 1);
    portalCoreSpr.position.set(-8.5, 1.92, -4.80);
    portalCoreSpr.renderOrder = RENDER_LAYERS.GLOW_PORTAL_CORE;
    portalCoreSpr.frustumCulled = false;
    this.worldGroup.add(portalCoreSpr);
    this.portalGlowEntries.push({
      obj: portalCoreSpr,
      mat: portalCoreMat,
      baseScaleX: 8.2,
      baseScaleY: 7.2,
      baseScaleZ: 1.0,
      dayOp: 0.52,
      duskOp: 0.66,
      nightOp: 0.80,
      pulseScale: 0.055,
      pulseOp: 0.06,
      speed: 2.5,
      phase: 1.2,
    });

    // 2) Cozy Cabin Wall Lanterns flanking the door on ALL 6 biomes + Warm/Biome-Matched Glows!
    {
      const wallLanternSpr = this.createIslandLanternSprite();
      const cabinOrder = 100 + Math.round((-5.5 + 20) * 10);
      const cabinWallGlowCol =
        biome.id === 'marsh' ? 0x9ef7b8 :
        biome.id === 'chasm' ? 0xff8b3d :
        biome.id === 'void'  ? 0xc88cff :
        0xffbe55;
      const cabinWallGlowTex =
        (biome.id === 'marsh' || biome.id === 'void') ? smoothWhiteGlowTex : amberLanternGlowTex;
      const cabinLanternOffsets =
        biome.id === 'atoll' ? [[-2.48, -5.36], [-0.52, -5.36]] :
        biome.id === 'marsh' ? [[-2.54, -5.38], [-0.46, -5.38]] :
        biome.id === 'chasm' ? [[-2.56, -5.38], [-0.44, -5.38]] :
        biome.id === 'void'  ? [[-2.54, -5.38], [-0.46, -5.38]] :
        [[-2.62, -5.40], [-0.38, -5.40]];
      cabinLanternOffsets.forEach(([wlx, wlz]) => {
        this.placeSprite(wallLanternSpr, 0.54, wlx, 1.32, wlz, {
          castShadow: false,
          customRenderOrder: cabinOrder + 2,
        });
        addLightPool(
          wlx,
          1.44,
          wlz + 0.10,
          3.4,
          3.0,
          cabinWallGlowCol,
          0.62,
          0.52,
          RENDER_LAYERS.GLOW_LANTERNS,
          0.032,
          0.42,
          cabinWallGlowTex
        );
      });
      // Warm porch eave lantern accent & generous yard light spill in front of every biome cabin
      addLightPool(-1.5, 2.22, -5.28, 3.6, 2.8, cabinWallGlowCol, 0.44, 0.34, RENDER_LAYERS.GLOW_LANTERNS, 0.025, 0.24, cabinWallGlowTex);
      addLightPool(-1.5, 0.72, -4.35, 6.4, 4.9, cabinWallGlowCol, 0.44, 0.30, RENDER_LAYERS.GLOW_PORTAL_BASE, 0.025, 0.14, cabinWallGlowTex);
    }

    // 3) Animated Double-Lantern Pixel-Art Street Lamps (smooth amber/biome additive halos + generous nighttime coverage!)
    const animLamp = this.catalog?.animatedLamp || null;
    const lampVariants = animLamp?.variants || (animLamp ? [animLamp] : null);
    const biomeHaloY =
      biome.id === 'chasm' ? 0.95 :
      biome.id === 'void'  ? 1.65 : 1.40;
    const useWarmAmberTex = !isCustomBiomeLamp || biome.id === 'fjord';
    const biomeLampH =
      biome.id === 'chasm' ? 1.15 :
      biome.id === 'void'  ? 1.92 : 1.95;
    const biomePierLampH =
      biome.id === 'chasm' ? 0.98 :
      biome.id === 'void'  ? 1.72 : 1.78;
    const lampPlacements = [
      // Core path, island & pier lamps
      { lx: -5.0,  lz: -1.25, h: isCustomBiomeLamp ? biomeLampH : 2.05, haloX: 0.0, haloY: isCustomBiomeLamp ? biomeHaloY : 1.32, haloZ: -0.50, haloW: 5.6, haloH: 4.8, collider: true,  phase: 0.0, variant: 0, useCustom: isCustomBiomeLamp },
      { lx: 9.85,  lz: -4.85, h: isCustomBiomeLamp ? biomePierLampH : 1.80, haloX: 0.0, haloY: isCustomBiomeLamp ? biomeHaloY * 0.85 : 1.15, haloZ: -0.44, haloW: 4.8, haloH: 4.1, collider: false, phase: 2.3, variant: 2, useCustom: isCustomBiomeLamp },
      { lx: 1.15,  lz: -0.35, h: isCustomBiomeLamp ? biomePierLampH : 1.90, haloX: 0.0, haloY: isCustomBiomeLamp ? biomeHaloY * 0.88 : 1.22, haloZ: -0.46, haloW: 5.2, haloH: 4.4, collider: false, phase: 4.7, variant: 1, useCustom: isCustomBiomeLamp },
      { lx: 6.82,  lz: 0.48,  h: isCustomBiomeLamp ? biomePierLampH * 0.94 : 1.82, haloX: 0.0, haloY: isCustomBiomeLamp ? biomeHaloY * 0.82 : 1.18, haloZ: -0.44, haloW: 5.0, haloH: 4.2, collider: false, phase: 7.1, variant: 2, useCustom: isCustomBiomeLamp },
      // Extra nighttime lamps positioned strictly on grassy borders clear of dirt paths!
      { lx: -8.4,  lz: 2.55,  h: isCustomBiomeLamp ? biomeLampH * 0.96 : 1.96, haloX: 0.0, haloY: isCustomBiomeLamp ? biomeHaloY * 0.95 : 1.28, haloZ: -0.48, haloW: 5.6, haloH: 4.7, collider: true,  phase: 1.4, variant: 1, useCustom: isCustomBiomeLamp },
      { lx: -2.3,  lz: 2.65,  h: isCustomBiomeLamp ? biomeLampH * 0.95 : 1.94, haloX: 0.0, haloY: isCustomBiomeLamp ? biomeHaloY * 0.94 : 1.26, haloZ: -0.48, haloW: 5.5, haloH: 4.6, collider: true,  phase: 3.8, variant: 0, useCustom: isCustomBiomeLamp },
      { lx: 1.65,  lz: -4.55, h: isCustomBiomeLamp ? biomePierLampH : 1.86, haloX: 0.0, haloY: isCustomBiomeLamp ? biomeHaloY * 0.88 : 1.20, haloZ: -0.46, haloW: 5.2, haloH: 4.4, collider: true,  phase: 5.5, variant: 2, useCustom: isCustomBiomeLamp },
      { lx: 0.85,  lz: 3.65,  h: isCustomBiomeLamp ? biomePierLampH : 1.84, haloX: 0.0, haloY: isCustomBiomeLamp ? biomeHaloY * 0.86 : 1.18, haloZ: -0.46, haloW: 5.2, haloH: 4.4, collider: false, phase: 8.2, variant: 1, useCustom: isCustomBiomeLamp },
    ];
    lampPlacements.forEach(({ lx, lz, h, haloX, haloY, haloZ, haloW, haloH, collider, phase, variant, useCustom }) => {
      const vLamp = !useCustom && lampVariants ? lampVariants[variant % lampVariants.length] : null;
      const baseLampSpr = vLamp ? vLamp.day : warmLamp;
      const lp = this.placeSprite(baseLampSpr, h, lx, 0.30, lz, {
        shadowScale: 0.82,
        footprint: collider ? { rx: 0.42, rz: 0.36 } : null,
        addCollider: collider,
      });
      const isAmber = !useCustom || useWarmAmberTex;
      const haloMat = new THREE.SpriteMaterial({
        map: isAmber ? amberLanternGlowTex : smoothWhiteGlowTex,
        color: isAmber ? 0xffffff : lampHaloColor,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(haloW, haloH, 1);
      halo.position.set(lx + haloX, haloY, lz + haloZ);
      halo.renderOrder = RENDER_LAYERS.GLOW_LANTERNS;
      halo.frustumCulled = false;
      this.worldGroup.add(halo);
      if (lp) {
        this.lamppostEntries.push({
          spriteMat: lp.mat,
          haloMat,
          phase,
          dayTex: vLamp ? quantizeSpriteToPPU(vLamp.day, h, UNIFIED_PPU).texture : lp.mat.map,
          duskTexs: vLamp ? vLamp.duskFrames.map((f) => quantizeSpriteToPPU(f, h, UNIFIED_PPU).texture) : null,
          nightTexs: vLamp ? vLamp.nightFrames.map((f) => quantizeSpriteToPPU(f, h, UNIFIED_PPU).texture) : null,
        });
      }
    });

    // 4. Dense Multi-Layered Forest Enclosing North, West & South Map Borders (Biome-Unique Trees!)
    const pines = s2.props.pineTrees;
    const biomeTrees =
      biome.id === 'marsh' && bm.marsh_willow ? [bm.marsh_willow] :
      biome.id === 'fjord' && bm.fjord_pine_tall ? [bm.fjord_pine_tall, bm.fjord_pine_med || bm.fjord_pine_tall] :
      biome.id === 'atoll' && bm.atoll_palm_l ? [bm.atoll_palm_l, bm.atoll_palm_r || bm.atoll_palm_l] :
      biome.id === 'chasm' && bm.chasm_tree ? [bm.chasm_tree] :
      biome.id === 'void'  && bm.void_pine_purple ? [bm.void_pine_purple, bm.void_pine_teal || bm.void_pine_purple] :
      (ex.oak_tree && ex.maple_tree ? [pines[0], pines[1] || pines[0], ex.oak_tree, ex.maple_tree] : pines);
    const forestSpots = [
      // Dense North Forest Canopy Wall enclosing top edge cleanly
      [-17.4, -10.6, 0], [-15.0, -9.8, 2], [-12.6, -10.2, 1], [-10.0, -9.8, 0], [-7.2, -10.0, 1],
      [-4.6, -9.4, 0], [1.4, -9.2, 2], [3.4, -10.0, 0],
      [-16.4, -8.0, 1], [-13.8, -7.2, 3], [-4.8, -6.6, 0], [1.6, -6.6, 1],
      // Deep Multi-Layered West Forest Wall enclosing entire left side
      [-17.6, -5.4, 0], [-15.4, -4.4, 2], [-13.4, -3.6, 1],
      [-17.4, -2.4, 3], [-15.6, -1.4, 1], [-13.2, -0.5, 2],
      [-17.6, 0.8,  1], [-15.4, 1.8,  3], [-13.0, 2.4,  1],
      [-17.4, 4.0,  0], [-15.4, 4.8,  1], [-12.8, 5.2,  0],
      [-17.0, 7.2,  2], [-14.6, 7.8,  0], [-11.8, 7.6,  1],
      // Lush South Forest Wall framing the lower meadow naturally
      [-13.4, 9.6,  1], [-10.6, 9.4,  0], [-7.8, 9.6, 2], [-5.0, 9.4, 1], [-2.2, 9.6, 0], [0.4, 9.2, 1],
      [-9.0, 7.8, 0], [-6.2, 7.2, 3], [-3.4, 7.6, 0], [-0.6, 7.4, 1],
      [-7.6, 5.2, 1], [-3.2, 4.4, 0],
    ];
    forestSpots.forEach(([tx, tz, pIdx]) => {
      const spr = biomeTrees[pIdx % biomeTrees.length];
      const isUniqueBiomeTree = biome.id !== 'peninsula';
      const h = pIdx % 2 === 0 ? 4.10 : 3.68;
      this.placeSprite(spr, h, tx, 0.30, tz, {
        tint: isUniqueBiomeTree ? '#ffffff' : biomeTint,
        shadowScale: 0.92,
        windSway: 0.015,
        footprint: { rx: 0.92, rz: 0.58 },
        addCollider: true,
      });
    });

    // Cached Offscreen Forest Canopy Shade Layer (#162630 Multiply) — rich woodland depth in lower-left forest!
    this.buildForestCanopyShadowMesh(forestSpots, biome);

    // 5. Complete, Properly Capped Boulders & Biome Rocks (Biome-harmonized, zero giant seashells or summer rocks on snow!)
    const rocks =
      biome.id === 'marsh' && bm.marsh_log ? [bm.marsh_log] :
      biome.id === 'fjord' && bm.fjord_bush ? [bm.fjord_bush, ...(s2.props.boulders || [])] :
      biome.id === 'atoll' && bm.atoll_hibiscus ? [bm.atoll_hibiscus, ...(s2.props.boulders || [])] :
      biome.id === 'chasm' && bm.chasm_boulder ? [bm.chasm_boulder] :
      biome.id === 'void'  && ex.void_monolith ? [ex.void_monolith] :
      (s2.props.boulders || []);
    if (rocks.length > 0) {
      [
        [-11.8, -1.6, 0, 1.35],
        [-11.4, 4.0,  2, 1.30],
        [-5.2,  4.8,  1, 1.18],
        [getShoreX(-6.8) - 1.1, -6.8, 0, 1.40],
        [getShoreX(4.8) - 1.1,  4.8,  2, 1.32],
        [getShoreX(6.4) - 1.1,  6.4,  0, 1.38],
      ].forEach(([rx, rz, idx, h]) => {
        const sp = rocks[idx % rocks.length];
        const isGenericRock = (s2.props.boulders || []).includes(sp);
        const rockTint =
          isGenericRock && biome.id === 'fjord' ? '#c8e0f5' :
          isGenericRock && biome.id === 'atoll' ? '#e8dcc0' :
          '#ffffff';
        this.placeSprite(sp, h, rx, 0.28, rz, {
          tint: rockTint,
          shadowScale: 0.92,
          footprint: { rx: 0.72, rz: 0.52 },
          addCollider: true,
        });
      });
    }

    // 6. Bushes, Berry Shrubs, Stumps, Mushrooms & Biome Flora (Well-spaced, natural scales, zero clipping!)
    const fol =
      biome.id === 'marsh' && bm.marsh_mushrooms ? [bm.marsh_mushrooms, bm.marsh_fern || bm.marsh_mushrooms] :
      biome.id === 'fjord' && bm.fjord_bush ? [bm.fjord_bush] :
      biome.id === 'atoll' && bm.atoll_hibiscus ? [bm.atoll_hibiscus, bm.atoll_shells || bm.atoll_hibiscus] :
      biome.id === 'chasm' && bm.chasm_crystal ? [bm.chasm_crystal, bm.chasm_brazier || bm.chasm_crystal] :
      biome.id === 'void'  && bm.void_crystal ? [bm.void_crystal, bm.void_orb_lamp || bm.void_crystal] :
      (ex.flower_bush && ex.berry_bush ? [ex.flower_bush, ex.berry_bush, ...(s2.props.foliage || [])] : (s2.props.foliage || []));
    if (fol.length > 0) {
      [
        [-11.8, 1.2,  0],
        [-6.6,  -1.8, 1],
        [-9.2,  3.2,  0],
        [-4.2,  2.8,  1],
        [-0.8,  3.2,  2],
        [0.4,   5.4,  0],
      ].forEach(([fx, fz, idx]) => {
        const sp = fol[idx % fol.length];
        const fh = (sp === bm.atoll_shells) ? 0.72 : (sp === bm.chasm_brazier ? 0.98 : 1.20);
        this.placeSprite(sp, fh, fx, 0.30, fz, {
          shadowScale: sp === bm.atoll_shells ? 0.55 : 0.85,
          tint: '#ffffff',
          footprint: { rx: 0.60, rz: 0.44 },
          addCollider: false,
        });
        // Biome-specific luminous flora / crystals / braziers / void orbs!
        if (biome.id === 'marsh' && sp === bm.marsh_mushrooms) {
          addLightPool(fx, 0.55, fz - 0.15, 2.5, 2.1, 0x38f2c2, 0.44, 0.26, 421, 0.04, 0.10);
        } else if (biome.id === 'chasm' && (sp === bm.chasm_crystal || sp === bm.chasm_brazier)) {
          addLightPool(fx, 0.65, fz - 0.15, 2.9, 2.5, 0xff7b29, 0.52, 0.34, 421, 0.05, 0.16);
        } else if (biome.id === 'void' && (sp === bm.void_crystal || sp === bm.void_orb_lamp)) {
          addLightPool(fx, 0.65, fz - 0.15, 3.0, 2.6, 0xc060ff, 0.54, 0.36, 421, 0.05, 0.18);
        }
      });
    }

    // Subtle Ground Accents on Sunlit Peninsula (Tree Stump, Mushrooms, Pebbles & Wildflower Tufts!)
    if (biome.id === 'peninsula') {
      if (ex.tree_stump) {
        this.placeSprite(ex.tree_stump, 0.96, -10.8, 0.30, 5.4, {
          shadowScale: 0.82,
          footprint: { rx: 0.48, rz: 0.36 },
          addCollider: true,
        });
      }
      if (ex.mushroom_cluster) {
        [[-11.9, -5.1], [-8.8, 5.6]].forEach(([mx, mz]) => {
          this.placeSprite(ex.mushroom_cluster, 0.68, mx, 0.30, mz, {
            shadowScale: 0.65,
            footprint: { rx: 0.34, rz: 0.28 },
            addCollider: false,
          });
        });
      }
      if (ex.mossy_pebbles) {
        [[-6.2, 2.2], [-2.0, 4.9]].forEach(([px0, pz0]) => {
          this.placeSprite(ex.mossy_pebbles, 0.54, px0, 0.28, pz0, {
            castShadow: false,
            customRenderOrder: RENDER_LAYERS.GROUND_DECALS,
            footprint: { rx: 0.32, rz: 0.26 },
            addCollider: false,
          });
        });
      }
      const tufts = [ex.tuft_white_flowers, ex.tuft_pink_flowers, ex.tuft_clover, ex.tuft_grass].filter(Boolean);
      if (tufts.length > 0) {
        [
          [-10.2, 2.1, 0], [-6.1, -0.5, 1], [-3.3, -1.6, 2],
          [0.9, -2.5, 0],  [-1.9, 2.5, 1],  [-5.8, 3.6, 3],
          [-10.5, -0.4, 2], [0.8, 2.7, 1],
          [9.7, -6.3, 0], [11.3, -4.6, 2],
        ].forEach(([tx, tz, ti]) => {
          this.placeSprite(tufts[ti % tufts.length], 0.56, tx, 0.28, tz, {
            castShadow: false,
            customRenderOrder: RENDER_LAYERS.GROUND_DECALS,
          });
        });
      }
    }

    // Cozy Island Accent (small biome bush/crystal on top-left corner of the Auto-Rod Island, clear of the rig!)
    if (fol.length > 0) {
      this.placeSprite(fol[0], 0.92, 9.65, 0.30, -6.35, {
        shadowScale: 0.72,
        footprint: null,
        addCollider: false,
      });
    }

    // 7. Cattail Reeds STRICTLY on Shallow Shoreline Tiles in Peninsula & Marsh (not Lava/Snow/Void!)
    if (custom?.cattails && (biome.id === 'peninsula' || biome.id === 'marsh')) {
      [
        [getShoreX(-6.0) + 0.45, -6.0, 1.32],
        [getShoreX(4.8) + 0.45,  4.8,  1.32],
      ].forEach(([cx, cz, ch]) => {
        this.placeSprite(custom.cattails, ch, cx, 0.16, cz, {
          castShadow: false,
          tint: biomeTint,
          windSway: 0.032,
        });
      });
    }

    // Outer Map-Cutoff Coastal Mist (strictly hides the dark blue void outside the 40x24 map!)
    this.buildDenseBorderFog(biome);

    // Dynamic 16/32-Bit GLSL Day/Night & Point-Light Lighting Shader (Multiply Pass + Atmospheric Sun/Moon Glow Pass)
    const atmoGeo = new THREE.PlaneGeometry(56, 38);
    atmoGeo.rotateX(-Math.PI / 2);

    const BIOME_SHADER_THEMES = {
      peninsula: { amb: new THREE.Vector3(1.00, 1.00, 1.00), lamp: new THREE.Vector3(1.14, 0.96, 0.72) },
      marsh:     { amb: new THREE.Vector3(0.92, 1.02, 0.96), lamp: new THREE.Vector3(0.90, 1.14, 0.92) },
      fjord:     { amb: new THREE.Vector3(0.94, 0.99, 1.06), lamp: new THREE.Vector3(1.16, 0.96, 0.72) },
      atoll:     { amb: new THREE.Vector3(1.03, 1.02, 0.95), lamp: new THREE.Vector3(1.16, 0.98, 0.74) },
      chasm:     { amb: new THREE.Vector3(0.98, 0.84, 0.80), lamp: new THREE.Vector3(1.22, 0.80, 0.46) },
      void:      { amb: new THREE.Vector3(0.86, 0.84, 1.06), lamp: new THREE.Vector3(1.12, 0.74, 1.24) },
    };
    const bTheme = BIOME_SHADER_THEMES[biome?.id] || BIOME_SHADER_THEMES.peninsula;

    this.atmosphereMat = new THREE.ShaderMaterial({
      uniforms: {
        uHour: { value: 9.5 },
        uTime: { value: 0.0 },
        uRain: { value: 0.0 },
        uIsInterior: { value: 0.0 },
        uBiomeAmbient: { value: bTheme.amb },
        uBiomeLampCol: { value: bTheme.lamp },
        uLampPos: { value: new THREE.Vector2(-5.0, -1.75) },
        uCabinPos: { value: new THREE.Vector2(-1.5, -5.0) },
        uPortalPos: { value: new THREE.Vector2(-8.5, -4.9) },
        uIslandPos: { value: new THREE.Vector2(9.85, -5.30) },
        uPierLamp1: { value: new THREE.Vector2(1.15, -0.82) },
        uPierLamp2: { value: new THREE.Vector2(6.82, 0.04) },
        uExtraLamp1: { value: new THREE.Vector2(-8.4, 2.10) },
        uExtraLamp2: { value: new THREE.Vector2(-2.3, 2.20) },
        uExtraLamp3: { value: new THREE.Vector2(1.65, -4.95) },
        uExtraLamp4: { value: new THREE.Vector2(0.85, 3.20) },
        uPlayerPos: { value: new THREE.Vector2(-1.5, -1.0) },
        uBobberPos: { value: new THREE.Vector2(4.0, 0.0) },
        uBobberActive: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uHour;
        uniform float uTime;
        uniform float uRain;
        uniform float uIsInterior;
        uniform vec3 uBiomeAmbient;
        uniform vec3 uBiomeLampCol;
        uniform vec2 uLampPos;
        uniform vec2 uCabinPos;
        uniform vec2 uPortalPos;
        uniform vec2 uIslandPos;
        uniform vec2 uPierLamp1;
        uniform vec2 uPierLamp2;
        uniform vec2 uExtraLamp1;
        uniform vec2 uExtraLamp2;
        uniform vec2 uExtraLamp3;
        uniform vec2 uExtraLamp4;
        uniform vec2 uPlayerPos;
        uniform vec2 uBobberPos;
        uniform float uBobberActive;
        varying vec3 vWorldPos;

        float lightFalloff(vec2 p, vec2 center, float radius) {
          float d = length(p - center) / max(radius, 0.001);
          float raw = clamp(1.0 - d * d, 0.0, 1.0);
          return raw * raw;
        }

        void main() {
          // Smooth continuous lighting pass (crisp sprites remain NEAREST, lighting & shadows stay silky-smooth!)
          vec2 p = vWorldPos.xz;

          if (uIsInterior > 0.5) {
            float d = length(p * vec2(0.11, 0.14));
            float vig = clamp(1.0 - d * 0.22, 0.80, 1.0);
            gl_FragColor = vec4(vec3(1.02, 0.96, 0.88) * vig, 1.0);
            return;
          }

          // Smooth 24-hour Color Grading LUT weights
          float h = mod(uHour, 24.0);
          float wDawn = smoothstep(4.5, 6.0, h) * (1.0 - smoothstep(6.8, 8.2, h));
          float wDay = smoothstep(6.8, 8.6, h) * (1.0 - smoothstep(16.2, 18.0, h));
          float wSunset = smoothstep(16.2, 18.4, h) * (1.0 - smoothstep(19.6, 21.2, h));
          float wNight = clamp(1.0 - (wDawn + wDay + wSunset), 0.0, 1.0);

          float eastWest = clamp((p.x + 14.0) / 28.0, 0.0, 1.0);
          float waterSide = smoothstep(0.0, 6.0, p.x);

          // Rich Golden-Hour-leaning Daytime LUT & Deep Nocturnal Indigo LUT
          vec3 colDawn = mix(vec3(0.76, 0.72, 0.90), vec3(1.06, 0.91, 0.80), eastWest);
          vec3 colDay = mix(vec3(1.03, 1.00, 0.94), vec3(0.97, 1.01, 1.03), waterSide * 0.75);
          vec3 colSunset = mix(vec3(0.60, 0.45, 0.68), vec3(1.08, 0.75, 0.50), eastWest);
          vec3 colNight = mix(vec3(0.35, 0.42, 0.68), vec3(0.45, 0.55, 0.80), waterSide * 0.85);

          vec3 ambient = (colDawn * wDawn + colDay * wDay + colSunset * wSunset + colNight * wNight) * uBiomeAmbient;

          // Subtle cool woodland depth in bottom-left forest even by day (softened at night so map stays readable)
          float fgForest = smoothstep(0.4, -6.0, p.x) * smoothstep(1.2, 6.8, p.y);
          float forestDepth = mix(0.94, 0.84, clamp(wNight + wSunset * 0.55, 0.0, 1.0));
          ambient *= mix(vec3(1.0), vec3(forestDepth * 0.96, forestDepth, forestDepth * 1.04), fgForest);

          // Rain cooling pass (crisp, clean rain without muddy haze)
          ambient = mix(ambient, ambient * vec3(0.80, 0.88, 0.98), uRain * 0.55);

          // Physically-anchored localized warm & magical lights carving out dusk/night darkness
          float darkWeight = clamp(wNight + wSunset * 0.65 + wDawn * 0.42 + uRain * 0.28, 0.0, 1.0);
          if (darkWeight > 0.01) {
            float lampFlicker = 1.0 + sin(uTime * 5.2) * 0.03;
            float portalPulse = 1.0 + sin(uTime * 2.4) * 0.055;
            float islandFlicker = 1.0 + sin(uTime * 4.5 + 1.1) * 0.035;

            float fLamp = lightFalloff(p, uLampPos, 5.8 * lampFlicker) * darkWeight;
            float fCabin = lightFalloff(p, uCabinPos, 6.6) * darkWeight;
            float fPortal = lightFalloff(p, uPortalPos, 6.8 * portalPulse) * clamp(darkWeight + 0.25, 0.0, 1.0);
            float fIsland = lightFalloff(p, uIslandPos, 4.8 * islandFlicker) * darkWeight;
            float fPier1 = lightFalloff(p, uPierLamp1, 5.1 * lampFlicker) * darkWeight;
            float fPier2 = lightFalloff(p, uPierLamp2, 4.9 * islandFlicker) * darkWeight;
            float fExtra1 = lightFalloff(p, uExtraLamp1, 5.5 * lampFlicker) * darkWeight;
            float fExtra2 = lightFalloff(p, uExtraLamp2, 5.4 * islandFlicker) * darkWeight;
            float fExtra3 = lightFalloff(p, uExtraLamp3, 5.2 * lampFlicker) * darkWeight;
            float fExtra4 = lightFalloff(p, uExtraLamp4, 5.2 * islandFlicker) * darkWeight;
            float fAllLamps = clamp(fLamp + fIsland + fPier1 + fPier2 + fExtra1 + fExtra2 + fExtra3 + fExtra4, 0.0, 1.0);
            float fPlayer = lightFalloff(p, uPlayerPos, 3.5) * wNight * 0.56;
            float fBobber = lightFalloff(p, uBobberPos, 2.2) * uBobberActive * darkWeight * 0.78;

            ambient = mix(ambient, max(ambient, uBiomeLampCol), clamp(fAllLamps * 0.94, 0.0, 0.96));
            ambient = mix(ambient, max(ambient, mix(vec3(1.12, 0.94, 0.72), uBiomeLampCol, 0.45)), clamp(fCabin * 0.88, 0.0, 0.92));
            ambient = mix(ambient, max(ambient, vec3(1.08, 0.72, 1.24)), clamp(fPortal * 0.90, 0.0, 0.95));
            ambient = mix(ambient, max(ambient, vec3(0.86, 0.90, 0.98)), clamp(fPlayer, 0.0, 0.56));
            ambient = mix(ambient, max(ambient, vec3(1.12, 0.72, 0.50)), clamp(fBobber, 0.0, 0.75));
          }

          gl_FragColor = vec4(clamp(ambient, 0.16, 1.20), 1.0);
        }
      `,
      transparent: true,
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: false,
      depthTest: false,
      depthWrite: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, this.atmosphereMat);
    atmoMesh.position.set(0, 2.9, 0);
    // Above ALL foreground trees (south forest z=9.6 has renderOrder=396) so NO tree ever glows at night!
    atmoMesh.renderOrder = RENDER_LAYERS.LIGHTING_MULTIPLY;
    atmoMesh.frustumCulled = false;
    this.worldGroup.add(atmoMesh);

    // Water-Surface-Only Pixel Reflections & Caustics Shader (renderOrder=14 -> STRICTLY UNDER pier, boat, island & shore!)
    const biomeCausticDay =
      biome.id === 'chasm' ? new THREE.Color(1.0, 0.58, 0.22) :
      biome.id === 'void'  ? new THREE.Color(0.76, 0.52, 1.0) :
      biome.id === 'marsh' ? new THREE.Color(0.45, 0.90, 0.72) :
      biome.id === 'fjord' ? new THREE.Color(0.68, 0.92, 1.0) :
      biome.id === 'atoll' ? new THREE.Color(0.56, 1.0, 0.98) :
      new THREE.Color(0.62, 0.98, 0.96);
    const biomeCausticNight =
      biome.id === 'chasm' ? new THREE.Color(1.0, 0.42, 0.14) :
      biome.id === 'void'  ? new THREE.Color(0.62, 0.36, 0.96) :
      new THREE.Color(0.42, 0.72, 1.0);
    this.waterFxShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uHour: { value: 9.5 },
        uTime: { value: 0.0 },
        uRain: { value: 0.0 },
        uIsInterior: { value: 0.0 },
        uCausticDay: { value: biomeCausticDay },
        uCausticNight: { value: biomeCausticNight },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uHour;
        uniform float uTime;
        uniform float uRain;
        uniform float uIsInterior;
        uniform vec3 uCausticDay;
        uniform vec3 uCausticNight;
        varying vec3 vWorldPos;

        void main() {
          if (uIsInterior > 0.5) {
            gl_FragColor = vec4(0.0);
            return;
          }
          vec2 p = floor(vWorldPos.xz * 16.0) / 16.0;
          // Follow the actual curved shoreline contour (SHORE_COL_BY_ROW) so caustics NEVER bleed onto NE dry land!
          float shoreX = 2.1;
          if (p.y < -3.5) {
            shoreX = mix(2.1, 6.2, smoothstep(-3.5, -11.5, p.y));
          } else if (p.y > 4.0) {
            shoreX = mix(2.1, 1.1, smoothstep(4.0, 9.5, p.y));
          }
          float isOpenWater = smoothstep(shoreX, shoreX + 0.65, p.x);
          vec2 islDelta = vec2((p.x - 10.5) / 1.95, (p.y + 5.5) / 1.75);
          float notIsland = smoothstep(0.95, 1.18, length(islDelta));
          float waterMask = isOpenWater * notIsland;
          if (waterMask <= 0.01) {
            gl_FragColor = vec4(0.0);
            return;
          }

          float h = mod(uHour, 24.0);
          float wDawn = smoothstep(4.8, 6.2, h) * (1.0 - smoothstep(7.0, 8.4, h));
          float wDay = smoothstep(7.2, 9.0, h) * (1.0 - smoothstep(16.0, 17.6, h));
          float wSunset = smoothstep(16.2, 18.4, h) * (1.0 - smoothstep(19.6, 21.0, h));
          float wNight = clamp(1.0 - (wDawn + wDay + wSunset), 0.0, 1.0);
          float clearSky = 1.0 - uRain * 0.85;
          float darkWeight = clamp(wNight + wSunset * 0.65, 0.0, 1.0);

          vec3 glow = vec3(0.0);

          // 1) Pixelated Water Reflections strictly anchored below the island lantern & pier
          if (darkWeight > 0.01) {
            float rippleX = sin(p.y * 8.5 + uTime * 3.0) * 0.22;
            float scanBand = step(0.42, fract(p.y * 3.0 + sin(uTime * 1.5 + p.x) * 0.12));

            // Warm golden reflection directly below the island lantern (island at 9.75, -5.35 -> reflection at z ~ -3.4)
            vec2 rIsl = vec2(p.x - 9.85 + rippleX, (p.y + 3.45) * 1.45);
            float islRefl = exp(-dot(rIsl, rIsl) * 0.60) * scanBand;
            glow += vec3(1.0, 0.74, 0.32) * islRefl * darkWeight * 0.20;
          }

          // 2) Smooth Pixel-Banded Underwater Caustics in shallows & mid-depth (biome-matched palette!)
          float c1 = sin(p.x * 2.6 + uTime * 1.15) * cos(p.y * 2.9 - uTime * 0.95);
          float c2 = sin((p.x - p.y) * 2.1 - uTime * 0.85);
          float caust = floor(smoothstep(0.60, 0.95, (c1 + c2) * 0.5 + 0.5) * 4.0) / 4.0;
          float shallowMask = waterMask * (1.0 - smoothstep(8.5, 14.5, p.x));
          vec3 caustCol = mix(uCausticDay, uCausticNight, darkWeight);
          float caustStr = mix(0.068 * clearSky, 0.028, darkWeight);
          glow += caustCol * caust * shallowMask * caustStr;

          gl_FragColor = vec4(glow * waterMask, 1.0);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const waterFxMesh = new THREE.Mesh(atmoGeo, this.waterFxShaderMat);
    waterFxMesh.position.set(0, 0.10, 0);
    waterFxMesh.renderOrder = 14;
    waterFxMesh.frustumCulled = false;
    this.worldGroup.add(waterFxMesh);

    // Shared Screen-Space Clip Quad (2 triangles -> always locks to exact viewport corners at <0.1ms GPU!)
    const screenQuadGeo = new THREE.PlaneGeometry(2, 2);
    const screenQuadVert = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;

    // 7A. Golden Hour Diagonal Color Grading Overlay (warm amber top-left 0.08 -> deep cool teal-blue bottom-right 0.08)
    this.colorGradeMat = new THREE.ShaderMaterial({
      uniforms: {
        uHour: { value: 9.5 },
        uRain: { value: 0.0 },
        uIsInterior: { value: 0.0 },
      },
      vertexShader: screenQuadVert,
      fragmentShader: /* glsl */ `
        uniform float uHour;
        uniform float uRain;
        uniform float uIsInterior;
        varying vec2 vUv;

        void main() {
          if (uIsInterior > 0.5) {
            gl_FragColor = vec4(0.0);
            return;
          }
          float h = mod(uHour, 24.0);
          float wDawn = smoothstep(4.6, 6.2, h) * (1.0 - smoothstep(7.0, 8.4, h));
          float wDay = smoothstep(7.0, 8.8, h) * (1.0 - smoothstep(16.0, 17.8, h));
          float wSunset = smoothstep(16.0, 18.2, h) * (1.0 - smoothstep(19.6, 21.2, h));
          float wNight = clamp(1.0 - (wDawn + wDay + wSunset), 0.0, 1.0);
          float clearSky = 1.0 - uRain * 0.65;

          // diag: 0.0 at top-left (0, 1) -> 1.0 at bottom-right (1, 0)
          float diag = clamp((vUv.x + (1.0 - vUv.y)) * 0.5, 0.0, 1.0);
          float warmMask = pow(clamp(1.0 - diag * 1.15, 0.0, 1.0), 1.35);
          float coolMask = pow(clamp(diag * 1.15 - 0.15, 0.0, 1.0), 1.35);

          float warmAlpha = (0.08 * wDay + 0.11 * wSunset + 0.085 * wDawn + 0.015 * wNight) * clearSky * warmMask;
          float coolAlpha = (0.08 * wDay + 0.085 * wSunset + 0.075 * wDawn + 0.095 * wNight) * coolMask;

          vec3 warmCol = mix(vec3(1.0, 0.75, 0.34), vec3(1.0, 0.58, 0.28), wSunset);
          vec3 coolCol = vec3(0.06, 0.30, 0.44);

          float totalA = clamp(warmAlpha + coolAlpha, 0.0, 0.14);
          vec3 mixedCol = (warmCol * warmAlpha + coolCol * coolAlpha) / max(totalA, 0.0001);
          gl_FragColor = vec4(mixedCol, totalA);
        }
      `,
      transparent: true,
      blending: THREE.NormalBlending,
      depthTest: false,
      depthWrite: false,
    });
    const colorGradeMesh = new THREE.Mesh(screenQuadGeo, this.colorGradeMat);
    colorGradeMesh.renderOrder = RENDER_LAYERS.COLOR_GRADE_OVERLAY;
    colorGradeMesh.frustumCulled = false;
    this.worldGroup.add(colorGradeMesh);

    // 7B. Smooth Diagonal God Rays (4 broad soft #fff2cc shafts from top-left at ~35-40 deg, true Screen blend!)
    this.sunbeamShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uHour: { value: 9.5 },
        uTime: { value: 0.0 },
        uRain: { value: 0.0 },
        uIsInterior: { value: 0.0 },
        uAspect: { value: 16.0 / 9.0 },
      },
      vertexShader: screenQuadVert,
      fragmentShader: /* glsl */ `
        uniform float uHour;
        uniform float uTime;
        uniform float uRain;
        uniform float uIsInterior;
        uniform float uAspect;
        varying vec2 vUv;

        void main() {
          if (uIsInterior > 0.5) {
            gl_FragColor = vec4(0.0);
            return;
          }
          float h = mod(uHour, 24.0);
          float wDawn = smoothstep(4.8, 6.2, h) * (1.0 - smoothstep(7.0, 8.4, h));
          float wDay = smoothstep(7.0, 8.8, h) * (1.0 - smoothstep(16.0, 17.8, h));
          float wSunset = smoothstep(16.0, 18.2, h) * (1.0 - smoothstep(19.6, 21.0, h));
          float clearSky = 1.0 - uRain * 0.85;
          float sunVis = (wDay + wSunset * 0.88 + wDawn * 0.65) * clearSky;
          if (sunVis <= 0.005) {
            gl_FragColor = vec4(0.0);
            return;
          }

          // Aspect-corrected screen coords with (0, 0) at top-left, +x right, +y down
          vec2 s = vec2(vUv.x * uAspect, 1.0 - vUv.y);
          // Ray direction falling ~37.5 deg down-right from upper-left canopy
          vec2 dir = vec2(0.793, 0.609);
          vec2 nrm = vec2(-0.609, 0.793);

          float along = dot(s, dir);
          float across = dot(s, nrm);

          // 4 broad, softly fanned golden shafts with independent slow sinusoidal breathing
          float b1 = 0.80 + 0.20 * sin(uTime * 0.45 + 0.0);
          float b2 = 0.82 + 0.18 * sin(uTime * 0.38 + 1.8);
          float b3 = 0.80 + 0.20 * sin(uTime * 0.50 + 3.4);
          float b4 = 0.78 + 0.22 * sin(uTime * 0.33 + 5.1);

          float r1 = exp(-pow((across + 0.06 + along * 0.025) / 0.085, 2.0)) * 0.85 * b1;
          float r2 = exp(-pow((across + 0.22) / 0.110, 2.0)) * 1.00 * b2;
          float r3 = exp(-pow((across + 0.38 - along * 0.025) / 0.095, 2.0)) * 0.86 * b3;
          float r4 = exp(-pow((across + 0.55 - along * 0.045) / 0.105, 2.0)) * 0.68 * b4;

          float shafts = clamp(r1 + r2 + r3 + r4, 0.0, 1.15);
          // Warm golden rays entering from upper-left canopy, gracefully fading before bottom & deep right water
          float alongFade = smoothstep(-0.05, 0.12, along) * (1.0 - smoothstep(0.52, 1.25, along));
          float topFade = 1.0 - smoothstep(0.36, 0.82, s.y);

          float rayAlpha = clamp(shafts * alongFade * topFade * sunVis * 0.13, 0.0, 0.14);
          vec3 rayCol = mix(vec3(1.0, 0.949, 0.80), vec3(1.0, 0.80, 0.54), wSunset * 0.65);

          // Screen blend: out = src + dst * (1 - src) -> zero blown-out white clipping!
          gl_FragColor = vec4(rayCol * rayAlpha, 1.0);
        }
      `,
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcColorFactor,
      depthTest: false,
      depthWrite: false,
    });
    const sunbeamMesh = new THREE.Mesh(screenQuadGeo, this.sunbeamShaderMat);
    sunbeamMesh.renderOrder = RENDER_LAYERS.GOD_RAYS;
    sunbeamMesh.frustumCulled = false;
    this.worldGroup.add(sunbeamMesh);

    // 7C. Soft Screen-Space Dark Corner Vignette (alpha 0.0 at center -> up to 0.24 on outer corners!)
    this.vignetteMat = new THREE.ShaderMaterial({
      uniforms: {
        uIsInterior: { value: 0.0 },
      },
      vertexShader: screenQuadVert,
      fragmentShader: /* glsl */ `
        uniform float uIsInterior;
        varying vec2 vUv;

        void main() {
          vec2 d = (vUv - 0.5) * 2.0;
          float dist = length(d * vec2(0.95, 1.02));
          float edge = smoothstep(0.66, 1.42, dist);
          float maxAlpha = uIsInterior > 0.5 ? 0.18 : 0.24;
          float alpha = edge * edge * maxAlpha;
          gl_FragColor = vec4(0.04, 0.08, 0.12, alpha);
        }
      `,
      transparent: true,
      blending: THREE.NormalBlending,
      depthTest: false,
      depthWrite: false,
    });
    const vignetteMesh = new THREE.Mesh(screenQuadGeo, this.vignetteMat);
    vignetteMesh.renderOrder = RENDER_LAYERS.VIGNETTE;
    vignetteMesh.frustumCulled = false;
    this.worldGroup.add(vignetteMesh);

    // Outer Forest Walk Boundaries (keeps player strictly inside the lush framed clearing!)
    this.colliders.push({ minX: -20, maxX: -11.6, minZ: -12, maxZ: 12 });
    this.colliders.push({ minX: -20, maxX: 20, minZ: -12, maxZ: -6.8 });
    this.colliders.push({ minX: -20, maxX: 20, minZ: 6.4, maxZ: 12 });
  }

  /**
   * Crisp 16-bit Pixel-Art Coastal Mist strictly along the outer dark-blue map cutoff
   * (West x <= -19, North z <= -11.5, South z >= +11.5) — NEVER covers playable trees or meadow!
   */
  buildDenseBorderFog(biome) {
    const palettes = {
      peninsula: { hi: '#3a5c54', mid: '#27433e', low: '#192e2d' },
      marsh:     { hi: '#325244', mid: '#213a31', low: '#152722' },
      fjord:     { hi: '#d6e9f7', mid: '#9bc0de', low: '#6b94b8' },
      atoll:     { hi: '#dfd0a0', mid: '#c4b482', low: '#9e8f62' },
      chasm:     { hi: '#613026', mid: '#3f1d17', low: '#26110e' },
      void:      { hi: '#4e397a', mid: '#322257', low: '#1e1236' },
    };
    const pal = palettes[biome?.id] || palettes.peninsula;

    // Extended canvas (50x36 world units -> 400x288 px at 8px/tile) covering the outer dark-blue margin!
    const EXT_W = MAP_COLS + 10;
    const EXT_H = MAP_ROWS + 12;
    const MIN_X = -EXT_W * 0.5;
    const MIN_Z = -EXT_H * 0.5;
    const S = 8;
    const FW = EXT_W * S;
    const FH = EXT_H * S;

    for (let layer = 0; layer < 2; layer++) {
      const c = document.createElement('canvas');
      c.width = FW;
      c.height = FH;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      const puffs = [];
      const seedOff = layer * 137;

      // 1. WEST Cutoff (x <= -19.2, covering the dark blue left void outside the map)
      for (let wz = -16.5; wz <= 16.5; wz += 1.2) {
        const j = hash2D(Math.round(wz * 10) + seedOff, 11);
        puffs.push({ x: -23.0, z: wz, r: 4.5 + j * 0.8 });
        puffs.push({ x: -20.2 + (j - 0.5) * 0.7, z: wz + 0.3, r: 2.3 + j * 0.65 });
      }

      // 2. NORTH Cutoff (z <= -11.4, covering the dark blue top void outside the map)
      for (let wx = -23.5; wx <= 23.5; wx += 1.35) {
        const j = hash2D(Math.round(wx * 10) + seedOff, 47);
        puffs.push({ x: wx, z: -15.2, r: 4.2 + j * 0.7 });
        puffs.push({ x: wx + 0.3, z: -12.3 + (j - 0.5) * 0.5, r: 1.9 + j * 0.55 });
      }

      // 3. SOUTH Cutoff (pushed cleanly below bottom viewport edge so no dark strip cuts across beaches!)
      for (let wx = -23.5; wx <= 23.5; wx += 1.35) {
        const j = hash2D(Math.round(wx * 10) + seedOff, 83);
        puffs.push({ x: wx, z: 18.6, r: 3.6 + j * 0.5 });
        puffs.push({ x: wx - 0.3, z: 16.0 + (j - 0.5) * 0.3, r: 1.4 + j * 0.35 });
      }

      const field = new Float32Array(FW * FH);
      for (const p of puffs) {
        const cx = (p.x - MIN_X) * S;
        const cy = (p.z - MIN_Z) * S;
        const rad = p.r * S;
        const x0 = Math.max(0, Math.floor(cx - rad));
        const x1 = Math.min(FW - 1, Math.ceil(cx + rad));
        const y0 = Math.max(0, Math.floor(cy - rad));
        const y1 = Math.min(FH - 1, Math.ceil(cy + rad));
        for (let y = y0; y <= y1; y++) {
          const dy = (y - cy) / rad;
          for (let x = x0; x <= x1; x++) {
            const dx = (x - cx) / rad;
            const d2 = dx * dx + dy * dy;
            if (d2 < 1.0) {
              const v = 1.0 - Math.sqrt(d2);
              const idx = y * FW + x;
              if (v > field[idx]) field[idx] = v;
            }
          }
        }
      }

      for (let y = 0; y < FH; y++) {
        for (let x = 0; x < FW; x++) {
          const v = field[y * FW + x];
          if (v <= 0.05) continue;
          const bayer = ((x & 1) * 2 + (y & 1)) / 4;
          if (v > 0.52) {
            ctx.fillStyle = layer === 0 ? pal.mid : pal.hi;
            ctx.fillRect(x, y, 1, 1);
          } else if (v > 0.30) {
            ctx.fillStyle = ((x + y) % 2 === 0 || v > 0.40) ? pal.mid : pal.low;
            ctx.fillRect(x, y, 1, 1);
          } else if (v > 0.16 && v > 0.16 + bayer * 0.14) {
            ctx.fillStyle = pal.low;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }

      const tex = canvasToPixelTexture(c, 1, 1, false);
      tex.userData.disposeOnClear = true;
      const geo = new THREE.PlaneGeometry(EXT_W, EXT_H);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: layer === 0 ? 0.94 : 0.78,
        depthTest: false,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 2.55 + layer * 0.10, 0);
      mesh.renderOrder = 460 + layer; // Strictly above all trees (max z=+12 -> renderOrder ~420)
      mesh.frustumCulled = false;
      this.worldGroup.add(mesh);
      this.borderFogMeshes.push({ mesh, layer });
    }
  }

  refreshCrateVisual() {}

  /**
   * Builds the cozy 2nd location: Fisherman's Cabin Interior via modular CabinInteriorBuilder!
   * Enforces strict grid snap, rotation = 0, NearestFilter, generateMipmaps = false, alphaTest = 0.5.
   */
  buildCabinInterior(aquariumFishIds = []) {
    buildCabinInteriorScene(this, aquariumFishIds);
  }

  refreshCabinAquarium(aquariumFishIds = []) {
    if (!this.isInterior || !this.cabinAquariumGroup) return;
    const disposedAqTex = new Set();
    while (this.cabinAquariumGroup.children.length > 0) {
      const ch = this.cabinAquariumGroup.children[0];
      this.cabinAquariumGroup.remove(ch);
      ch.traverse?.((node) => {
        if (node.geometry) node.geometry.dispose();
        if (node.material) {
          if (node.material.map && node.material.map.userData?.disposeOnClear && !disposedAqTex.has(node.material.map)) {
            disposedAqTex.add(node.material.map);
            node.material.map.dispose();
          }
          node.material.dispose();
        }
      });
    }
    this.cabinAquariumSwimmers = [];
    this.cabinAquariumBubbles = [];

    const pool = this.catalog?.lootCatalog || [];
    // Maximum 3 lively 3D fish inside the cabin aquarium!
    const chosen = (aquariumFishIds || [])
      .map((id) => pool.find((it) => it.id === id))
      .filter(Boolean)
      .slice(0, 3);

    // Exact 3D aquarium water volume locked to cabin_room_master.png glass (px=732..837, py=118..154)
    const tankCenterPx = 784.5;
    const shadowY = 0.052;
    const shadowTex = makeAquariumShadowTexture();

    // 3 harmonious non-overlapping 3D elliptical swimming orbits
    const orbitConfigs = [
      { basePy: 127.0, rxPx: 33.0, ryPx: 5.5, baseY: 0.34, yAmp: 0.06, size: 1.05, speed: 0.58, phase: 0.3, dir:  1 },
      { basePy: 137.0, rxPx: 30.0, ryPx: 6.0, baseY: 0.25, yAmp: 0.05, size: 0.96, speed: 0.48, phase: 2.5, dir: -1 },
      { basePy: 145.5, rxPx: 32.0, ryPx: 4.5, baseY: 0.18, yAmp: 0.04, size: 1.00, speed: 0.53, phase: 4.6, dir:  1 },
    ];

    chosen.forEach((entry, idx) => {
      const cfg = orbitConfigs[idx % orbitConfigs.length];
      const fish3d = build3DAquariumFish(entry, cfg.size);
      fish3d.root.position.set(cabinPxToX(tankCenterPx), cfg.baseY, cabinPyToZ(cfg.basePy, cfg.baseY));
      fish3d.root.traverse((node) => {
        if (node.isMesh) {
          node.renderOrder = 22 + idx;
          node.frustumCulled = false;
        }
      });
      this.cabinAquariumGroup.add(fish3d.root);

      // Matching soft underwater shadow gliding across the sandy tank bottom
      const shGeo = new THREE.PlaneGeometry(0.36 * cfg.size, cabinPhToD(6.0));
      shGeo.rotateX(-Math.PI / 2);
      const shMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.38,
        depthTest: false,
        depthWrite: false,
      });
      const shMesh = new THREE.Mesh(shGeo, shMat);
      shMesh.position.set(cabinPxToX(tankCenterPx), shadowY, cabinPyToZ(157.0, shadowY));
      shMesh.renderOrder = 16;
      shMesh.frustumCulled = false;
      this.cabinAquariumGroup.add(shMesh);

      this.cabinAquariumSwimmers.push({
        fish3d,
        shMesh,
        shMat,
        centerPx: tankCenterPx,
        rxPx: cfg.rxPx,
        ryPx: cfg.ryPx,
        basePy: cfg.basePy,
        baseY: cfg.baseY,
        yAmp: cfg.yAmp,
        shadowY,
        phase: cfg.phase,
        speed: cfg.speed,
        dir: cfg.dir,
        idx,
      });
    });

    // Crisp pixel air-bubbles rising strictly inside front water pane (py=156 -> py=115)
    const bc = document.createElement('canvas');
    bc.width = 4;
    bc.height = 4;
    const bctx = bc.getContext('2d');
    bctx.fillStyle = '#c8f9ff';
    bctx.fillRect(1, 0, 2, 4);
    bctx.fillRect(0, 1, 4, 2);
    bctx.fillStyle = '#ffffff';
    bctx.fillRect(1, 1, 1, 1);
    const bTex = canvasToPixelTexture(bc, 1, 1, false);
    bTex.userData.disposeOnClear = true;

    const bubbleColsPx = [748, 766, 784, 803, 821];
    const bubbleY = 0.072;
    bubbleColsPx.forEach((bPx, i) => {
      const bGeo = new THREE.PlaneGeometry(cabinPwToW(3.0), cabinPhToD(3.0));
      bGeo.rotateX(-Math.PI / 2);
      const bMat = new THREE.MeshBasicMaterial({
        map: bTex,
        transparent: true,
        opacity: 0.62,
        depthTest: false,
        depthWrite: false,
      });
      const bMesh = new THREE.Mesh(bGeo, bMat);
      bMesh.position.set(cabinPxToX(bPx), bubbleY, cabinPyToZ(154, bubbleY));
      bMesh.renderOrder = 25 + (i % 2);
      bMesh.frustumCulled = false;
      this.cabinAquariumGroup.add(bMesh);
      this.cabinAquariumBubbles.push({
        mesh: bMesh,
        mat: bMat,
        basePx: bPx,
        bubbleY,
        phase: i * 0.21,
        speed: 0.24 + (i % 3) * 0.06,
      });
    });
  }

  isWalkable(x, z) {
    if (this.isInterior) {
      const inMainFloor = x >= -6.65 && x <= 6.65 && z >= -3.15 && z <= 6.20;
      const inExitAlcove = x >= -1.15 && x <= 1.15 && z >= 5.45 && z <= 6.65;
      if (!inMainFloor && !inExitAlcove) return false;
      for (const c of this.colliders) {
        if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
          return false;
        }
      }
      return true;
    }

    if (x < -11.6 || z < -6.8 || z > 6.4) return false;
    const isTutorial = this.currentBiome?.id === 'peninsula';

    const onMainDock =
      x >= DOCK_BOUNDS.minX - 0.25 &&
      x <= DOCK_BOUNDS.maxX - 0.15 &&
      z >= DOCK_BOUNDS.minZ &&
      z <= DOCK_BOUNDS.maxZ;

    // Pier wings are only built on the main dock geometry when present (never ghost-walkable water on other biomes!)
    const onPierWings = false;

    const onLand = x <= getShoreX(z) - 0.30;
    if (!onMainDock && !onPierWings && !onLand) return false;

    for (const c of this.colliders) {
      if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
        return false;
      }
    }
    return true;
  }

  getSurfaceY() {
    return 0.30;
  }

  update(dt, elapsedTime, particles, envState = null) {
    if (this.isInterior) {
      const hour = envState?.hour ?? 9.5;
      const isRaining = Boolean(envState?.isRaining);
      const phaseName = envState?.phaseName || 'day';
      const playerX = envState?.playerX ?? 0;
      const playerZ = envState?.playerZ ?? 2;
      const activeCabinKey = envState?.activeCabinKey || null;
      const isNight = phaseName === 'night';

      // 1. Animate up to 3 genuine 3D fish swimming along smooth 3D elliptical orbits inside the glass!
      for (const af of this.cabinAquariumSwimmers) {
        const angle = (elapsedTime * af.speed + af.phase) * af.dir;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);

        // 3D elliptical position locked inside the painted aquarium glass pane
        const curPx = af.centerPx + cosA * af.rxPx;
        // sinA > 0 -> front half (near viewer glass), sinA < 0 -> back half (behind foreground corals!)
        const depthNorm = 0.5 - 0.5 * sinA; // 0.0 = front glass, 1.0 = back glass
        const curPy = af.basePy + sinA * af.ryPx;
        const curY = af.baseY + Math.sin(elapsedTime * 1.4 + af.phase) * af.yAmp;

        const wx = cabinPxToX(curPx);
        const wz = cabinPyToZ(curPy, curY);
        af.fish3d.root.position.set(wx, curY, wz);

        // Tangent velocity vector in 3D for smooth, natural 3D body heading (ZERO flat snapping!)
        const vx = -sinA * af.rxPx * af.dir;
        const vz =  cosA * af.ryPx * af.dir * 1.35;
        af.fish3d.root.rotation.y = Math.atan2(-vz, vx);
        // Gentle vertical pitch matching vertical bobbing
        af.fish3d.root.rotation.z = Math.cos(elapsedTime * 1.4 + af.phase) * 0.09;

        // Articulated 3D tail wag & pectoral fin flutter!
        const swimWave = Math.sin(elapsedTime * 7.8 + af.phase);
        af.fish3d.tailPivot.rotation.y = swimWave * 0.42;
        af.fish3d.leftFinPivot.rotation.z = Math.sin(elapsedTime * 5.2 + af.phase) * 0.28;
        af.fish3d.rightFinPivot.rotation.z = -Math.sin(elapsedTime * 5.2 + af.phase) * 0.28;

        // Update 3D underwater depth tint & dynamically sort behind/in-front of foreground corals (renderOrder=21)
        const desiredOrder = sinA < -0.1 ? (18 + af.idx) : (22 + af.idx);
        af.fish3d.root.traverse((node) => {
          if (node.isMesh) node.renderOrder = desiredOrder;
        });
        for (const m of af.fish3d.materials) {
          if (m?.uniforms?.uTime) m.uniforms.uTime.value = elapsedTime;
          if (m?.uniforms?.uDepth) m.uniforms.uDepth.value = 0.15 + depthNorm * 0.65;
        }

        // Sync soft underwater shadow gliding across the sandy bottom beneath the 3D fish
        if (af.shMesh) {
          const sandPy = 155.5 + sinA * 2.5;
          af.shMesh.position.set(wx, af.shadowY, cabinPyToZ(sandPy, af.shadowY));
          const shScale = 0.85 + depthNorm * 0.25;
          af.shMesh.scale.set(shScale, 1, 1);
          if (af.shMat) {
            af.shMat.opacity = 0.42 * (1.0 - depthNorm * 0.42);
          }
        }
      }

      // 2. Animate crisp pixel air-bubbles rising strictly inside front water pane (py=156 -> py=115)
      for (const bb of (this.cabinAquariumBubbles || [])) {
        const t = (elapsedTime * bb.speed + bb.phase) % 1;
        const curPy = 156.0 - t * 41.0;
        const curPx = bb.basePx + Math.sin(elapsedTime * 3.8 + bb.phase * 10.0) * 1.6;
        bb.mesh.position.x = cabinPxToX(curPx);
        bb.mesh.position.z = cabinPyToZ(curPy, bb.bubbleY);
        const env = t < 0.14 ? t / 0.14 : t > 0.84 ? Math.max(0, (1 - t) / 0.16) : 1.0;
        bb.mat.opacity = 0.62 * env;
      }

      // 3. Animate live aquarium water caustics + front glass reflection sheen
      if (this.cabinAquariumWaterMat?.uniforms) {
        this.cabinAquariumWaterMat.uniforms.uTime.value = elapsedTime;
      }
      if (this.cabinAquariumGlassMat?.uniforms) {
        this.cabinAquariumGlassMat.uniforms.uTime.value = elapsedTime;
      }
      if (this.cabinTvShaderMat?.uniforms) {
        this.cabinTvShaderMat.uniforms.uTime.value = elapsedTime;
      }

      // 4. Living Window Shader (synchronized with outdoor time-of-day & rain!)
      if (this.cabinWindowShaderMat?.uniforms) {
        this.cabinWindowShaderMat.uniforms.uHour.value = hour;
        this.cabinWindowShaderMat.uniforms.uTime.value = elapsedTime;
        this.cabinWindowShaderMat.uniforms.uRain.value = isRaining ? 1.0 : 0.0;
      }

      // 5. Cozy Desk Oil Lamp, Wall Lanterns, Aquarium & TV glow pools (bright & warm at dusk/night!)
      const glowBoost = isNight ? 1.45 : (phaseName === 'sunset' || phaseName === 'dawn' ? 1.18 : 0.85);
      if (this.cabinFireGlowMat) {
        const flick = 0.56 + Math.sin(elapsedTime * 7.2) * 0.07 + Math.cos(elapsedTime * 11.7) * 0.04;
        this.cabinFireGlowMat.opacity = Math.min(0.95, flick * glowBoost);
      }
      for (const lg of (this.cabinLanternGlows || [])) {
        const fl = 1.0 + Math.sin(elapsedTime * 6.4 + lg.phase) * 0.08 + Math.cos(elapsedTime * 10.3 + lg.phase) * 0.05;
        const coreBase = isNight ? 0.82 : (phaseName === 'sunset' || phaseName === 'dawn' ? 0.62 : 0.34);
        const spillBase = isNight ? 0.72 : (phaseName === 'sunset' || phaseName === 'dawn' ? 0.46 : 0.20);
        if (lg.coreMat) lg.coreMat.opacity = Math.min(0.95, coreBase * fl);
        if (lg.spillMat) lg.spillMat.opacity = Math.min(0.88, spillBase * fl);
      }
      if (this.cabinAquariumGlowMat) {
        const pulse = 0.44 + Math.sin(elapsedTime * 2.1) * 0.05;
        this.cabinAquariumGlowMat.opacity = Math.min(0.85, pulse * glowBoost);
      }
      if (this.cabinTvGlowMat) {
        const tvF = 0.34 + Math.sin(elapsedTime * 14.0) * 0.04;
        this.cabinTvGlowMat.opacity = Math.min(0.75, tvF * glowBoost);
      }

      // 6. Soft Proximity Warm Lighting (NO outlines — gently illuminates the interior object when walking close!)
      const pg = this.cabinProximityGlow;
      if (pg) {
        const spec = activeCabinKey ? CABIN_PROXIMITY_GLOW_SPECS[activeCabinKey] : null;
        const lerpK = Math.min(1, dt * 8.5);
        if (spec) {
          if (pg.activeKey !== activeCabinKey) {
            pg.activeKey = activeCabinKey;
            pg.mesh.position.set(cabinPxToX(spec.px), 0.03, cabinPyToZ(spec.py, 0.03));
            pg.mesh.scale.set(spec.rx, 1, spec.rz);
            pg.mat.color.setHex(spec.color);
          }
          const pulse = 0.90 + 0.10 * Math.sin(elapsedTime * 2.6);
          pg.opacity += (spec.maxOpacity * pulse - pg.opacity) * lerpK;
        } else {
          pg.opacity += (0.0 - pg.opacity) * lerpK;
          if (pg.opacity < 0.005) {
            pg.opacity = 0.0;
            pg.activeKey = null;
          }
        }
        pg.mat.opacity = pg.opacity;
      }

      // 7. Unified Riftwater Cove Post-Lighting Shaders inside cabin (Atmosphere, Color Grade, Window God Rays)
      if (this.atmosphereMat?.uniforms) {
        this.atmosphereMat.uniforms.uHour.value = hour;
        this.atmosphereMat.uniforms.uTime.value = elapsedTime;
        this.atmosphereMat.uniforms.uRain.value = isRaining ? 1.0 : 0.0;
        if (this.atmosphereMat.uniforms.uPlayerPos) {
          this.atmosphereMat.uniforms.uPlayerPos.value.set(playerX, playerZ);
        }
      }
      if (this.colorGradeMat?.uniforms) {
        this.colorGradeMat.uniforms.uHour.value = hour;
        this.colorGradeMat.uniforms.uRain.value = isRaining ? 1.0 : 0.0;
      }
      if (this.sunbeamShaderMat?.uniforms) {
        this.sunbeamShaderMat.uniforms.uHour.value = hour;
        this.sunbeamShaderMat.uniforms.uTime.value = elapsedTime;
        this.sunbeamShaderMat.uniforms.uRain.value = isRaining ? 1.0 : 0.0;
      }

      // 8. Gentle floating sunlit dust motes inside the cabin window beam!
      if (particles?.spawnCabinDustMote) {
        this._cabinMoteTimer = (this._cabinMoteTimer || 0) - dt;
        if (this._cabinMoteTimer <= 0) {
          this._cabinMoteTimer = 0.55 + Math.random() * 0.55;
          // Concentrate dust motes in the diagonal sunbeam from the window toward the rug
          const tBeam = Math.random();
          const mx = 2.4 - tBeam * 4.4 + (Math.random() - 0.5) * 2.2;
          const mz = -4.2 + tBeam * 5.8 + (Math.random() - 0.5) * 1.8;
          particles.spawnCabinDustMote(mx, mz, !isNight);
        }
      }
      return;
    }

    // 1. Animate 2-Frame Crisp Pixel-Art Water Shoreline Foam (2 FPS)
    if (this.waterFoamMesh && this.waterFoamFrames.length === 2) {
      const fIdx = Math.floor(elapsedTime * 2.0) % 2;
      if (this.waterFoamMesh.material.map !== this.waterFoamFrames[fIdx]) {
        this.waterFoamMesh.material.map = this.waterFoamFrames[fIdx];
        this.waterFoamMesh.material.needsUpdate = true;
      }
    }

    // 1.5. Gently Drift Dense 16-Bit Border Fog Banks (West, North & South!)
    for (const fg of this.borderFogMeshes) {
      if (fg.layer === 0) {
        fg.mesh.position.x = Math.sin(elapsedTime * 0.42) * 0.24;
        fg.mesh.position.z = Math.cos(elapsedTime * 0.31) * 0.14;
      } else {
        fg.mesh.position.x = Math.cos(elapsedTime * 0.34) * 0.32;
        fg.mesh.position.z = Math.sin(elapsedTime * 0.28) * 0.18;
      }
    }

    // 1.5. Animate Swaying Underwater Kelp (1.6 FPS, unified 32 px/unit!)
    const ex = this.catalog?.extra || {};
    if (this.kelpEntries.length > 0 && ex.kelp_1 && ex.kelp_2) {
      const baseFrame = Math.floor(elapsedTime * 1.6) % 2;
      const qK1 = quantizeSpriteToPPU(ex.kelp_1, 1.12, UNIFIED_PPU);
      const qK2 = quantizeSpriteToPPU(ex.kelp_2, 1.12, UNIFIED_PPU);
      for (const k of this.kelpEntries) {
        const tex = (baseFrame + k.phase) % 2 === 0 ? qK1.texture : qK2.texture;
        if (k.mat.map !== tex) {
          k.mat.map = tex;
          k.mat.needsUpdate = true;
        }
      }
    }

    // 1.8. Animate Harbor Shopkeeper NPC (idle breathing + friendly wave, unified 32 px/unit!)
    if (this.shopkeeperEntry && ex.npc_idle_1) {
      const px = envState?.playerX;
      const pz = envState?.playerZ;
      const near =
        typeof px === 'number' && typeof pz === 'number' &&
        Math.hypot(px - this.shopkeeperEntry.x, pz - this.shopkeeperEntry.z) < 3.6;
      const rawNpc = near && ex.npc_wave
        ? ex.npc_wave
        : (Math.floor(elapsedTime * 1.1) % 2 === 0 ? ex.npc_idle_1 : (ex.npc_idle_2 || ex.npc_idle_1));
      const npcSpr = rawNpc ? quantizeSpriteToPPU(rawNpc, this.shopkeeperEntry.height, UNIFIED_PPU) : null;
      if (npcSpr && this.shopkeeperEntry.mat.map !== npcSpr.texture) {
        this.shopkeeperEntry.mat.map = npcSpr.texture;
        this.shopkeeperEntry.mat.needsUpdate = true;
        if (this.shopkeeperEntry.sprite) {
          const newW = this.shopkeeperEntry.height * (npcSpr.width / Math.max(1, npcSpr.height));
          this.shopkeeperEntry.sprite.scale.set(newW, this.shopkeeperEntry.height, 1);
          // Anchor torso & feet identically on the left while the waving arm extends right!
          this.shopkeeperEntry.sprite.position.x = (newW - this.shopkeeperEntry.baseW) * 0.5;
        }
      }
    }

    // 1.8b. Gently bob floating '?' signpost markers
    if (this.chestAlertSprite && this.chestAlertSprite.visible) {
      this.chestAlertSprite.position.y = 1.72 + Math.sin(elapsedTime * 3.4) * 0.08;
    }
    if (this.boatArrowSprite && this.boatArrowSprite.visible) {
      this.boatArrowSprite.position.y = 1.54 + Math.sin(elapsedTime * 3.2 + 1.0) * 0.08;
    }
    if (this.pierSignAlertSprite && this.pierSignAlertSprite.visible) {
      this.pierSignAlertSprite.position.y = 1.42 + Math.sin(elapsedTime * 3.1 + 2.0) * 0.06;
    }
    if (this.crossroadsAlertSprite && this.crossroadsAlertSprite.visible) {
      this.crossroadsAlertSprite.position.y = 1.66 + Math.sin(elapsedTime * 3.0 + 0.5) * 0.06;
    }

    // 2. Animate Rift Portal Cosmic Vortex
    const vFrames = this.catalog?.sheet2?.portal?.vortexFrames;
    if (this.vortexSpriteMat && vFrames && vFrames.length > 0) {
      const fIdx = Math.floor(elapsedTime * 7.5) % vFrames.length;
      if (this.vortexSpriteMat.map !== vFrames[fIdx].texture) {
        this.vortexSpriteMat.map = vFrames[fIdx].texture;
        this.vortexSpriteMat.needsUpdate = true;
      }
    }

    this.portalMoteTimer += dt;
    if (this.portalMoteTimer >= 0.85 && particles) {
      this.portalMoteTimer = 0;
      const col = Math.random() < 0.5 ? '#b388ff' : '#74f7ff';
      particles.spawnWaterGlint(
        -8.5 + (Math.random() - 0.5) * 2.2,
        1.4 + Math.random() * 1.6,
        -4.9,
        col,
        0.30
      );
    }

    this.bubbleTimer += dt;
    if (this.bubbleTimer >= 0.85 && particles) {
      this.bubbleTimer = 0;
      const bz = -5.5 + Math.random() * 11.5;
      const bx = getShoreX(bz) + 1.5 + Math.random() * 7.5;
      const bubbleCol =
        this.currentBiome?.id === 'chasm' ? '#ffaa44' :
        this.currentBiome?.id === 'void'  ? '#d8b4fe' :
        '#c2fcff';
      particles.spawnUnderwaterBubble(bx, bz, bubbleCol, 0.16);
    }

    if (envState && this.atmosphereMat) {
      const {
        hour = 9.5,
        phaseName,
        isRaining,
        camX = 0,
        camZ = 0,
        playerX = 0,
        playerZ = 0,
        bobberX = 0,
        bobberZ = 0,
        bobberActive = false,
      } = envState;

      // Update dynamic GLSL Day/Night + Point-Light Lighting Shader uniforms
      if (this.atmosphereMat.uniforms) {
        this.atmosphereMat.uniforms.uHour.value = hour;
        this.atmosphereMat.uniforms.uTime.value = elapsedTime;
        this.atmosphereMat.uniforms.uRain.value = isRaining ? 1.0 : 0.0;
        this.atmosphereMat.uniforms.uIsInterior.value = this.isInterior ? 1.0 : 0.0;
        this.atmosphereMat.uniforms.uPlayerPos.value.set(playerX, playerZ);
        this.atmosphereMat.uniforms.uBobberPos.value.set(bobberX, bobberZ);
        this.atmosphereMat.uniforms.uBobberActive.value = bobberActive ? 1.0 : 0.0;
      }
      if (this.colorGradeMat?.uniforms) {
        this.colorGradeMat.uniforms.uHour.value = hour;
        this.colorGradeMat.uniforms.uRain.value = isRaining ? 1.0 : 0.0;
        this.colorGradeMat.uniforms.uIsInterior.value = this.isInterior ? 1.0 : 0.0;
      }
      if (this.sunbeamShaderMat?.uniforms) {
        this.sunbeamShaderMat.uniforms.uHour.value = hour;
        this.sunbeamShaderMat.uniforms.uTime.value = elapsedTime;
        this.sunbeamShaderMat.uniforms.uRain.value = isRaining ? 1.0 : 0.0;
        this.sunbeamShaderMat.uniforms.uIsInterior.value = this.isInterior ? 1.0 : 0.0;
        this.sunbeamShaderMat.uniforms.uAspect.value = envState.viewportAspect || (16 / 9);
      }
      if (this.vignetteMat?.uniforms) {
        this.vignetteMat.uniforms.uIsInterior.value = this.isInterior ? 1.0 : 0.0;
      }
      if (this.waterFxShaderMat?.uniforms) {
        this.waterFxShaderMat.uniforms.uHour.value = hour;
        this.waterFxShaderMat.uniforms.uTime.value = elapsedTime;
        this.waterFxShaderMat.uniforms.uRain.value = isRaining ? 1.0 : 0.0;
        this.waterFxShaderMat.uniforms.uIsInterior.value = this.isInterior ? 1.0 : 0.0;
      }

      // Smooth warm amber halo around street lamps (gentle sunlit warmth by day, rich amber at dusk/night)
      let haloOpacity = 0.18;
      const isLampNight = phaseName === 'night';
      const isLampDusk = !isLampNight && (phaseName === 'sunset' || phaseName === 'dawn' || isRaining);
      if (isLampNight) {
        haloOpacity = 0.50;
      } else if (isLampDusk) {
        haloOpacity = 0.40;
      }

      // Animate all street lamps from `public/light.jpeg` (unlit by day, warm flicker at dusk/night!)
      for (const entry of this.lamppostEntries) {
        let nextTex = entry.dayTex;
        if (isLampNight && entry.nightTexs && entry.nightTexs.length > 0) {
          const idx = Math.floor(elapsedTime * 7.5 + (entry.phase || 0)) % entry.nightTexs.length;
          nextTex = entry.nightTexs[idx];
        } else if (isLampDusk && entry.duskTexs && entry.duskTexs.length > 0) {
          const idx = Math.floor(elapsedTime * 4.5 + (entry.phase || 0)) % entry.duskTexs.length;
          nextTex = entry.duskTexs[idx];
        }
        if (nextTex && entry.spriteMat.map !== nextTex) {
          entry.spriteMat.map = nextTex;
          entry.spriteMat.needsUpdate = true;
        }
        const fl = Math.sin(elapsedTime * 4.2 + (entry.phase || 0)) * 0.025 + Math.cos(elapsedTime * 7.1 + (entry.phase || 0)) * 0.012;
        entry.haloMat.opacity = Math.max(0, Math.min(1, haloOpacity + fl));
      }

      // Pulsating Dynamic Portal Glow (smooth sin(time) radius AND brightness breathing, day & night!)
      for (const pg of this.portalGlowEntries) {
        const baseOp =
          phaseName === 'night' ? pg.nightOp :
          (phaseName === 'sunset' || phaseName === 'dawn' || isRaining) ? pg.duskOp : pg.dayOp;
        const wave = Math.sin(elapsedTime * pg.speed + pg.phase);
        const sMult = 1.0 + wave * pg.pulseScale;
        pg.obj.scale.set(pg.baseScaleX * sMult, pg.baseScaleY * sMult, pg.baseScaleZ * sMult);
        pg.mat.opacity = Math.max(0, Math.min(1, baseOp + wave * pg.pulseOp));
      }

      for (const nl of this.nightLightEntries) {
        const baseOp =
          phaseName === 'night' ? nl.nightOp :
          (phaseName === 'sunset' || phaseName === 'dawn' || isRaining) ? nl.duskOp : (nl.dayOp || 0.0);
        nl.mat.opacity = baseOp > 0
          ? Math.max(0, Math.min(1, baseOp + Math.sin(elapsedTime * 3.8 + nl.phase) * nl.flicker))
          : 0;
      }

      // Subtle Wind Sway on trees & shoreline reeds
      const windMult = isRaining ? 1.55 : 1.0;
      for (const sw of this.swayEntries) {
        sw.mat.rotation = sw.baseRot + Math.sin(elapsedTime * 1.45 + sw.phase) * sw.amp * windMult;
      }

      // Dynamic Sun-Aligned & Evening/Night Colored Multiply Shadows
      const eveningStretch =
        phaseName === 'night' ? 1.0 :
        phaseName === 'sunset' ? 0.85 :
        phaseName === 'dawn' ? 0.55 : 0.0;
      for (const se of this.shadowEntries) {
        const bX = se.baseX || 0;
        se.mesh.position.x = bX + eveningStretch * 0.22 * Math.min(2.2, se.heightWorld * 0.55);
        se.mesh.position.z = se.baseZ - eveningStretch * 0.12 * Math.min(2.2, se.heightWorld * 0.5);
        se.mesh.scale.set(1.0 + eveningStretch * 0.24, 1.0, 1.0 + eveningStretch * 0.14);
      }

      if ((phaseName === 'night' || phaseName === 'sunset') && !isRaining) {
        this.fireflyTimer += dt;
        const ffInterval = phaseName === 'night' ? 0.34 : 0.58;
        if (this.fireflyTimer >= ffInterval) {
          this.fireflyTimer = 0;
          const fz = -6.2 + Math.random() * 12.2;
          // Drift over grassy meadow, shallow shoreline reeds, and the top-right islet
          const fx = Math.random() < 0.24
            ? 5.2 + Math.random() * 4.4
            : -10.5 + Math.random() * (getShoreX(fz) + 12.8);
          particles.spawnFirefly(fx, 0.45 + Math.random() * 0.95, fz);

          // Warm golden dust motes catching the streetlamp light near Old Barnaby
          if (Math.random() < 0.45) {
            particles.spawnWaterGlint(
              -4.75 + (Math.random() - 0.5) * 2.4,
              0.7 + Math.random() * 1.1,
              -1.92 + (Math.random() - 0.5) * 2.0,
              '#ffd578',
              0.18 + Math.random() * 0.08
            );
          }

          // Swirling magical magenta/violet sparks around the Stone Portal
          if (Math.random() < 0.55) {
            particles.spawnWaterGlint(
              -8.5 + (Math.random() - 0.5) * 3.4,
              0.6 + Math.random() * 2.1,
              -4.6 + (Math.random() - 0.5) * 2.4,
              Math.random() < 0.5 ? '#f472ff' : '#a855f7',
              0.22 + Math.random() * 0.10
            );
          }

          // Occasional subtle animated moonlit pixel sparkle strictly on open water (renderOrder=25, BELOW pier & boat!)
          if (phaseName === 'night' && Math.random() < 0.42) {
            const sz = -6.2 + Math.random() * 12.4;
            const sx = getShoreX(sz) + 1.6 + Math.random() * 11.5;
            const onDock = sx <= DOCK_BOUNDS.maxX + 0.6 && sz >= DOCK_BOUNDS.minZ - 0.6 && sz <= DOCK_BOUNDS.maxZ + 0.6;
            const onBoat = Math.hypot(sx - 4.55, sz - 3.15) < 1.6;
            const onIsland = sx >= AUTO_ISLAND.minX - 0.4 && sx <= AUTO_ISLAND.maxX + 0.4 && sz >= AUTO_ISLAND.minZ - 0.4 && sz <= AUTO_ISLAND.maxZ + 0.4;
            if (!onDock && !onBoat && !onIsland) {
              particles.spawnWaterGlint(sx, 0.16, sz, Math.random() < 0.5 ? '#d8f4ff' : '#fff8dc', 0.24 + Math.random() * 0.08, 25);
            }
          }
        }
      }

      // Gleaming Daytime Sun Specular Sparkles strictly on open water (renderOrder=25, BELOW pier, boat & shore!)
      if (phaseName === 'day' && !isRaining) {
        this.fireflyTimer += dt;
        if (this.fireflyTimer >= 0.42) {
          this.fireflyTimer = 0;
          const sz = -6.2 + Math.random() * 12.4;
          const sx = getShoreX(sz) + 1.6 + Math.random() * 13.0;
          const onDock = sx <= DOCK_BOUNDS.maxX + 0.6 && sz >= DOCK_BOUNDS.minZ - 0.6 && sz <= DOCK_BOUNDS.maxZ + 0.6;
          const onBoat = Math.hypot(sx - 4.55, sz - 3.15) < 1.6;
          const onIsland = sx >= AUTO_ISLAND.minX - 0.4 && sx <= AUTO_ISLAND.maxX + 0.4 && sz >= AUTO_ISLAND.minZ - 0.4 && sz <= AUTO_ISLAND.maxZ + 0.4;
          if (!onDock && !onBoat && !onIsland) {
            particles.spawnWaterGlint(sx, 0.16, sz, '#fffbe0', 0.24 + Math.random() * 0.10, 25);
          }
          // Subtle floating pollen/dust motes catching the oblique sunlight over grass
          if (Math.random() < 0.50) {
            const pz = -5.5 + Math.random() * 11.0;
            const px0 = -9.5 + Math.random() * (getShoreX(pz) + 8.0);
            particles.spawnWaterGlint(px0, 0.7 + Math.random() * 1.4, pz, '#fff1b8', 0.16 + Math.random() * 0.06, 425);
          }
        }
      }

      if (isRaining) {
        this.rainSpawnAcc += dt * 36;
        while (this.rainSpawnAcc >= 1) {
          this.rainSpawnAcc -= 1;
          particles.spawnRainStreak(camX, camZ);
        }
      }
    }

    this.ambientTimer += dt;
    const rippleInterval = envState?.isRaining ? 0.16 : 1.35;
    if (this.ambientTimer >= rippleInterval) {
      this.ambientTimer = 0;
      const wz = (Math.random() - 0.5) * 14.5;
      const wx = getShoreX(wz) + 1.2 + Math.random() * 13.5;
      particles.spawnRipple(wx, wz, envState?.isRaining ? 0.58 : 0.85, envState?.isRaining ? '#b8dcff' : '#ffffff');
    }
  }
}
