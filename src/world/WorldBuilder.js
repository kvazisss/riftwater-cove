import * as THREE from 'three';
import { canvasToPixelTexture, quantizeSpriteToPPU } from '../gfx/SpriteAtlasSlicer.js';
import { SheetAssetCatalog } from '../gfx/SheetAssetCatalog.js';
import { buildCabinInteriorScene } from './CabinInteriorBuilder.js';
import { t } from '../i18n.js';

// Camera pitch foreshortening factor (camera at y=24, z=+20 -> sin(50.19°) = 0.76822)
// Dividing flat XZ plane depth by CAM_SIN_PITCH gives exact 1:1 square pixels matching camera-facing sprites!
const CAM_SIN_PITCH = 24.0 / Math.hypot(24.0, 20.0);
const UNIFIED_PPU = 36;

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
      x: -3.75, z: -3.00,
      standX: -3.75, standZ: -1.70,
      interactRadius: 2.4,
      promptHeight: 2.1,
      label: t('lm_cabin_tv'),
    },
    cabin_window: {
      x: -1.25, z: -3.70,
      standX: -1.25, standZ: -2.25,
      interactRadius: 2.3,
      promptHeight: 2.6,
      label: t('lm_cabin_window'),
    },
    cabin_clock: {
      x: 0.05, z: -4.25,
      standX: 0.05, standZ: -1.80,
      interactRadius: 2.5,
      promptHeight: 2.6,
      label: t('lm_cabin_clock'),
    },
    cabin_chest: {
      x: 0.05, z: -2.95,
      standX: 0.05, standZ: -1.65,
      interactRadius: 2.2,
      promptHeight: 1.60,
      label: t('lm_cabin_chest'),
    },
    cabin_aquarium: {
      x: 2.10, z: -3.05,
      standX: 2.10, standZ: -1.75,
      interactRadius: 2.5,
      promptHeight: 2.7,
      label: t('lm_cabin_aquarium'),
    },
    cabin_rods: {
      x: 4.52, z: -2.55,
      standX: 4.30, standZ: -1.60,
      interactRadius: 2.5,
      promptHeight: 2.3,
      label: t('lm_cabin_rods'),
    },
    cabin_workbench: {
      x: 5.45, z: 1.15,
      standX: 3.90, standZ: 1.15,
      interactRadius: 2.5,
      promptHeight: 2.3,
      label: t('lm_cabin_workbench'),
    },
    cabin_bestiary: {
      x: 5.45, z: 4.55,
      standX: 3.60, standZ: 4.55,
      interactRadius: 2.5,
      promptHeight: 2.3,
      label: t('lm_cabin_bestiary'),
    },
    cabin_leaderboard: {
      x: -5.45, z: 4.45,
      standX: -4.05, standZ: 4.45,
      interactRadius: 2.5,
      promptHeight: 2.5,
      label: t('lm_cabin_leaderboard'),
    },
    cabin_exit: {
      x: 0.0, z: 6.15,
      standX: 0.0, standZ: 5.20,
      interactRadius: 2.1,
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
    this.chestIsOpen = false;
    this.vortexSpriteMat = null;
    this.waterFoamMesh = null;
    this.waterFoamFrames = [];
    this.kelpEntries = [];
    this.shopkeeperEntry = null;
    this.borderFogMeshes = [];
    this.atmosphereMat = null;
    this.lamppostEntries = [];
    this.ambientTimer = 0;
    this.bubbleTimer = 0;
    this.portalMoteTimer = 0;
    this.rainSpawnAcc = 0;
    this.fireflyTimer = 0;
    this.currentBiome = null;
    this.isInterior = false;
    this.cabinWindowSkyMat = null;
    this.cabinFireGlowMat = null;
    this.cabinAquariumSwimmers = [];
    this.cabinAquariumGroup = null;
  }

  setCatalog(catalog) {
    this.catalog = catalog;
  }

  clearWorld() {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.colliders = [];
    this.occupiedFootprints = [];
    this.lamppostEntries = [];
    this.kelpEntries = [];
    this.shopkeeperEntry = null;
    this.borderFogMeshes = [];
    this.vortexSpriteMat = null;
    this.crateSpriteMat = null;
    this.chestIsOpen = false;
    this.waterFoamMesh = null;
    this.waterFoamFrames = [];
    this.atmosphereMat = null;
    this.isInterior = false;
    this.cabinWindowSkyMat = null;
    this.cabinFireGlowMat = null;
    this.cabinAquariumSwimmers = [];
    this.cabinAquariumGroup = null;
  }

  setChestOpen(isOpen) {
    this.chestIsOpen = Boolean(isOpen);
    const ex = this.catalog?.extra || {};
    const raw = this.chestIsOpen ? ex.chest_open : ex.chest_closed;
    const spr = raw ? quantizeSpriteToPPU(raw, 1.08, UNIFIED_PPU) : null;
    if (this.crateSpriteMat && spr) {
      this.crateSpriteMat.map = spr.texture;
      this.crateSpriteMat.needsUpdate = true;
    }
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
      const shData = SheetAssetCatalog.getProjectedShadow(spr, { contactScale: shadowScale });
      if (shData) {
        const shW = widthWorld * shData.scaleW;
        const shD = Math.max(0.45, heightWorld * shData.scaleH);
        const shGeo = new THREE.PlaneGeometry(shW, shD);
        shGeo.rotateX(-Math.PI / 2);
        const shMat = new THREE.MeshBasicMaterial({
          map: shData.texture,
          transparent: true,
          opacity: 0.92,
          depthTest: false,
          depthWrite: false,
        });
        const sh = new THREE.Mesh(shGeo, shMat);
        sh.position.set(0, 0.012, 0.08);
        sh.renderOrder = 36;
        sh.frustumCulled = false;
        group.add(sh);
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
   * Crisp 16-bit Pixel-Art Wooden Pier Shadow (Strict THREE.NearestFilter — ZERO blur!)
   */
  createDockPixelShadowMesh(dockW, dockH) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 32;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = 'rgba(10, 38, 48, 0.42)';
    ctx.fillRect(4, 6, 56, 12);
    ctx.fillStyle = 'rgba(10, 38, 48, 0.24)';
    ctx.fillRect(6, 18, 52, 4);
    [10, 24, 38, 52].forEach((px0) => {
      ctx.fillStyle = 'rgba(10, 38, 48, 0.48)';
      ctx.fillRect(px0, 18, 4, 8);
    });

    const tex = canvasToPixelTexture(c, 1, 1, false);
    const geo = new THREE.PlaneGeometry(dockW * 1.04, dockH * 1.12);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((DOCK_BOUNDS.minX + DOCK_BOUNDS.maxX) * 0.5 + 0.14, 0.145, 1.48);
    mesh.renderOrder = 18;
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
        if (tz < 0 || tz >= MAP_ROWS) return false;
        if (tx < 0) return false;
        if (isAutoIslandTile(tx, tz)) return false;
        if (tx >= MAP_COLS) return true;
        return tx >= SHORE_COL_BY_ROW[tz];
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
        wShallow: '#4fd1c5', wShalHi: '#6be2d6', wMidA: '#2d99ad', wMidB: '#1f7491', wMidTrench: '#1a6580', wDeep: '#165272', wTrench: '#124461',
        flagRim: '#445360', flagMid: '#8598a6', flagHi: '#a9bcc9', flagSpec: '#c4d5e0', flagShade: '#697b8b',
      },
      marsh: {
        gBase: '#33482d', gLight: '#435e38', gDark: '#253621', gShade: '#192618',
        dBase: '#5d5342', dLight: '#736752', dDark: '#473f32', dEdge: '#2e2921', dRim: '#23331f',
        bankDark: '#16241a', bankSoil: '#4a3d2e', bankHi: '#69563f', shoreShadow1: '#114d3d', shoreShadow2: '#1b6e56',
        wShallow: '#39b385', wShalHi: '#4ec999', wMidA: '#21785e', wMidB: '#134d42', wMidTrench: '#0f3d35', wDeep: '#0a2b29', wTrench: '#061f1e',
        flagRim: '#28362a', flagMid: '#556958', flagHi: '#6f8572', flagSpec: '#879e89', flagShade: '#3e4f41',
      },
      fjord: {
        gBase: '#dceaf7', gLight: '#eef7ff', gDark: '#bdd4eb', gShade: '#9dbbd9',
        dBase: '#c4d9ed', dLight: '#daeafa', dDark: '#a3bed9', dEdge: '#7a9ab8', dRim: '#99b8d6',
        bankDark: '#3d5873', bankSoil: '#8ca9c7', bankHi: '#b5d0eb', shoreShadow1: '#236694', shoreShadow2: '#398bc2',
        wShallow: '#68c8f5', wShalHi: '#8ed9ff', wMidA: '#2e7ab8', wMidB: '#1b4f85', wMidTrench: '#14406e', wDeep: '#0e2d54', wTrench: '#091f3d',
        flagRim: '#4a647d', flagMid: '#8ea8c2', flagHi: '#b8d1e8', flagSpec: '#d9ecff', flagShade: '#6c87a3',
      },
      atoll: {
        gBase: '#ecd28c', gLight: '#f7e1a1', gDark: '#d6b66d', gShade: '#ba9852',
        dBase: '#c99f68', dLight: '#deb67e', dDark: '#a8814f', dEdge: '#7a5934', dRim: '#b89454',
        bankDark: '#7a5e32', bankSoil: '#c49f5e', bankHi: '#e3c07d', shoreShadow1: '#1c969c', shoreShadow2: '#30bfc2',
        wShallow: '#4ef2de', wShalHi: '#78fff0', wMidA: '#1db0b8', wMidB: '#146e8c', wMidTrench: '#105c78', wDeep: '#0c3f5e', wTrench: '#082c45',
        flagRim: '#785a36', flagMid: '#c4a476', flagHi: '#dec295', flagSpec: '#f2dbb3', flagShade: '#9e7f54',
      },
      chasm: {
        gBase: '#3d3330', gLight: '#4f423e', gDark: '#2b2321', gShade: '#1d1716',
        dBase: '#2a2730', dLight: '#3c3845', dDark: '#1d1b22', dEdge: '#121016', dRim: '#211b1a',
        bankDark: '#171110', bankSoil: '#472a20', bankHi: '#733f2a', shoreShadow1: '#7d2f14', shoreShadow2: '#a8441d',
        wShallow: '#d97630', wShalHi: '#f29446', wMidA: '#96391e', wMidB: '#5e1a16', wMidTrench: '#471211', wDeep: '#330c0e', wTrench: '#240708',
        flagRim: '#17141a', flagMid: '#3f3a47', flagHi: '#595263', flagSpec: '#756c80', flagShade: '#2b2730',
      },
      void: {
        gBase: '#283052', gLight: '#36416e', gDark: '#1d233d', gShade: '#13172b',
        dBase: '#3c4363', dLight: '#505980', dDark: '#2c314a', dEdge: '#1b1f33', dRim: '#1f2542',
        bankDark: '#12142b', bankSoil: '#363b63', bankHi: '#565d94', shoreShadow1: '#23317a', shoreShadow2: '#3449a8',
        wShallow: '#5878d9', wShalHi: '#7596f5', wMidA: '#3a3299', wMidB: '#201861', wMidTrench: '#17114d', wDeep: '#0d092e', wTrench: '#07041c',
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
      } else if (v > 88) {
        // Variant C: Tiny 16-bit wildflower cluster (red poppy, buttercup yellow, or white daisy)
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
    };

    // Helper: proper 9-slice autotiled 32x32 pixel-art dirt path tile with pebbled borders!
    const drawAutotiledDirt = (tx, tz) => {
      const ox = tx * TILE_PX;
      const oy = tz * TILE_PX;

      // Paint grass base first so corners & borders blend cleanly into grass!
      drawGrassTile(tx, tz);

      const nU = tz > 0 && isPath[tz - 1][tx] === 1;
      const nD = tz < MAP_ROWS - 1 && isPath[tz + 1][tx] === 1;
      const nL = tx > 0 && isPath[tz][tx - 1] === 1;
      const nR = (tx < MAP_COLS - 1 && isPath[tz][tx + 1] === 1) || (tx + 1 === SHORE_COL_BY_ROW[tz] && tz >= 12 && tz <= 13);

      const padL = nL ? 0 : 4;
      const padR = nR ? 0 : 4;
      const padT = nU ? 0 : 4;
      const padB = nD ? 0 : 4;

      const x0 = ox + padL;
      const y0 = oy + padT;
      const rw = TILE_PX - padL - padR;
      const rh = TILE_PX - padT - padB;

      // Outer lush grass overhang border & dark soil edge (proper crisp pixel bevel!)
      if (!nT_or(nU)) { px(x0, y0 - 2, rw, 2, D_RIM); }
      if (!nT_or(nD)) { px(x0, y0 + rh, rw, 2, D_RIM); }
      if (!nT_or(nL)) { px(x0 - 2, y0, 2, rh, D_RIM); }
      if (!nT_or(nR)) { px(x0 + rw, y0, 2, rh, D_RIM); }

      // Main pebbled dirt interior
      px(x0, y0, rw, rh, D_BASE);

      // Crisp 2px dark soil border along exposed edges
      if (!nU) {
        px(x0, y0, rw, 2, D_EDGE);
        px(x0 + 2, y0 + 2, rw - 4, 2, D_DARK);
        // Pixel scalloping tufts along top edge
        for (let sx = 4; sx < rw - 4; sx += 8) px(x0 + sx, y0, 3, 2, D_RIM);
      }
      if (!nD) {
        px(x0, y0 + rh - 2, rw, 2, D_EDGE);
        px(x0 + 2, y0 + rh - 4, rw - 4, 2, D_DARK);
        for (let sx = 2; sx < rw - 4; sx += 8) px(x0 + sx, y0 + rh - 2, 3, 2, D_RIM);
      }
      if (!nL) {
        px(x0, y0, 2, rh, D_EDGE);
        px(x0 + 2, y0 + 2, 2, rh - 4, D_DARK);
        for (let sy = 4; sy < rh - 4; sy += 8) px(x0, y0 + sy, 2, 3, D_RIM);
      }
      if (!nR) {
        px(x0 + rw - 2, y0, 2, rh, D_EDGE);
        px(x0 + rw - 4, y0 + 2, 2, rh - 4, D_DARK);
        for (let sy = 2; sy < rh - 4; sy += 8) px(x0 + rw - 2, y0 + sy, 2, 3, D_RIM);
      }

      // Inner corners (when two cardinal neighbors are dirt but diagonal corner is grass!)
      const nUL = tz > 0 && tx > 0 && isPath[tz - 1][tx - 1] === 1;
      const nUR = tz > 0 && tx < MAP_COLS - 1 && isPath[tz - 1][tx + 1] === 1;
      const nDL = tz < MAP_ROWS - 1 && tx > 0 && isPath[tz + 1][tx - 1] === 1;
      const nDR = tz < MAP_ROWS - 1 && tx < MAP_COLS - 1 && isPath[tz + 1][tx + 1] === 1;

      const drawInnerCorner = (cx, cy) => {
        px(cx, cy, 4, 4, G_BASE);
        px(cx + (cx === ox ? 4 : -2), cy, 2, 4, D_EDGE);
        px(cx, cy + (cy === oy ? 4 : -2), 4, 2, D_EDGE);
      };
      if (nU && nL && !nUL) drawInnerCorner(ox, oy);
      if (nU && nR && !nUR) drawInnerCorner(ox + TILE_PX - 4, oy);
      if (nD && nL && !nDL) drawInnerCorner(ox, oy + TILE_PX - 4);
      if (nD && nR && !nDR) drawInnerCorner(ox + TILE_PX - 4, oy + TILE_PX - 4);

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
      if (tz < 0 || tz >= MAP_ROWS) return false;
      if (tx < 0) return false;
      if (isAutoIslandTile(tx, tz)) return false;
      if (tx >= MAP_COLS) return true;
      return tx >= SHORE_COL_BY_ROW[tz];
    };

    for (let tz = 0; tz < MAP_ROWS; tz++) {
      const shoreTx = SHORE_COL_BY_ROW[tz];
      for (let tx = 0; tx < MAP_COLS; tx++) {
        const ox = tx * TILE_PX;
        const oy = tz * TILE_PX;

        if (tx >= shoreTx && !isAutoIslandTile(tx, tz)) {
          // SMOOTH ORGANIC 16-BIT WATER DEPTH CONTOURS (ZERO 90-degree vertical checkered seam bugs!)
          const smoothShoreAtY = (py) => {
            const rowF = Math.max(0, Math.min(MAP_ROWS - 1.001, py / TILE_PX));
            const r0 = Math.floor(rowF);
            const r1 = Math.min(MAP_ROWS - 1, r0 + 1);
            const frac = rowF - r0;
            return (SHORE_COL_BY_ROW[r0] * (1 - frac) + SHORE_COL_BY_ROW[r1] * frac) * TILE_PX;
          };

          for (let ly = 0; ly < TILE_PX; ly += 2) {
            const wy = oy + ly;
            const shorePx = smoothShoreAtY(wy);
            const waveCurve = Math.sin(wy * 0.022) * 14 + Math.cos(wy * 0.011) * 9;
            for (let lx = 0; lx < TILE_PX; lx += 2) {
              const wx = ox + lx;
              const dTiles = (wx - shorePx + waveCurve) / TILE_PX;
              const bayer = (((wx >> 1) + (wy >> 1)) & 1) === 0;
              let col = W_SHALLOW;
              if (dTiles >= 11.15) col = W_DEEP_SEA;
              else if (dTiles >= 10.85) col = bayer ? W_DEEP_SEA : W_MID_B;
              else if (dTiles >= 8.15) col = W_MID_B;
              else if (dTiles >= 7.85) col = bayer ? W_MID_B : W_MID_A;
              else if (dTiles >= 5.15) col = W_MID_A;
              else if (dTiles >= 4.85) col = bayer ? W_MID_A : W_SHALLOW;
              px(wx, wy, 2, 2, col);
            }
          }

          const distShore = tx - shoreTx;

          // Subtle shallow sunlit sandy ripples on shallow band tiles (dist 0..4)
          if (distShore <= 4 && (tx + tz) % 2 === 0) {
            px(ox + 6, oy + 10, 10, 2, W_SHAL_HI);
            px(ox + 16, oy + 22, 8, 2, W_SHAL_HI);
          }

          // Organic 16-bit underwater shelf/trench depth shading in Mid-B & Deep Sea (biome-matched!)
          if (distShore >= 9) {
            const hDepth = hash2D(tx * 19 + 5, tz * 23 + 11);
            if (hDepth > 0.52) {
              const sw = 12 + Math.floor(hDepth * 10);
              const sh = 6 + Math.floor(hash2D(tx + 7, tz + 3) * 6);
              const sx0 = ox + 4 + Math.floor(hash2D(tx + 3, tz + 17) * (TILE_PX - sw - 4));
              const sy0 = oy + 4 + Math.floor(hash2D(tx + 11, tz + 5) * (TILE_PX - sh - 4));
              const trenchCol = distShore >= 11 ? W_DEEP_TRENCH : pal.wMidTrench;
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

          // East (Right) Vertical Shoreline Bank
          if (wE) {
            px(ox + TILE_PX - 6, oy, 2, TILE_PX, G_DARK);
            px(ox + TILE_PX - 4, oy, 2, TILE_PX, BANK_SOIL);
            px(ox + TILE_PX - 2, oy, 2, TILE_PX, BANK_DARK);
            for (let sy = 2; sy < TILE_PX; sy += 6) {
              px(ox + TILE_PX - 6, oy + sy, 2, 3, G_SHADE);
            }
          }

          // West (Left) Vertical Shoreline Bank (for Top-Right Auto-Rod Island!)
          if (wW) {
            px(ox, oy, 2, TILE_PX, BANK_DARK);
            px(ox + 2, oy, 2, TILE_PX, BANK_SOIL);
            px(ox + 4, oy, 2, TILE_PX, G_DARK);
            for (let sy = 2; sy < TILE_PX; sy += 6) {
              px(ox + 4, oy + sy, 2, 3, G_SHADE);
            }
          }

          // South (Bottom) 3/4-View Earthy Bank Cliff Lip (shows warm vertical soil face + hanging grass!)
          if (wS) {
            px(ox, oy + TILE_PX - 9, TILE_PX, 2, G_DARK);
            px(ox, oy + TILE_PX - 7, TILE_PX, 2, BANK_HI);
            px(ox, oy + TILE_PX - 5, TILE_PX, 3, BANK_SOIL);
            px(ox, oy + TILE_PX - 2, TILE_PX, 2, BANK_DARK);
            for (let sx = 2; sx < TILE_PX; sx += 6) {
              px(ox + sx, oy + TILE_PX - 8, 3, 2, G_DARK);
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
    // 3. NORTH-WEST SYMMETRICAL COBBLESTONE CIRCLE PLAZA (Centered on Rift Portal!)
    // -------------------------------------------------------------------------
    const portalCx = (-8.5 - MAP_MIN_X) * TILE_PX;
    const portalCz = (-4.5 - MAP_MIN_Z) * TILE_PX;
    const plazaR = 2.45 * TILE_PX;

    for (let y = Math.floor(portalCz - plazaR - 4); y <= Math.ceil(portalCz + plazaR + 4); y += 2) {
      for (let x = Math.floor(portalCx - plazaR - 4); x <= Math.ceil(portalCx + plazaR + 4); x += 2) {
        if (x < 0 || x >= W || y < 0 || y >= H) continue;
        const dx = x - portalCx;
        const dy = y - portalCz;
        const d = Math.hypot(dx, dy);
        if (d > plazaR + 2) continue;

        if (d > plazaR - 3) {
          // Crisp dark mossy stone outer border ring
          px(x, y, 2, 2, '#454e59');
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

    return {
      texture: canvasToPixelTexture(canvas, 1, 1, false),
      centerX: 0,
      centerZ: 0,
      width: MAP_COLS,
      depth: MAP_ROWS,
    };
  }

  buildBiome(biome) {
    this.clearWorld();
    this.currentBiome = biome;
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
      // Crop out top ~29% upper ramp/steps so only the crisp horizontal plank deck & pilings remain
      const cropY = Math.round(sh * 0.29);
      const cropH = sh - cropY;
      const pc = document.createElement('canvas');
      pc.width = sw * 2 - 14;
      pc.height = cropH;
      const pctx = pc.getContext('2d');
      pctx.imageSmoothingEnabled = false;
      pctx.drawImage(src, 0, cropY, sw, cropH, 0, 0, sw, cropH);
      pctx.drawImage(src, 0, cropY, sw, cropH, sw - 14, 0, sw, cropH);
      return {
        canvas: pc,
        texture: canvasToPixelTexture(pc, 1, 1, false),
        width: pc.width,
        height: pc.height,
      };
    };
    const activeDockSprite = getBiomeDockSprite();

    // =========================================================================
    // LAYER 0: CRISP 40x24 TILED PIXEL-ART TERRAIN & STEPPED WATER BANDS
    // =========================================================================
    const tiledMap = this.buildTiledTerrainCanvas(biome, isTutorial);
    const mapGeo = new THREE.PlaneGeometry(tiledMap.width, tiledMap.depth);
    mapGeo.rotateX(-Math.PI / 2);
    const mapMesh = new THREE.Mesh(
      mapGeo,
      new THREE.MeshBasicMaterial({
        map: tiledMap.texture,
        depthTest: false,
        depthWrite: false,
      })
    );
    mapMesh.position.set(tiledMap.centerX, 0.0, tiledMap.centerZ);
    mapMesh.renderOrder = 0;
    mapMesh.frustumCulled = false;
    this.worldGroup.add(mapMesh);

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
      peninsula: { shallow: '#d4faf4', mid: '#0c354c', kelp: '#c2f4ec', kelpDeep: '#144b66' },
      marsh:     { shallow: '#a4e8c4', mid: '#0a2b24', kelp: '#8cdcb0', kelpDeep: '#0d3b32' },
      fjord:     { shallow: '#d0eeff', mid: '#0e2d54', kelp: '#b2dffc', kelpDeep: '#143c6b' },
      atoll:     { shallow: '#d8fff8', mid: '#0c435c', kelp: '#aef7ec', kelpDeep: '#12546e' },
      chasm:     { shallow: '#d98a52', mid: '#3d100c', kelp: null,      kelpDeep: null },
      void:      { shallow: '#9c96f0', mid: '#140d42', kelp: null,      kelpDeep: null },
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
          customRenderOrder: 45,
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

    // Cozy Homestead Props around Cabin (Crates left, Barrels right, Bench, Trail Signpost — zero overlap!)
    if (ex.crate_stack) {
      this.placeSprite(ex.crate_stack, 1.24, -4.05, 0.30, -4.85, {
        shadowScale: 0.90,
        footprint: { rx: 0.62, rz: 0.45 },
        addCollider: true,
      });
    }
    if (ex.barrel_pair) {
      this.placeSprite(ex.barrel_pair, 1.05, 0.98, 0.30, -5.25, {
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

    // 3. Unobstructed Loot Chest resting firmly on its round stone pedestal beside Cabin Porch!
    const chestSpr = ex.chest_closed || s1.artifacts[4] || s1.artifacts[3] || s2.props.fishFilledCrate;
    const chestPlaced = this.placeSprite(chestSpr, 1.08, 0.35, 0.26, -3.57, {
      shadowScale: 0.84,
      footprint: { rx: 0.62, rz: 0.50 },
      addCollider: true,
    });
    if (chestPlaced) this.crateSpriteMat = chestPlaced.mat;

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
    [[-5.0, -2.0]].forEach(([lx, lz]) => {
      const lp = this.placeSprite(warmLamp, isCustomBiomeLamp ? 2.15 : 2.55, lx, 0.30, lz, {
        shadowScale: 0.55,
        footprint: { rx: 0.45, rz: 0.40 },
        addCollider: true,
      });
      const haloMat = new THREE.SpriteMaterial({
        map: custom?.radialGlow?.texture || null,
        color: lampHaloColor,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(2.4, 2.4, 1);
      halo.position.set(lx + 0.18, 1.85, lz + 0.04);
      halo.renderOrder = 380;
      halo.frustumCulled = false;
      this.worldGroup.add(halo);
      if (lp) this.lamppostEntries.push({ spriteMat: lp.mat, haloMat, isCustomBiomeLamp });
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
        footprint: { rx: 0.92, rz: 0.58 },
        addCollider: true,
      });
    });

    // 5. Complete, Properly Capped Boulders & Biome Rocks (Non-overlapping, clear of Pier & Chest!)
    const rocks =
      biome.id === 'marsh' && bm.marsh_log ? [bm.marsh_log] :
      biome.id === 'fjord' && bm.fjord_bush ? [bm.fjord_bush, ...(s2.props.boulders || [])] :
      biome.id === 'atoll' && bm.atoll_shells ? [bm.atoll_shells, ...(s2.props.boulders || [])] :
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
        this.placeSprite(sp, h, rx, 0.28, rz, {
          shadowScale: 0.92,
          footprint: { rx: 0.72, rz: 0.52 },
          addCollider: true,
        });
      });
    }

    // 6. Bushes, Berry Shrubs, Stumps, Mushrooms & Biome Flora (Well-spaced, zero clipping!)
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
        this.placeSprite(sp, 1.20, fx, 0.30, fz, {
          shadowScale: 0.85,
          tint: biome.id === 'peninsula' ? '#ffffff' : '#ffffff',
          footprint: { rx: 0.60, rz: 0.44 },
          addCollider: false,
        });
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
            customRenderOrder: 45,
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
        });
      });
    }

    // Outer Map-Cutoff Coastal Mist (strictly hides the dark blue void outside the 40x24 map!)
    this.buildDenseBorderFog(biome);

    // Day/Night & Weather Atmosphere Plane
    const atmoGeo = new THREE.PlaneGeometry(56, 38);
    atmoGeo.rotateX(-Math.PI / 2);
    this.atmosphereMat = new THREE.MeshBasicMaterial({
      color: 0x0e1c42,
      transparent: true,
      opacity: 0.0,
      depthTest: false,
      depthWrite: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, this.atmosphereMat);
    atmoMesh.position.set(0, 2.9, 0);
    atmoMesh.renderOrder = 385;
    atmoMesh.frustumCulled = false;
    this.worldGroup.add(atmoMesh);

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
      peninsula: { hi: '#e8f5f7', mid: '#b7d7e0', low: '#7daab8' },
      marsh:     { hi: '#d4f5e4', mid: '#8ccdb6', low: '#589986' },
      fjord:     { hi: '#f2f9ff', mid: '#c2def5', low: '#86b2d6' },
      atoll:     { hi: '#fff6e0', mid: '#bcebe8', low: '#72c7cc' },
      chasm:     { hi: '#edd2c5', mid: '#bf8d7d', low: '#85584c' },
      void:      { hi: '#e3d9ff', mid: '#a28bd9', low: '#6a52a3' },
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

      // 3. SOUTH Cutoff (shifted 1 tile further south: z >= +12.4)
      for (let wx = -23.5; wx <= 23.5; wx += 1.35) {
        const j = hash2D(Math.round(wx * 10) + seedOff, 83);
        puffs.push({ x: wx, z: 16.2, r: 4.2 + j * 0.7 });
        puffs.push({ x: wx - 0.3, z: 13.3 + (j - 0.5) * 0.5, r: 1.9 + j * 0.55 });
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
    while (this.cabinAquariumGroup.children.length > 0) {
      this.cabinAquariumGroup.remove(this.cabinAquariumGroup.children[0]);
    }
    this.cabinAquariumSwimmers = [];
    this.cabinAquariumBubbles = [];

    const pool = this.catalog?.lootCatalog || [];
    const chosen = (aquariumFishIds || [])
      .map((id) => pool.find((it) => it.id === id))
      .filter(Boolean)
      .slice(0, 5);

    const baseRenderOrder = 100 + Math.round((-3.10 + 20) * 10) + 4;
    // Dedicated vertical swimming lanes strictly inside the inner glass bounds (never clips frame or gravel!)
    const lanesY = [2.14, 1.98, 1.82, 2.06, 1.90];
    const spansX = [0.38, 0.34, 0.40, 0.32, 0.36];

    chosen.forEach((entry, idx) => {
      const rawSpr = entry.sprite;
      if (!rawSpr?.texture) return;
      const h = 0.28 + (idx % 2) * 0.04;
      const spr = quantizeSpriteToPPU(rawSpr, h, UNIFIED_PPU);
      spr.texture.minFilter = THREE.NearestFilter;
      spr.texture.magFilter = THREE.NearestFilter;
      spr.texture.generateMipmaps = false;
      const mat = new THREE.SpriteMaterial({
        map: spr.texture,
        transparent: true,
        alphaTest: 0.5,
        opacity: 0.96,
        depthTest: false,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const aspect = Math.min(2.1, spr.width / Math.max(1, spr.height));
      const w = h * aspect;
      sprite.scale.set(w, h, 1);
      const baseY = lanesY[idx % lanesY.length];
      sprite.position.set(2.10, baseY, -2.98);
      sprite.renderOrder = baseRenderOrder + idx;
      sprite.frustumCulled = false;
      this.cabinAquariumGroup.add(sprite);
      this.cabinAquariumSwimmers.push({
        sprite,
        baseX: 2.10,
        spanX: spansX[idx % spansX.length],
        baseY,
        w,
        h,
        phase: idx * 1.65,
        speed: 0.42 + (idx % 3) * 0.14,
      });
    });

    // Subtle rising pixel air-bubbles inside the aquarium glass!
    const bc = document.createElement('canvas');
    bc.width = 4;
    bc.height = 4;
    const bctx = bc.getContext('2d');
    bctx.fillStyle = '#c8f8ff';
    bctx.fillRect(1, 0, 2, 4);
    bctx.fillRect(0, 1, 4, 2);
    bctx.fillStyle = '#ffffff';
    bctx.fillRect(1, 1, 1, 1);
    const bTex = canvasToPixelTexture(bc, 1, 1, false);
    for (let i = 0; i < 4; i++) {
      const bMat = new THREE.SpriteMaterial({
        map: bTex,
        transparent: true,
        opacity: 0.72,
        depthTest: false,
        depthWrite: false,
      });
      const bSpr = new THREE.Sprite(bMat);
      bSpr.scale.set(0.08, 0.08, 1);
      const bx = 1.68 + i * 0.28;
      bSpr.position.set(bx, 1.72, -2.97);
      bSpr.renderOrder = baseRenderOrder + 10 + i;
      bSpr.frustumCulled = false;
      this.cabinAquariumGroup.add(bSpr);
      this.cabinAquariumBubbles.push({
        sprite: bSpr,
        baseX: bx,
        phase: i * 0.37,
        speed: 0.26 + (i % 2) * 0.08,
      });
    }
  }

  isWalkable(x, z) {
    if (this.isInterior) {
      const inMainFloor = x >= -6.15 && x <= 6.15 && z >= -2.55 && z <= 5.45;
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

    const onPierWings =
      !isTutorial &&
      x >= 2.35 &&
      x <= 3.7 &&
      z >= -2.1 &&
      z <= 4.1;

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
      // Animate live fish swimming cleanly inside the aquarium glass bounds
      for (const af of this.cabinAquariumSwimmers) {
        const s = Math.sin(elapsedTime * af.speed + af.phase);
        const dir = Math.cos(elapsedTime * af.speed + af.phase);
        af.sprite.position.x = af.baseX + s * (af.spanX || 0.36);
        af.sprite.position.y = af.baseY + Math.sin(elapsedTime * 1.9 + af.phase) * 0.035;
        af.sprite.scale.x = dir >= 0 ? -Math.abs(af.w) : Math.abs(af.w);
      }
      // Rising air-bubbles inside the aquarium
      for (const bb of (this.cabinAquariumBubbles || [])) {
        const t = (elapsedTime * bb.speed + bb.phase) % 1;
        bb.sprite.position.y = 1.68 + t * 0.62;
        bb.sprite.position.x = bb.baseX + Math.sin(elapsedTime * 3.5 + bb.phase * 6) * 0.03;
      }
      // Subtle cozy fireplace hearth flicker
      if (this.cabinFireGlowMat) {
        this.cabinFireGlowMat.opacity = 0.44 + Math.sin(elapsedTime * 7.5) * 0.08 + Math.cos(elapsedTime * 11.2) * 0.05;
      }
      // Animated pixel-art living window scene (6 FPS: sky, drifting clouds, stars/moon, pines & rain!)
      if (this.cabinWindowCtx && this.cabinWindowTex && (elapsedTime - (this._lastWinDrawT || -1)) > 0.16) {
        this._lastWinDrawT = elapsedTime;
        const ctx = this.cabinWindowCtx;
        const wl = String(envState?.weatherLabel || '').toLowerCase();
        const isNight = wl.includes('night');
        const isRain = wl.includes('rain');
        const isSunset = wl.includes('sunset');
        const isDawn = wl.includes('dawn');

        // 1. Sky bands
        const topCol = isNight ? '#0e1b38' : isRain ? '#436478' : isSunset ? '#b5563b' : isDawn ? '#6a5b94' : '#3ca8db';
        const midCol = isNight ? '#172c54' : isRain ? '#5b7f94' : isSunset ? '#e68646' : isDawn ? '#a58cc7' : '#6fd0ee';
        const botCol = isNight ? '#223e6b' : isRain ? '#7498ab' : isSunset ? '#f7be72' : isDawn ? '#e0b8c8' : '#b2ebfa';
        ctx.fillStyle = topCol; ctx.fillRect(0, 0, 48, 13);
        ctx.fillStyle = midCol; ctx.fillRect(0, 13, 48, 12);
        ctx.fillStyle = botCol; ctx.fillRect(0, 25, 48, 15);

        // 2. Stars + Moon (Night) OR Drifting Pixel Clouds (Day/Sunset/Dawn)
        if (isNight) {
          ctx.fillStyle = '#fff3b8';
          ctx.fillRect(34, 5, 5, 5);
          ctx.fillStyle = topCol;
          ctx.fillRect(36, 5, 3, 3); // crescent bite
          const stars = [[6, 5], [14, 9], [22, 4], [28, 11], [41, 13], [10, 15]];
          stars.forEach(([sx, sy], i) => {
            const bright = Math.sin(elapsedTime * 2.4 + i * 1.7) > -0.2;
            ctx.fillStyle = bright ? '#ffffff' : '#9bbbe8';
            ctx.fillRect(sx, sy, 1, 1);
          });
        } else {
          const cloudCol = isRain ? '#9cb3bf' : isSunset ? '#ffe2b8' : '#ffffff';
          const c1x = Math.floor((elapsedTime * 2.2) % 58) - 10;
          const c2x = Math.floor((elapsedTime * 1.5 + 26) % 58) - 10;
          ctx.fillStyle = cloudCol;
          ctx.fillRect(c1x, 7, 10, 3); ctx.fillRect(c1x + 2, 5, 6, 2);
          ctx.fillRect(c2x, 14, 12, 3); ctx.fillRect(c2x + 3, 12, 6, 2);
        }

        // 3. Shimmering Sea Horizon + Distant Pine Silhouettes
        ctx.fillStyle = isNight ? '#102845' : isSunset ? '#425b78' : '#267d9e';
        ctx.fillRect(0, 31, 48, 9);
        const glintX = Math.floor((elapsedTime * 6) % 36) + 4;
        ctx.fillStyle = isNight ? '#5c8bc4' : isSunset ? '#ffd88a' : '#a8f2ff';
        ctx.fillRect(glintX, 34, 4, 1);
        ctx.fillRect((glintX + 19) % 44, 37, 3, 1);

        // Distant shoreline pines on left & right edge
        ctx.fillStyle = isNight ? '#0a1829' : '#1d473d';
        [[2, 26], [7, 28], [40, 27], [44, 25]].forEach(([px, py]) => {
          ctx.fillRect(px, py, 3, 6);
          ctx.fillRect(px + 1, py - 2, 1, 2);
        });

        // 4. Falling Rain Streaks when raining
        if (isRain) {
          ctx.fillStyle = 'rgba(210, 240, 255, 0.85)';
          const rOff = Math.floor(elapsedTime * 24) % 12;
          for (let rx = 2; rx < 48; rx += 7) {
            const ry = (rx * 3 + rOff * 3) % 36;
            ctx.fillRect(rx, ry, 1, 4);
            ctx.fillRect(rx - 1, ry + 4, 1, 3);
          }
        }
        this.cabinWindowTex.needsUpdate = true;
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
      particles.spawnUnderwaterBubble(bx, bz, '#c2fcff', 0.16);
    }

    if (envState && this.atmosphereMat) {
      const { phaseName, tintHex, tintOpacity, isRaining, camX = 0, camZ = 0 } = envState;
      this.atmosphereMat.color.set(tintHex);
      this.atmosphereMat.opacity = tintOpacity;

      const lamps = this.catalog?.sheet2?.props?.lamppostsAndSign || [];
      let lampSpr = lamps[1] || lamps[0];
      let haloOpacity = 0.0;
      if (phaseName === 'night') {
        lampSpr = lamps[2] || lamps[1] || lamps[0];
        haloOpacity = 0.34;
      } else if (phaseName === 'sunset' || phaseName === 'dawn' || isRaining) {
        haloOpacity = 0.20;
      }

      for (const entry of this.lamppostEntries) {
        if (!entry.isCustomBiomeLamp && lampSpr && entry.spriteMat.map !== lampSpr.texture) {
          entry.spriteMat.map = lampSpr.texture;
          entry.spriteMat.needsUpdate = true;
        }
        entry.haloMat.opacity = haloOpacity;
      }

      if ((phaseName === 'night' || phaseName === 'sunset') && !isRaining) {
        this.fireflyTimer += dt;
        if (this.fireflyTimer >= 0.55) {
          this.fireflyTimer = 0;
          const fz = -5.5 + Math.random() * 11.0;
          const fx = -10.5 + Math.random() * (getShoreX(fz) + 9.5);
          particles.spawnFirefly(fx, 0.55 + Math.random() * 0.85, fz);
        }
      }

      if (isRaining) {
        this.rainSpawnAcc += dt * 32;
        while (this.rainSpawnAcc >= 1) {
          this.rainSpawnAcc -= 1;
          particles.spawnRainStreak(camX, camZ);
        }
      }
    }

    this.ambientTimer += dt;
    const rippleInterval = envState?.isRaining ? 0.28 : 1.35;
    if (this.ambientTimer >= rippleInterval) {
      this.ambientTimer = 0;
      const wz = (Math.random() - 0.5) * 14;
      const wx = getShoreX(wz) + 1.5 + Math.random() * 10.5;
      particles.spawnRipple(wx, wz, envState?.isRaining ? 0.65 : 0.85);
    }
  }
}
