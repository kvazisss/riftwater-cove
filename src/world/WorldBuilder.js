import * as THREE from 'three';
import { canvasToPixelTexture, quantizeSpriteToPPU } from '../gfx/SpriteAtlasSlicer.js';
import { SheetAssetCatalog } from '../gfx/SheetAssetCatalog.js';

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

export function getLandmarksForBiome(biomeId) {
  const base = {
    portal: {
      x: -8.5, z: -4.6,
      standX: -8.5, standZ: -2.2,
      interactRadius: 2.9,
      promptHeight: 4.5,
      label: 'Rift Portal',
    },
    shop: {
      x: -1.5, z: -5.2,
      standX: -1.5, standZ: -3.2,
      interactRadius: 2.7,
      promptHeight: 4.8,
      label: "Angler's Cabin",
    },
    chest: {
      x: 0.35, z: -3.65,
      standX: 0.35, standZ: -2.45,
      interactRadius: 2.3,
      promptHeight: 1.65,
      label: 'Loot Chest',
    },
  };
  if (biomeId === 'peninsula') {
    return base;
  }
  return {
    ...base,
    trophy: {
      x: -4.4, z: -4.4,
      standX: -4.4, standZ: -2.9,
      interactRadius: 2.3,
      promptHeight: 2.5,
      label: 'Trophy Board',
    },
    quests: {
      x: -5.5, z: -0.6,
      standX: -5.5, standZ: 0.8,
      interactRadius: 2.2,
      promptHeight: 2.2,
      label: 'Village Quest Board',
    },
  };
}

export const LANDMARKS = getLandmarksForBiome('peninsula');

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
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.center.set(0.5, 0.02); // Bottom foot-pivot anchor!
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
        if (tx >= MAP_COLS) return true;
        return tx >= SHORE_COL_BY_ROW[tz];
      };

      for (let tz = 0; tz < MAP_ROWS; tz++) {
        const sx = SHORE_COL_BY_ROW[tz];
        for (let tx = sx; tx < MAP_COLS; tx++) {
          const ox = tx * TILE_PX;
          const oy = tz * TILE_PX;
          const dist = tx - sx;

          const landL = !isWaterTile(tx - 1, tz);
          const landT = !isWaterTile(tx, tz - 1);
          const landB = !isWaterTile(tx, tz + 1);
          const foamCol = 'rgba(232, 253, 255, 0.88)';
          const mistCol = 'rgba(146, 236, 240, 0.56)';

          // 1. Crisp 2-Frame Animated White Pixel Foam Hugging ALL Shoreline Edges & Corners!
          if (landL) {
            const yStart = landT ? 4 : 0;
            const yEnd = landB ? TILE_PX - 4 : TILE_PX;
            for (let py = yStart; py < yEnd; py += 4) {
              const wob = ((py / 4 + tz + f) % 2) * 2;
              fill(ox + 2 + wob, oy + py, 2, 4, foamCol);
              fill(ox + 5 + wob, oy + py + 1, 2, 2, mistCol);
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
          // Inner corner foam pixel dot where landL & landT or landL & landB meet
          if (landL && landT) {
            fill(ox + 4, oy + 4, 2, 2, foamCol);
          }
          if (landL && landB) {
            fill(ox + 4, oy + TILE_PX - 6, 2, 2, foamCol);
          }

          // 2. Crisp 16-Bit Horizontal Pixel Wave Glints (alternating cleanly between Frame 0 & Frame 1)
          const seed = hash2D(tx * 13 + 7, tz * 17 + 3);
          if (dist >= 1 && seed > 0.62) {
            const wx0 = ox + 4 + Math.floor(seed * 14) + (f === 1 ? 2 : 0);
            const wy0 = oy + 6 + Math.floor(hash2D(tx + 31, tz + 19) * 18);
            const waveCol =
              dist <= 4
                ? 'rgba(182, 252, 248, 0.58)'
                : dist <= 8
                  ? 'rgba(128, 228, 236, 0.42)'
                  : 'rgba(92, 168, 214, 0.28)';
            fill(wx0, wy0, 8, 2, waveCol);
            fill(wx0 + 2, wy0 - 1, 4, 1, 'rgba(240, 255, 255, 0.52)');
          }

          // 3. Subtle 16-bit '+' Sparkle Pixel on Shallow & Mid Water
          if (dist >= 2 && dist <= 9 && seed > 0.935 && ((tx + tz + f) % 2 === 0)) {
            const spx = ox + 15;
            const spy = oy + 15;
            fill(spx - 2, spy, 5, 1, 'rgba(240, 255, 255, 0.92)');
            fill(spx, spy - 2, 1, 5, 'rgba(240, 255, 255, 0.92)');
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

    const tintCol = new THREE.Color(biome.tint || '#ffffff');
    const tr = tintCol.r, tg = tintCol.g, tb = tintCol.b;

    // Riftwater Cove Signature Coastal Emerald & Sun-Bleached Sandstone Palette
    const G_BASE   = rgbStr(tintRgb([66, 134, 72], tr, tg, tb));
    const G_LIGHT  = rgbStr(tintRgb([84, 154, 84], tr, tg, tb));
    const G_DARK   = rgbStr(tintRgb([48, 106, 58], tr, tg, tb));
    const G_SHADE  = rgbStr(tintRgb([34, 78, 48], tr, tg, tb));

    const D_BASE   = rgbStr(tintRgb([196, 174, 136], tr, tg, tb));
    const D_LIGHT  = rgbStr(tintRgb([216, 196, 158], tr, tg, tb));
    const D_DARK   = rgbStr(tintRgb([164, 142, 108], tr, tg, tb));
    const D_EDGE   = rgbStr(tintRgb([112, 92, 68], tr, tg, tb));
    const D_RIM    = rgbStr(tintRgb([46, 98, 56], tr, tg, tb));

    const BANK_DARK = rgbStr(tintRgb([30, 56, 42], tr, tg, tb));
    const BANK_SOIL = rgbStr(tintRgb([112, 86, 62], tr, tg, tb));

    // Distinct 16-Bit Water Depth Bands (No smooth airbrushed gradient!)
    const W_SHALLOW = biome.id === 'peninsula' ? '#46cbc6' : biome.waterShallow;
    const W_SHAL_HI = biome.id === 'peninsula' ? '#5cdad4' : biome.waterShallow;
    const W_MID     = biome.id === 'peninsula' ? '#2590aa' : biome.waterMid;
    const W_DEEP    = biome.id === 'peninsula' ? '#185f8e' : biome.waterDeep;
    const W_ABYSS   = biome.id === 'peninsula' ? '#113464' : biome.waterAbyss;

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

      // Coastal Harbor Slate Flagstones with 3-tone bevel & mortar shadow along center path tiles!
      if ((tx + tz * 2) % 3 === 0 && (nU || nD) && (nL || nR)) {
        const sx = ox + 7 + Math.floor(hash2D(tx * 7, tz * 13) * 6);
        const sy = oy + 8 + Math.floor(hash2D(tx * 11, tz * 5) * 6);
        px(sx - 1, sy, 14, 9, '#445360');
        px(sx, sy - 1, 12, 11, '#445360');
        px(sx, sy, 12, 9, '#8598a6');
        px(sx + 1, sy + 1, 9, 3, '#a9bcc9');
        px(sx + 2, sy + 1, 5, 1, '#c4d5e0');
        px(sx + 2, sy + 7, 9, 2, '#697b8b');
        px(sx + 6, sy + 4, 2, 2, '#6c7e8e');
      }
    };

    function nT_or(b) { return b; }

    // -------------------------------------------------------------------------
    // 2. RENDER ALL 40x24 CRISP PIXEL TILES (LAND + AUTOTILED SHORELINE + WATER!)
    // -------------------------------------------------------------------------
    const isWaterTile = (tx, tz) => {
      if (tz < 0 || tz >= MAP_ROWS) return false;
      if (tx < 0) return false;
      if (tx >= MAP_COLS) return true;
      return tx >= SHORE_COL_BY_ROW[tz];
    };

    for (let tz = 0; tz < MAP_ROWS; tz++) {
      const shoreTx = SHORE_COL_BY_ROW[tz];
      for (let tx = 0; tx < MAP_COLS; tx++) {
        const ox = tx * TILE_PX;
        const oy = tz * TILE_PX;

        if (tx >= shoreTx) {
          // DISTINCT 16-BIT WATER DEPTH BANDS (Zero smooth airbrushed gradient!)
          const distShore = tx - shoreTx;
          const southBias = tz >= 15 ? Math.floor((tz - 14) * 0.65) : 0;
          const depthBand = distShore + southBias;

          let waterCol = W_SHALLOW;
          let ditherPrev = null;
          if (depthBand >= 12) {
            waterCol = W_ABYSS;
            if (depthBand === 12) ditherPrev = W_DEEP;
          } else if (depthBand >= 8) {
            waterCol = W_DEEP;
            if (depthBand === 8) ditherPrev = W_MID;
          } else if (depthBand >= 4) {
            waterCol = W_MID;
            if (depthBand === 4) ditherPrev = W_SHALLOW;
          }

          px(ox, oy, TILE_PX, TILE_PX, waterCol);

          // Classic 16-bit Bayer-like pixel dither strip at band boundaries (sharp & authentic!)
          if (ditherPrev) {
            for (let y = 0; y < TILE_PX; y += 2) {
              for (let x = 0; x < 6; x += 2) {
                if (((x + y) / 2) % 2 === 0 && (x < 4 || y % 4 === 0)) {
                  px(ox + x, oy + y, 2, 2, ditherPrev);
                }
              }
            }
          }

          // Subtle shallow sunlit sandy ripples on shallow band tiles
          if (depthBand <= 3 && (tx + tz) % 2 === 0) {
            px(ox + 6, oy + 10, 10, 2, W_SHAL_HI);
            px(ox + 16, oy + 22, 8, 2, W_SHAL_HI);
          }

          // Crisp submerged bank drop shadow along ALL water edges touching land (left, top, bottom, corners!)
          const landL = !isWaterTile(tx - 1, tz);
          const landT = !isWaterTile(tx, tz - 1);
          const landB = !isWaterTile(tx, tz + 1);
          const landTL = !isWaterTile(tx - 1, tz - 1);
          const landBL = !isWaterTile(tx - 1, tz + 1);
          if (landL) {
            px(ox, oy, 3, TILE_PX, '#1c6b74');
            px(ox + 3, oy, 2, TILE_PX, '#298e96');
          }
          if (landT) {
            px(ox, oy, TILE_PX, 4, '#1c6b74');
            px(ox, oy + 4, TILE_PX, 2, '#298e96');
          }
          if (landB) {
            px(ox, oy + TILE_PX - 3, TILE_PX, 3, '#1c6b74');
            px(ox, oy + TILE_PX - 5, TILE_PX, 2, '#298e96');
          }
          if (!landL && !landT && landTL) {
            px(ox, oy, 4, 4, '#1c6b74');
            px(ox + 4, oy, 2, 4, '#298e96');
            px(ox, oy + 4, 4, 2, '#298e96');
          }
          if (!landL && !landB && landBL) {
            px(ox, oy + TILE_PX - 4, 4, 4, '#1c6b74');
            px(ox + 4, oy + TILE_PX - 4, 2, 4, '#298e96');
          }
        } else {
          if (isPath[tz][tx] === 1) {
            drawAutotiledDirt(tx, tz);
          } else {
            drawGrassTile(tx, tz);
          }

          // FULL 16-BIT AUTOTILED SHORELINE BANK BORDERS & ROUNDED CORNERS!
          const wE  = isWaterTile(tx + 1, tz);
          const wS  = isWaterTile(tx, tz + 1);
          const wN  = isWaterTile(tx, tz - 1);
          const wSE = isWaterTile(tx + 1, tz + 1);
          const wNE = isWaterTile(tx + 1, tz - 1);
          const BANK_HI = '#9b6b42';

          // East (Right) Vertical Shoreline Bank
          if (wE) {
            px(ox + TILE_PX - 6, oy, 2, TILE_PX, G_DARK);
            px(ox + TILE_PX - 4, oy, 2, TILE_PX, BANK_SOIL);
            px(ox + TILE_PX - 2, oy, 2, TILE_PX, BANK_DARK);
            for (let sy = 2; sy < TILE_PX; sy += 6) {
              px(ox + TILE_PX - 6, oy + sy, 2, 3, G_SHADE);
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
    // 4. NORTH-CENTER HOMESTEAD FRONT PORCH STEP (Connects Cabin Door to Path!)
    // -------------------------------------------------------------------------
    const stepX = Math.round((-1.5 - MAP_MIN_X) * TILE_PX) - 24;
    const stepY = Math.round((-5.1 - MAP_MIN_Z) * TILE_PX) + 4;
    // Crisp 16-bit stone & timber porch threshold step
    px(stepX - 2, stepY - 2, 52, 20, '#362116');
    px(stepX, stepY, 48, 16, '#a87448');
    px(stepX, stepY, 48, 4, '#cc9564');
    px(stepX, stepY + 12, 48, 4, '#7d4d2c');
    px(stepX + 16, stepY, 2, 16, '#5c361e');
    px(stepX + 32, stepY, 2, 16, '#5c361e');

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
    const biomeTint = biome.tint || '#ffffff';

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

    if (ex.underwater_rocks) {
      placeSubmerged(ex.underwater_rocks, 1.55, getShoreX(-3.6) + 4.3, -3.6, 0.80, '#c2f7f4', 7);
    }
    if (ex.underwater_driftwood) {
      placeSubmerged(ex.underwater_driftwood, 1.35, getShoreX(4.4) + 3.5, 4.4, 0.76, '#b0eceb', 7);
    }
    if (ex.sunken_chest) {
      placeSubmerged(ex.sunken_chest, 1.15, getShoreX(-1.2) + 6.4, -1.2, 0.76, '#96dce6', 7);
    }
    if (ex.sunken_anchor) {
      placeSubmerged(ex.sunken_anchor, 1.25, getShoreX(3.5) + 5.6, 3.5, 0.70, '#88cedd', 7);
    }
    if (ex.sunken_bottle_skull) {
      placeSubmerged(ex.sunken_bottle_skull, 0.92, getShoreX(6.0) + 3.2, 6.0, 0.76, '#b4eee8', 7);
    }
    if (ex.underwater_crystal) {
      placeSubmerged(ex.underwater_crystal, 1.35, getShoreX(4.2) + 10.8, 4.2, 0.78, '#8beeff', 7);
    }
    if (ex.kelp_1 && ex.kelp_2) {
      [
        [getShoreX(-2.2) + 2.35, -2.2, 1.12, 0],
        [getShoreX(3.1) + 2.55,  3.1,  1.15, 1],
        [getShoreX(-5.0) + 3.10, -5.0, 1.05, 0],
      ].forEach(([kx, kz, kh, phase]) => {
        const entry = placeSubmerged(ex.kelp_1, kh, kx, kz, 0.82, '#c8f8f0', 8);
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
    // LAYER 2.5: LILYPADS STRICTLY ON SHALLOW SHORELINE TILES (ZERO OVERLAPS!)
    // =========================================================================
    if (custom?.lilyPadLotus && custom?.lilyPadPlain) {
      [
        { spr: custom.lilyPadLotus, xOff: 1.55, z: -4.2, h: 0.86 },
        { spr: custom.lilyPadPlain, xOff: 2.05, z: -2.4, h: 0.64 },
        { spr: custom.lilyPadPlain, xOff: 1.95, z: 3.3,  h: 0.64 },
        { spr: custom.lilyPadLotus, xOff: 1.65, z: 6.2,  h: 0.84 },
      ].forEach((lp) => {
        const lx = getShoreX(lp.z) + lp.xOff;
        this.placeSprite(lp.spr, lp.h, lx, 0.16, lp.z, {
          castShadow: false,
          customRenderOrder: 22,
        });
      });
    }

    // =========================================================================
    // LAYER 3: WOODEN PIER FIRMLY ANCHORED INTO FLAT BANK (ZERO OVERLAPPING ROCKS/REEDS!)
    // =========================================================================
    if (!isTutorial) {
      [
        { x: 3.15, z: -1.15, d: 2.0 },
        { x: 3.15, z: 3.10, d: 2.0 },
      ].forEach((wing) => {
        const wGeo = new THREE.PlaneGeometry(1.36, wing.d);
        wGeo.rotateX(-Math.PI / 2);
        const wMesh = new THREE.Mesh(
          wGeo,
          new THREE.MeshBasicMaterial({
            map: s2.pier.bridgeVert.texture,
            transparent: true,
            depthTest: false,
            depthWrite: false,
          })
        );
        wMesh.position.set(wing.x, 0.235, wing.z);
        wMesh.renderOrder = 33;
        wMesh.frustumCulled = false;
        this.worldGroup.add(wMesh);
      });
    }

    if (custom?.woodenDock) {
      const dockW = DOCK_BOUNDS.maxX - DOCK_BOUNDS.minX + 0.16;
      const dockScreenH = dockW * (custom.woodenDock.height / custom.woodenDock.width);
      const qDock = quantizeSpriteToPPU(custom.woodenDock, dockScreenH, UNIFIED_PPU);
      // Compensate camera pitch so wooden pier planks have true 1:1 square pixels (zero vertical squish!)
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

    // 2. North-Center Homestead: Angler's Cabin on Clean Flat Dirt/Stone Yard
    this.placeSprite(s2.props.cabinFront, 4.85, -1.5, 0.30, -5.5, {
      shadowScale: 1.15,
      footprint: { rx: 1.80, rz: 1.15 },
      addCollider: true,
    });

    // Hanging Fish Sign above Cabin Entrance (matches concept art!)
    if (ex.fish_sign) {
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
    if (ex.wooden_bench) {
      this.placeSprite(ex.wooden_bench, 0.95, -3.95, 0.30, -3.45, {
        shadowScale: 0.86,
        footprint: { rx: 0.62, rz: 0.36 },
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

    // Harbor Shopkeeper NPC warmly greeting the player beside the Cabin Porch!
    if (ex.npc_idle_1) {
      const npcPlaced = this.placeSprite(ex.npc_idle_1, 1.82, -2.75, 0.30, -3.65, {
        shadowScale: 0.72,
        footprint: { rx: 0.42, rz: 0.35 },
        addCollider: true,
      });
      if (npcPlaced) {
        this.shopkeeperEntry = { mat: npcPlaced.mat, x: -2.75, z: -3.65 };
      }
    }

    // 3. Unobstructed Loot Chest beside Cabin Porch (1.65 tiles clear of water, rocks & reeds!)
    const chestSpr = ex.chest_closed || s1.artifacts[4] || s1.artifacts[3] || s2.props.fishFilledCrate;
    const chestPlaced = this.placeSprite(chestSpr, 1.08, 0.35, 0.30, -3.65, {
      shadowScale: 0.88,
      footprint: { rx: 0.62, rz: 0.50 },
      addCollider: true,
    });
    if (chestPlaced) this.crateSpriteMat = chestPlaced.mat;

    // Biome 2+ Landmarks (kept off Starter Tutorial Peninsula)
    const lamps = s2.props.lamppostsAndSign;
    const warmLamp =
      biome.id === 'marsh' && ex.marsh_lantern ? ex.marsh_lantern :
      biome.id === 'chasm' && ex.chasm_brazier ? ex.chasm_brazier :
      biome.id === 'void'  && ex.void_orb_lamp ? ex.void_orb_lamp :
      (lamps[1] || lamps[0]);
    const isCustomBiomeLamp =
      (biome.id === 'marsh' && Boolean(ex.marsh_lantern)) ||
      (biome.id === 'chasm' && Boolean(ex.chasm_brazier)) ||
      (biome.id === 'void'  && Boolean(ex.void_orb_lamp));
    const signPost = lamps[3] || lamps[lamps.length - 1];
    if (!isTutorial) {
      this.placeSprite(s2.props.trophyBoard, 2.25, -4.4, 0.30, -4.4, {
        shadowScale: 0.90,
        footprint: { rx: 1.0, rz: 0.55 },
        addCollider: true,
      });
      if (signPost) {
        this.placeSprite(signPost, 1.80, -5.5, 0.30, -0.6, {
          shadowScale: 0.60,
          footprint: { rx: 0.55, rz: 0.45 },
          addCollider: true,
        });
      }
    }

    // Two Grounded Village Lanterns flanking the Cabin-Portal & Cabin-Pier paths (clear of Loot Chest!)
    const lampHaloColor =
      biome.id === 'marsh' ? 0x7eff9e :
      biome.id === 'chasm' ? 0xff8a3d :
      biome.id === 'void'  ? 0xb374ff :
      0xffc86b;
    [[-5.0, -2.0], [0.45, -1.35]].forEach(([lx, lz]) => {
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
      biome.id === 'marsh' && ex.marsh_willow ? [ex.marsh_willow, pines[0]] :
      biome.id === 'chasm' && ex.chasm_dead_tree ? [ex.chasm_dead_tree] :
      biome.id === 'void'  && ex.void_star_tree ? [ex.void_star_tree] :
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
      biome.id === 'marsh' && ex.marsh_hollow_log ? [ex.marsh_hollow_log, ...(s2.props.boulders || [])] :
      biome.id === 'chasm' && ex.chasm_volcano_rock ? [ex.chasm_volcano_rock] :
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
      biome.id === 'marsh' && ex.marsh_mushrooms ? [ex.marsh_mushrooms] :
      biome.id === 'chasm' && ex.chasm_amber_crystal ? [ex.chasm_amber_crystal] :
      biome.id === 'void'  && ex.void_amethyst_crystal ? [ex.void_amethyst_crystal] :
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
        ].forEach(([tx, tz, ti]) => {
          this.placeSprite(tufts[ti % tufts.length], 0.56, tx, 0.28, tz, {
            castShadow: false,
            customRenderOrder: 45,
          });
        });
      }
    }

    // 7. Cattail Reeds STRICTLY on Shallow Shoreline Tiles (Well clear of Pier & Lilypads!)
    if (custom?.cattails) {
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
      chasm:     { hi: '#edd2c5', mid: '#bf8d7d', low: '#85584c' },
      void:      { hi: '#e3d9ff', mid: '#a28bd9', low: '#6a52a3' },
    };
    const pal = palettes[biome?.id] || palettes.peninsula;

    // Extended canvas (50x34 world units -> 400x272 px at 8px/tile) covering the outer dark-blue margin!
    const EXT_W = MAP_COLS + 10;
    const EXT_H = MAP_ROWS + 10;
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

      // 3. SOUTH Cutoff (z >= +11.4, covering the dark blue bottom void outside the map)
      for (let wx = -23.5; wx <= 23.5; wx += 1.35) {
        const j = hash2D(Math.round(wx * 10) + seedOff, 83);
        puffs.push({ x: wx, z: 15.2, r: 4.2 + j * 0.7 });
        puffs.push({ x: wx - 0.3, z: 12.3 + (j - 0.5) * 0.5, r: 1.9 + j * 0.55 });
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
      mesh.renderOrder = 365 + layer;
      mesh.frustumCulled = false;
      this.worldGroup.add(mesh);
      this.borderFogMeshes.push({ mesh, layer });
    }
  }

  refreshCrateVisual() {}

  isWalkable(x, z) {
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
      const npcSpr = rawNpc ? quantizeSpriteToPPU(rawNpc, 1.82, UNIFIED_PPU) : null;
      if (npcSpr && this.shopkeeperEntry.mat.map !== npcSpr.texture) {
        this.shopkeeperEntry.mat.map = npcSpr.texture;
        this.shopkeeperEntry.mat.needsUpdate = true;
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
