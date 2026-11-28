import * as THREE from 'three';
import { canvasToPixelTexture } from '../gfx/SpriteAtlasSlicer.js';

// Organic Peninsula Shoreline Curve X(z) — Land is x <= getShoreX(z), Translucent Lake is x > getShoreX(z)
// Note: This exact formula is also mirrored inside the GLSL Water Shader so surf foam hugs every curve!
export function getShoreX(z) {
  let s = 2.15 + Math.sin(z * 0.42 + 0.8) * 0.68 + Math.sin(z * 1.15 - 0.4) * 0.22;
  if (z < -2.2) {
    s += (-2.2 - z) * 0.30;
  }
  if (z < -6.2) {
    const t = Math.min(1, (-6.2 - z) / 4.8);
    s += t * 2.6;
  }
  return s;
}

export const DOCK_BOUNDS = {
  minX: 1.35,
  maxX: 6.65,
  minZ: -0.15,
  maxZ: 1.95,
  deckY: 0.30,
};

export const LANDMARKS = {
  portal: { x: -7.6, z: -2.6, standX: -7.6, standZ: -1.6, interactRadius: 2.8, label: 'Rift Portal' },
  shop:   { x: -1.6, z: -3.5, standX: -1.6, standZ: -2.6, interactRadius: 2.7, label: 'Angler\'s Cabin' },
  trophy: { x: 2.3,  z: -3.7, standX: 1.6,  standZ: -3.0, interactRadius: 2.4, label: 'Trophy Board' },
  crate:  { x: 1.6,  z: -0.7, standX: 1.8,  standZ: 0.3,  interactRadius: 2.4, label: 'Autocatch Crate' },
  quests: { x: -5.8, z: 0.15, standX: -5.2, standZ: 0.85, interactRadius: 2.3, label: 'Village Quest Board' },
};

// Deterministic fast hash for pixel-art dithering & pebble placement
function hash2D(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0.0001 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
  const dx = px - (ax + t * vx);
  const dz = pz - (az + t * vz);
  return Math.hypot(dx, dz);
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function lerpRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

export class WorldBuilder {
  constructor(scene, catalog) {
    this.scene = scene;
    this.catalog = catalog;
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.colliders = [];
    this.crateSpriteMat = null;
    this.vortexSpriteMat = null;
    this.waterShaderMat = null;
    this.atmosphereMat = null;
    this.lamppostEntries = [];
    this.swayingProps = [];
    this.bobbingPads = [];
    this.ambientTimer = 0;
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
    this.swayingProps = [];
    this.bobbingPads = [];
    this.lamppostEntries = [];
    this.vortexSpriteMat = null;
    this.crateSpriteMat = null;
    this.waterShaderMat = null;
    this.atmosphereMat = null;
  }

  // Layer 4 (y = 0.30+): Y-sorted billboard sprites tied to the ground with soft pixel contact shadows
  placeSprite(spr, heightWorld, x, y, z, { castShadow = true, shadowScale = 1.0, renderBias = 0, tint = '#ffffff', sway = false } = {}) {
    if (!spr) return null;
    const aspect = spr.width / Math.max(1, spr.height);
    const widthWorld = heightWorld * aspect;

    const group = new THREE.Group();
    group.position.set(x, y, z);

    if (castShadow) {
      const shGeo = new THREE.CircleGeometry(widthWorld * 0.33 * shadowScale, 14);
      shGeo.rotateX(-Math.PI / 2);
      shGeo.scale(1.18, 1, 0.56);
      const shMat = new THREE.MeshBasicMaterial({
        color: 0x0b1a14,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const sh = new THREE.Mesh(shGeo, shMat);
      sh.position.y = 0.015;
      sh.renderOrder = 36;
      group.add(sh);
    }

    const mat = new THREE.SpriteMaterial({
      map: spr.texture,
      color: new THREE.Color(tint),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.center.set(0.5, 0.03);
    sprite.scale.set(widthWorld, heightWorld, 1);
    sprite.renderOrder = 100 + Math.round((z + 20) * 10) + renderBias;
    group.add(sprite);

    this.worldGroup.add(group);
    const handle = { group, sprite, mat, widthWorld, baseX: x, phase: x * 0.7 + z * 1.1 };
    if (sway) this.swayingProps.push(handle);
    return handle;
  }

  /**
   * Renders the ENTIRE peninsula terrain, terraced cliffs, organic beveled dirt paths,
   * rocky sandy shoreline, ambient occlusion shadows, warm lantern light pools,
   * and dithered lakebed depths onto ONE cohesive 16-bit pixel-art canvas!
   */
  buildUnifiedTerrainCanvas(biome, propShadowSpots, lightPools) {
    // World bounds covered: X in [-20, +26] (46m), Z in [-14, +14] (28m) at 22 px/m -> 1012 x 616 crisp pixel map!
    const minWX = -20;
    const maxWX = 26;
    const minWZ = -14;
    const maxWZ = 14;
    const ppm = 22; // Pixels per world meter

    const W = (maxWX - minWX) * ppm;
    const H = (maxWZ - minWZ) * ppm;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const imgData = ctx.createImageData(W, H);
    const out = imgData.data;

    // Sample authentic grass & sand pixel buffers directly from Sheet 2 Tiles!
    const s2 = this.catalog.sheet2;
    const grassCanvas = s2.tiles[0].canvas;
    const grassCtx = grassCanvas.getContext('2d', { willReadFrequently: true });
    const gW = grassCanvas.width;
    const gH = grassCanvas.height;
    const gPixels = grassCtx.getImageData(0, 0, gW, gH).data;

    const tintCol = new THREE.Color(biome.tint || '#ffffff');
    const tr = tintCol.r, tg = tintCol.g, tb = tintCol.b;

    const cShallow = hexToRgb(biome.waterShallow);
    const cMid = hexToRgb(biome.waterMid);
    const cDeep = hexToRgb(biome.waterDeep);
    const cAbyss = hexToRgb(biome.waterAbyss);

    // Winding organic dirt trail segments (Stardew / Minish Cap curved village trails!)
    const pathSegments = [
      // Main trail from SW forest -> crossroads -> Dock entrance
      [-14.5, 5.4, -9.6, 5.1, 0.92],
      [-9.6, 5.1, -7.5, 2.2, 0.92],
      [-7.5, 2.2, -5.2, 0.95, 0.95],
      [-5.2, 0.95, 1.55, 0.90, 0.98],
      // Branch north-west up to Runic Rift Portal courtyard
      [-7.5, 2.2, -7.6, -2.5, 0.95],
      [-8.7, -2.4, -6.5, -2.4, 1.15], // Cobble plaza in front of Portal
      // Branch north to Angler's Cabin porch & Trophy Board
      [-2.1, 0.92, -1.6, -3.5, 0.98],
      [-2.6, -3.3, 2.2, -3.4, 0.86],  // Cozy path over to Trophy Board & Barrels
      // Short path spur to Dock Autocatch Crate
      [0.8, 0.90, 1.55, -0.5, 0.78],
    ];

    // Cliff line Z(x) on North-West ridge behind Rift Portal & Forest (like first reference art!)
    const getCliffZ = (wx) => {
      if (wx > -4.2) return -99;
      return -5.55 + Math.sin(wx * 0.55) * 0.45 + (wx < -10.8 ? (wx + 10.8) * -0.45 : 0);
    };

    for (let py = 0; py < H; py++) {
      const wz = minWZ + (py + 0.5) / ppm;
      const shoreBase = getShoreX(wz);

      for (let px = 0; px < W; px++) {
        const wx = minWX + (px + 0.5) / ppm;
        const idx = (py * W + px) * 4;

        const n1 = hash2D(px, py);
        const n2 = hash2D(px >> 1, py >> 1);
        const shoreJitter = (n2 - 0.5) * 0.16;
        const shoreX = shoreBase + shoreJitter;

        let r = 0, g = 0, b = 0;

        if (wx > shoreX) {
          // ===============================================================
          // LAKEBED: Smooth Pixel-Dithered Underwater Sand -> Abyssal Trench
          // ===============================================================
          const depthDist = wx - shoreX;
          const dither = ((px + py) % 2 === 0 ? 0.14 : -0.14) + (n2 - 0.5) * 0.22;
          const d = depthDist + dither;

          if (d < 0.65) {
            // Submerged golden-wet shoreline sand shelf
            const wetSand = lerpRgb([152, 134, 96], cShallow, Math.max(0, d / 0.65) * 0.68);
            r = wetSand[0]; g = wetSand[1]; b = wetSand[2];
          } else if (d < 3.6) {
            const t = (d - 0.65) / 2.95;
            [r, g, b] = lerpRgb(cShallow, cMid, Math.min(1, t));
          } else if (d < 8.2) {
            const t = (d - 3.6) / 4.6;
            [r, g, b] = lerpRgb(cMid, cDeep, Math.min(1, t));
          } else {
            const t = Math.min(1, (d - 8.2) / 5.5);
            [r, g, b] = lerpRgb(cDeep, cAbyss, t);
          }

          // Subtle underwater sand ripples & dark reef pebbles on lakebed
          const ripple = Math.sin(wx * 3.8 + Math.sin(wz * 1.7) * 1.4);
          if (ripple > 0.82 && depthDist < 9.0) {
            r = Math.min(255, r + 10);
            g = Math.min(255, g + 14);
            b = Math.min(255, b + 14);
          } else if (n1 > 0.985 && depthDist < 7.5) {
            r = Math.max(0, r - 18);
            g = Math.max(0, g - 16);
            b = Math.max(0, b - 12);
          }
        } else {
          // ===============================================================
          // PENINSULA LANDMASS: Sheet 2 Grass + Beveled Beach + Paths + Cliff
          // ===============================================================
          // Sample mirror-wrapped grass pixel from Sheet 2 Tile [0]
          const gxRaw = px % (gW * 2);
          const gyRaw = py % (gH * 2);
          const gx = gxRaw < gW ? gxRaw : gW * 2 - 1 - gxRaw;
          const gy = gyRaw < gH ? gyRaw : gH * 2 - 1 - gyRaw;
          const gi = (gy * gW + gx) * 4;

          r = Math.round(gPixels[gi] * tr);
          g = Math.round(gPixels[gi + 1] * tg);
          b = Math.round(gPixels[gi + 2] * tb);

          // Gentle natural sunlit meadow modulation (warmer around hub, deeper lush green in woods)
          const sunPatch = Math.sin(wx * 0.35 + 0.7) * Math.cos(wz * 0.38 - 0.3);
          if (sunPatch > 0.25) {
            r = Math.min(255, r + 9);
            g = Math.min(255, g + 11);
            b = Math.max(0, b - 3);
          } else if (sunPatch < -0.3) {
            r = Math.max(0, r - 9);
            g = Math.max(0, g - 8);
            b = Math.max(0, b - 4);
          }

          // 1. Shoreline Grass-to-Sand/Pebble Bevel (Minish Cap / Sheet 2 coastal edge!)
          const inlandDist = shoreX - wx;
          if (inlandDist < 0.58) {
            if (inlandDist < 0.09) {
              // Crisp dark wet coastal outline
              r = 42; g = 54; b = 52;
            } else if (inlandDist < 0.42) {
              // Warm coastal sand & smooth river pebbles
              const pebble = n2 > 0.74 ? -22 : n1 > 0.85 ? 14 : 0;
              r = Math.round((188 + pebble) * tr);
              g = Math.round((154 + pebble) * tg);
              b = Math.round((108 + pebble) * tb);
            } else {
              // Dark overhanging grass turf shadow lip!
              r = Math.round(r * 0.66);
              g = Math.round(g * 0.70);
              b = Math.round(b * 0.68);
            }
          }

          // 2. Terraced Rocky Cliff Ridge behind Portal & North-West Woods (like Reference Image!)
          const cliffFrontZ = getCliffZ(wx);
          const cliffHeight = 1.65;
          if (wz < cliffFrontZ && wz > cliffFrontZ - cliffHeight) {
            const cy = (cliffFrontZ - wz) / cliffHeight; // 0 = bottom base, 1 = mossy top rim
            if (cy > 0.88) {
              // Overhanging mossy cliff rim
              r = Math.round(64 * tr); g = Math.round(118 * tg); b = Math.round(52 * tb);
            } else if (cy > 0.81 || cy < 0.06) {
              // Chiseled dark rock outline
              r = 38; g = 26; b = 20;
            } else {
              // Terracotta-slate vertical rock strata with pixel cracks & highlights
              const crack = ((px + Math.floor(py * 0.25)) % 11 === 0) || (Math.floor(cy * 5) === 2 && px % 5 !== 0);
              const hi = cy > 0.62 && n2 > 0.45;
              let cr = crack ? 96 : hi ? 158 : 132;
              let cg = crack ? 60 : hi ? 104 : 82;
              let cb = crack ? 42 : hi ? 70 : 55;
              // Mossy patches near top
              if (cy > 0.68 && n1 > 0.62) {
                cr = 76; cg = 126; cb = 58;
              }
              r = Math.round(cr * tr);
              g = Math.round(cg * tg);
              b = Math.round(cb * tb);
            }
          } else if (wz >= cliffFrontZ && wz < cliffFrontZ + 0.42 && wx < -4.2) {
            // Soft cast shadow at the foot of the cliff
            r = Math.round(r * 0.72);
            g = Math.round(g * 0.74);
            b = Math.round(b * 0.78);
          }

          // 3. Organic Winding Dirt Paths & Runic Portal Stone Plaza
          if (inlandDist >= 0.36 && !(wz < cliffFrontZ)) {
            let minPathRatio = 999;
            for (let s = 0; s < pathSegments.length; s++) {
              const [ax, az, bx, bz, halfW] = pathSegments[s];
              const dSeg = distToSegment(wx, wz, ax, az, bx, bz);
              const ratio = dSeg / halfW;
              if (ratio < minPathRatio) minPathRatio = ratio;
            }

            // Organic pixel grass-blade jitter along path border
            const edgeNoise = (n2 - 0.5) * 0.24 + Math.sin(wx * 3.1 + wz * 2.7) * 0.06;
            const pVal = minPathRatio + edgeNoise;

            // Stone cobble courtyard right around the Runic Portal (-7.6, -2.8)
            const portalDist = Math.hypot((wx + 7.6) * 0.85, (wz + 2.75) * 1.15);
            if (portalDist < 1.85 + (n2 - 0.5) * 0.25) {
              const mortar = (px % 6 === 0) || ((py + (Math.floor(px / 6) % 2) * 3) % 5 === 0);
              const stoneShade = mortar ? 86 : (n2 > 0.6 ? 148 : 128);
              // Faint arcane cyan/violet moss specks
              if (!mortar && n1 > 0.96) {
                r = 110; g = 215; b = 235;
              } else {
                r = Math.round(stoneShade * tr);
                g = Math.round((stoneShade + 2) * tg);
                b = Math.round((stoneShade + 10) * tb);
              }
            } else if (pVal < 1.0) {
              if (pVal > 0.86) {
                // Dark beveled earth lip under overhanging grass blades
                r = Math.round(118 * tr);
                g = Math.round(84 * tg);
                b = Math.round(52 * tb);
              } else {
                // Warm golden-sandy village dirt with subtle pebbles & worn center
                const centerLight = pVal < 0.45 ? 10 : 0;
                const speck = n1 > 0.93 ? -20 : n1 < 0.06 ? 14 : 0;
                r = Math.min(255, Math.round((193 + centerLight + speck) * tr));
                g = Math.min(255, Math.round((151 + centerLight + speck) * tg));
                b = Math.min(255, Math.round((100 + Math.floor(centerLight * 0.6) + speck) * tb));
              }
            }
          }
        }

        // ===============================================================
        // UNIFIED SCENE COHESION: Ground AO Shadows + Warm Lantern Glow!
        // ===============================================================
        // Soft ambient darkening under buildings, trees, rocks & pier pilings
        let aoFactor = 1.0;
        for (let i = 0; i < propShadowSpots.length; i++) {
          const [sx, sz, rx, rz, strength] = propShadowSpots[i];
          const dx = (wx - sx) / rx;
          const dz = (wz - sz) / rz;
          const d2 = dx * dx + dz * dz;
          if (d2 < 1.0) {
            aoFactor *= 1.0 - (1.0 - d2) * strength;
          }
        }
        r = Math.round(r * aoFactor);
        g = Math.round(g * aoFactor);
        b = Math.round(b * aoFactor);

        // Warm golden lantern & cabin window pools + cosmic portal ground glow
        for (let i = 0; i < lightPools.length; i++) {
          const [lx, lz, rad, lr, lg, lb, intensity] = lightPools[i];
          const d = Math.hypot(wx - lx, wz - lz);
          if (d < rad) {
            const falloff = Math.pow(1.0 - d / rad, 1.7) * intensity;
            r = Math.min(255, Math.round(r + lr * falloff));
            g = Math.min(255, Math.round(g + lg * falloff));
            b = Math.min(255, Math.round(b + lb * falloff));
          }
        }

        out[idx] = r;
        out[idx + 1] = g;
        out[idx + 2] = b;
        out[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    return {
      texture: canvasToPixelTexture(canvas),
      centerX: (minWX + maxWX) * 0.5,
      centerZ: (minWZ + maxWZ) * 0.5,
      width: maxWX - minWX,
      depth: maxWZ - minWZ,
    };
  }

  buildBiome(biome, crateHasFish = false) {
    this.clearWorld();
    this.currentBiome = biome;
    this.scene.background = new THREE.Color(biome.skyBg);

    const s2 = this.catalog.sheet2;
    const s1 = this.catalog.sheet1;
    const biomeTint = biome.tint || '#ffffff';

    // Define tree/building/prop positions upfront so we bake cohesive AO shadows & warm light pools right into the terrain painting!
    const pineSpots = [
      [-6.5, -6.2, 0], [-3.2, -7.0, 1], [0.9, -6.6, 0], [3.1, -6.5, 1], [5.0, -7.1, 0],
      [-11.6, -6.3, 0], [-10.0, -7.4, 1],
      [-2.1, 4.1, 0], [-6.1, 6.4, 1], [-9.5, 7.1, 0], [-4.2, 7.6, 0], [0.6, 7.5, 1], [-12.4, 7.2, 1],
    ];

    const propShadowSpots = [
      [-1.6, -5.0, 2.8, 1.5, 0.30], // Cabin Front
      [-4.6, -5.3, 2.1, 1.3, 0.28], // Cabin Side
      [-7.6, -3.4, 2.3, 1.2, 0.28], // Portal Arch
      [2.4, -4.5, 1.5, 0.8, 0.24],  // Trophy Board
      [4.0, 0.9, 3.0, 1.4, 0.26],   // Under Wooden Pier in shallow water!
      [3.1, -1.5, 1.0, 1.3, 0.22],  // North Pier Wing
      [3.1, 3.2, 1.0, 1.3, 0.22],   // South Pier Wing
      ...pineSpots.map(([tx, tz]) => [tx, tz + 0.15, 1.45, 0.95, 0.26]),
    ];

    const lightPools = [
      [-4.8, -1.3, 2.8, 255, 190, 85, 0.24],  // West Lantern warm pool
      [0.7, -1.3, 2.8, 255, 190, 85, 0.24],   // East Lantern warm pool
      [-10.4, 3.4, 2.6, 255, 190, 85, 0.22],  // Forest Trail Lantern warm pool
      [-1.6, -3.7, 2.3, 255, 185, 90, 0.18],  // Cabin warm doorway/window spill
      [-7.6, -2.9, 3.2, 155, 95, 255, 0.26],  // Swirling Rift Portal arcane glow on cobbles!
    ];

    // =========================================================================
    // LAYER 0 (y = 0.00): UNIFIED HAND-PAINTED PENINSULA & LAKEBED CANVAS
    // =========================================================================
    const unifiedMap = this.buildUnifiedTerrainCanvas(biome, propShadowSpots, lightPools);
    const mapGeo = new THREE.PlaneGeometry(unifiedMap.width, unifiedMap.depth);
    mapGeo.rotateX(-Math.PI / 2);
    const mapMesh = new THREE.Mesh(
      mapGeo,
      new THREE.MeshBasicMaterial({ map: unifiedMap.texture, depthWrite: false })
    );
    mapMesh.position.set(unifiedMap.centerX, 0.0, unifiedMap.centerZ);
    mapMesh.renderOrder = 0;
    this.worldGroup.add(mapMesh);

    // =========================================================================
    // LAYER 2 (y = 0.15): MULTI-LAYER LIVING WATER SHADER
    // (Shoreline lapping foam + pier piling ripples + dual caustics + sparkles!)
    // =========================================================================
    const waterW = 28;
    const waterD = 28;
    const waterGeo = new THREE.PlaneGeometry(waterW, waterD, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);

    this.waterShaderMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uWaterMap: { value: s2.waterTileRepeat },
        uShallowColor: { value: new THREE.Color(biome.waterShallow) },
        uDeepColor: { value: new THREE.Color(biome.waterDeep) },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec2 vWorldXZ;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldXZ = wp.xz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uWaterMap;
        uniform vec3 uShallowColor;
        uniform vec3 uDeepColor;
        varying vec2 vUv;
        varying vec2 vWorldXZ;

        float shoreCurve(float z) {
          float s = 2.15 + sin(z * 0.42 + 0.8) * 0.68 + sin(z * 1.15 - 0.4) * 0.22;
          if (z < -2.2) s += (-2.2 - z) * 0.30;
          if (z < -6.2) {
            float t = clamp((-6.2 - z) / 4.8, 0.0, 1.0);
            s += t * 2.6;
          }
          return s;
        }

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        void main() {
          // Quantize world coords to crisp 16-bit pixel grid (22 px per meter)
          vec2 pixW = floor(vWorldXZ * 22.0) / 22.0;
          float sx = shoreCurve(pixW.y);
          float distShore = pixW.x - sx;

          // Clip strictly inside the water side of the organic shoreline!
          if (distShore < -0.02) discard;

          // 1. Subtle animated wave distortion sampling Sheet 2 water texture
          vec2 waveUv = pixW * 0.14 + vec2(
            sin(pixW.y * 1.9 + uTime * 1.5) * 0.025 + uTime * 0.018,
            cos(pixW.x * 1.6 - uTime * 1.2) * 0.025
          );
          vec3 texCol = texture2D(uWaterMap, waveUv).rgb;

          float depthT = clamp(distShore / 13.0, 0.0, 1.0);
          vec3 baseCol = mix(uShallowColor * 1.16, uDeepColor, depthT);
          vec3 col = mix(baseCol, texCol * (baseCol * 1.45), 0.30);
          float alpha = mix(0.28, 0.52, depthT);

          // 2. Dual-octave dancing sunlit underwater caustics (strongest in shallows & mid-water)
          float c1 = sin(pixW.x * 3.7 + uTime * 1.9 + sin(pixW.y * 2.6 - uTime * 1.3));
          float c2 = cos(pixW.y * 4.1 - uTime * 1.6 + cos(pixW.x * 3.1 + uTime * 1.4));
          float caustic = c1 * c2;
          float shallowFade = 1.0 - smoothstep(1.8, 12.0, distShore);
          if (caustic > 0.44) {
            col += vec3(0.13, 0.21, 0.22) * shallowFade;
          }

          // 3. Short broken pixel wavelets drifting naturally across the lake (no long vertical stripes!)
          float wA = sin(pixW.x * 2.5 - uTime * 2.0 + sin(pixW.y * 1.7) * 1.3);
          float wB = cos(pixW.y * 2.1 + uTime * 1.35 + pixW.x * 0.65);
          if (wA > 0.84 && wB > 0.45 && distShore > 0.85) {
            col += vec3(0.20, 0.28, 0.30);
            alpha = min(0.74, alpha + 0.12);
          }

          // 4. Twinkling pixel sunlight sparkles
          vec2 cell = floor(pixW * 3.0);
          float spSeed = hash(cell);
          if (spSeed > 0.965 && distShore > 0.6) {
            float blink = sin(uTime * 4.8 + spSeed * 60.0);
            if (blink > 0.78) {
              col = vec3(0.92, 0.99, 1.0);
              alpha = 0.88;
            }
          }

          // 5. Shoreline Lapping Surf & Animated Pixel Foam!
          float surfWave = sin(distShore * 9.5 - uTime * 2.8 + sin(pixW.y * 2.4) * 0.7);
          if (distShore < 0.20 + sin(uTime * 2.2 + pixW.y * 2.0) * 0.06) {
            col = vec3(0.86, 0.97, 0.98);
            alpha = 0.82;
          } else if (distShore < 0.78 && surfWave > 0.62) {
            col = mix(col, vec3(0.80, 0.95, 0.97), 0.72);
            alpha = 0.72;
          }

          // 6. Gentle water rings around Wooden Pier pilings
          vec2 p1 = pixW - vec2(3.8, 1.95);
          vec2 p2 = pixW - vec2(6.1, 1.95);
          float dPile = min(length(p1), length(p2));
          if (dPile < 0.52 && sin(dPile * 18.0 - uTime * 3.2) > 0.45) {
            col = mix(col, vec3(0.84, 0.96, 0.98), 0.65);
            alpha = 0.74;
          }

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const waterMesh = new THREE.Mesh(waterGeo, this.waterShaderMat);
    waterMesh.position.set(14.0, 0.15, 0);
    waterMesh.renderOrder = 20;
    this.worldGroup.add(waterMesh);

    // =========================================================================
    // LAYER 3 (y = 0.22..0.25): COHESIVE WOODEN PIER & SHORE DETAILS
    // =========================================================================
    const pierCZ = (DOCK_BOUNDS.minZ + DOCK_BOUNDS.maxZ) * 0.5;

    // Pier Support Pilings dipping into water (`s2.pier.supportWide`)
    [2.65, 5.30].forEach((pxPos) => {
      const supMat = new THREE.SpriteMaterial({ map: s2.pier.supportWide.texture, transparent: true });
      const supSpr = new THREE.Sprite(supMat);
      supSpr.scale.set(2.6, 1.35, 1);
      supSpr.position.set(pxPos, 0.16, DOCK_BOUNDS.maxZ + 0.06);
      supSpr.renderOrder = 32;
      this.worldGroup.add(supSpr);
    });

    // Side Catwalk Wings for Pier Auto-Fisher Winches (`s2.pier.bridgeVert`)
    [
      { x: 3.15, z: -1.35, d: 2.2 },
      { x: 3.15, z: 3.10, d: 2.2 },
    ].forEach((wing) => {
      const wGeo = new THREE.PlaneGeometry(1.38, wing.d);
      wGeo.rotateX(-Math.PI / 2);
      const wMesh = new THREE.Mesh(
        wGeo,
        new THREE.MeshBasicMaterial({ map: s2.pier.bridgeVert.texture, transparent: true })
      );
      wMesh.position.set(wing.x, 0.235, wing.z);
      wMesh.renderOrder = 33;
      this.worldGroup.add(wMesh);
    });

    // Main Horizontal Wooden Pier Deck (`s2.pier.deckHoriz`)
    [2.65, 5.30].forEach((dxPos) => {
      const dGeo = new THREE.PlaneGeometry(2.72, DOCK_BOUNDS.maxZ - DOCK_BOUNDS.minZ + 0.24);
      dGeo.rotateX(-Math.PI / 2);
      const dMesh = new THREE.Mesh(
        dGeo,
        new THREE.MeshBasicMaterial({ map: s2.pier.deckHoriz.texture, transparent: true })
      );
      dMesh.position.set(dxPos, 0.245, pierCZ);
      dMesh.renderOrder = 34;
      this.worldGroup.add(dMesh);
    });

    // =========================================================================
    // LAYER 4 (y = 0.30+): Y-SORTED BILLBOARDS + SHORE KELP/REEDS & GLOW HALOS
    // =========================================================================
    // 1. Rift Portal: Ruined Stone Rune Archway + 6-Frame 8 FPS Swirling Vortex + Rune Monolith
    const vortexFrames = s2.portal.vortexFrames;
    if (vortexFrames && vortexFrames.length > 0) {
      this.vortexSpriteMat = new THREE.SpriteMaterial({
        map: vortexFrames[0].texture,
        transparent: true,
        depthWrite: false,
      });
      const vortexSpr = new THREE.Sprite(this.vortexSpriteMat);
      vortexSpr.center.set(0.5, 0.03);
      vortexSpr.scale.set(3.35, 3.35, 1);
      vortexSpr.position.set(-7.6, 0.84, -3.52);
      vortexSpr.renderOrder = 100 + Math.round((-3.5 + 20) * 10) - 1;
      this.worldGroup.add(vortexSpr);
    }

    this.placeSprite(s2.portal.arch, 4.5, -7.6, 0.30, -3.5, { renderBias: 1 });
    this.placeSprite(s2.portal.monolith, 2.75, -5.2, 0.30, -3.7);
    this.colliders.push({ minX: -9.6, maxX: -5.6, minZ: -4.6, maxZ: -2.9 });

    // 2. Angler's Cabin (Front + Side Annex) & Trophy Board
    this.placeSprite(s2.props.cabinFront, 4.9, -1.6, 0.30, -5.1, { shadowScale: 1.15 });
    this.placeSprite(s2.props.cabinSide, 4.2, -4.5, 0.30, -5.4, { shadowScale: 1.1 });
    this.colliders.push({ minX: -5.8, maxX: 0.5, minZ: -7.2, maxZ: -4.0 });

    this.placeSprite(s2.props.trophyBoard, 2.35, 2.3, 0.30, -4.5);
    this.colliders.push({ minX: 1.2, maxX: 3.4, minZ: -5.1, maxZ: -4.0 });

    // 3. Crates, Barrels, Signpost & Dock Autocatch Crate
    const cb = s2.props.cratesAndBarrels;
    if (cb.length >= 3) {
      this.placeSprite(cb[0], 1.12, -3.4, 0.30, -3.9);
      this.placeSprite(cb[2] || cb[1], 1.32, 0.45, 0.30, -4.4);
      this.placeSprite(cb[4] || cb[1], 1.28, 1.2, 0.30, -4.3);
    }

    const activeCrateSpr = crateHasFish ? s2.props.fishFilledCrate : s2.props.emptyCrate;
    const cratePlaced = this.placeSprite(activeCrateSpr, 1.35, LANDMARKS.crate.x, 0.30, LANDMARKS.crate.z);
    if (cratePlaced) this.crateSpriteMat = cratePlaced.mat;

    // 4. Lampposts with 3 Dynamic Sheet 2 States (Unlit Day, Warm Dusk/Rain, Bright Night) + Wooden Quest Signpost
    const lamps = s2.props.lamppostsAndSign;
    const warmLamp = lamps[1] || lamps[0];
    const signPost = lamps[3] || lamps[lamps.length - 1];

    [[-4.8, -1.5], [0.7, -1.5], [-10.4, 3.2]].forEach(([lx, lz]) => {
      const lp = this.placeSprite(warmLamp, 2.75, lx, 0.30, lz, { shadowScale: 0.55 });
      const haloGeo = new THREE.CircleGeometry(1.15, 14);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffb84d,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(lx + 0.25, 2.15, lz + 0.05);
      halo.rotation.x = -0.65;
      halo.renderOrder = 395;
      this.worldGroup.add(halo);
      if (lp) this.lamppostEntries.push({ spriteMat: lp.mat, haloMat });
    });
    if (signPost) {
      this.placeSprite(signPost, 1.85, -5.8, 0.30, 0.15, { shadowScale: 0.55 });
    }

    // 5. Gently Swaying Pine Trees, Wildflower Bushes & Boulders
    const pines = s2.props.pineTrees;
    pineSpots.forEach(([tx, tz, pIdx]) => {
      const spr = pines[pIdx % pines.length];
      const h = pIdx % 2 === 0 ? 4.25 : 3.8;
      this.placeSprite(spr, h, tx, 0.30, tz, { tint: biomeTint, sway: true });
      this.colliders.push({ minX: tx - 0.85, maxX: tx + 0.85, minZ: tz - 0.55, maxZ: tz + 0.55 });
    });

    const fol = s2.props.foliage;
    if (fol.length > 0) {
      [
        [-6.1, -1.5, 0], [-9.3, 1.1, 2], [-3.8, 4.1, 1],
        [-5.6, 3.5, 3], [4.5, -5.6, 2], [-9.1, -1.1, 1],
        [-0.5, 2.5, 3], [1.1, 4.5, 1], [-6.6, 2.8, 0], [-3.2, -1.9, 3],
      ].forEach(([fx, fz, idx]) => {
        const sp = fol[idx % fol.length];
        this.placeSprite(sp, 1.32, fx, 0.30, fz, { castShadow: idx % 2 === 0, tint: biomeTint, sway: true });
      });
    }

    const rocks = s2.props.boulders;
    if (rocks.length > 0) {
      [
        [-4.9, 4.8, 2], [-3.2, 5.6, 0], [5.7, -6.3, 3],
        [7.1, -7.6, 1], [2.1, 6.2, 3], [2.8, 7.2, 0], [-11.3, -2.2, 2],
        // Shoreline rocks nestled right into the water's edge!
        [getShoreX(-3.2) + 0.15, -3.2, 0],
        [getShoreX(4.8) + 0.10, 4.8, 1],
      ].forEach(([rx, rz, idx]) => {
        const sp = rocks[idx % rocks.length];
        this.placeSprite(sp, idx >= 2 ? 1.52 : 1.12, rx, 0.25, rz);
      });
    }

    // 6. Swaying Aquatic Seaweed/Reeds along the Shallows (using sliced Sheet 1 seaweed clumps [6,7,8]!)
    const seaweeds = s1.band5Junk.slice(6, 9);
    if (seaweeds.length > 0) {
      [-5.2, -2.7, 2.4, 4.2, 5.9, 7.5].forEach((sz, idx) => {
        const sx = getShoreX(sz) + 0.45 + (idx % 2) * 0.35;
        const swSpr = seaweeds[idx % seaweeds.length];
        this.placeSprite(swSpr, 0.95, sx, 0.14, sz, { castShadow: false, tint: '#a8f0c8', sway: true });
      });
    }

    // 7. Day / Sunset / Night / Rain Atmospheric Color-Grading Blanket (below warm Additive halos & fireflies!)
    const atmoGeo = new THREE.PlaneGeometry(54, 36);
    atmoGeo.rotateX(-Math.PI / 2);
    this.atmosphereMat = new THREE.MeshBasicMaterial({
      color: 0x0b1636,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, this.atmosphereMat);
    atmoMesh.position.set(3.0, 2.9, 0.0);
    atmoMesh.renderOrder = 385;
    this.worldGroup.add(atmoMesh);

    // Cliff & outer border blockers
    this.colliders.push({ minX: -20, maxX: -4.2, minZ: -14, maxZ: -5.2 });
    this.colliders.push({ minX: -20, maxX: -12.6, minZ: -14, maxZ: 14 });
  }

  refreshCrateVisual(hasFish) {
    if (!this.crateSpriteMat || !this.catalog?.sheet2) return;
    const spr = hasFish
      ? this.catalog.sheet2.props.fishFilledCrate
      : this.catalog.sheet2.props.emptyCrate;
    if (spr && this.crateSpriteMat.map !== spr.texture) {
      this.crateSpriteMat.map = spr.texture;
      this.crateSpriteMat.needsUpdate = true;
    }
  }

  isWalkable(x, z) {
    if (x < -12.5 || z < -7.6 || z > 8.2) return false;

    const onMainDock =
      x >= DOCK_BOUNDS.minX &&
      x <= DOCK_BOUNDS.maxX - 0.15 &&
      z >= DOCK_BOUNDS.minZ + 0.1 &&
      z <= DOCK_BOUNDS.maxZ - 0.1;

    const onPierWings =
      x >= 2.45 &&
      x <= 3.8 &&
      z >= -2.4 &&
      z <= 4.1;

    const onLand = x <= getShoreX(z) - 0.25;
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
    // 1. Animate 6-Frame Swirling Cosmic Rift Vortex at 8 FPS
    const vFrames = this.catalog?.sheet2?.portal?.vortexFrames;
    if (this.vortexSpriteMat && vFrames && vFrames.length > 0) {
      const fIdx = Math.floor(elapsedTime * 8) % vFrames.length;
      if (this.vortexSpriteMat.map !== vFrames[fIdx].texture) {
        this.vortexSpriteMat.map = vFrames[fIdx].texture;
        this.vortexSpriteMat.needsUpdate = true;
      }
    }

    // 2. Drive Living Water Surface Shader
    if (this.waterShaderMat) {
      this.waterShaderMat.uniforms.uTime.value = elapsedTime;
    }

    // 3. Gentle Breeze Sway (stronger breeze during Rain!)
    const windMult = envState?.isRaining ? 1.85 : 1.0;
    for (let i = 0; i < this.swayingProps.length; i++) {
      const p = this.swayingProps[i];
      p.mat.rotation = Math.sin(elapsedTime * 1.6 * windMult + p.phase) * 0.022 * windMult;
    }

    // 4. Day / Sunset / Night Lighting + Dynamic 3-State Sheet 2 Lampposts + Fireflies & Rain!
    if (envState && this.atmosphereMat) {
      const { phaseName, tintHex, tintOpacity, isRaining, camX = 1.0, camZ = -0.8 } = envState;
      this.atmosphereMat.color.set(tintHex);
      this.atmosphereMat.opacity = tintOpacity;

      const lamps = this.catalog?.sheet2?.props?.lamppostsAndSign || [];
      let lampSpr = lamps[0];
      let haloOpacity = 0.0;
      if (phaseName === 'night') {
        lampSpr = lamps[2] || lamps[1] || lamps[0];
        haloOpacity = 0.34 + Math.sin(elapsedTime * 4.2) * 0.04;
      } else if (phaseName === 'sunset' || phaseName === 'dawn' || isRaining) {
        lampSpr = lamps[1] || lamps[0];
        haloOpacity = 0.19 + Math.sin(elapsedTime * 3.5) * 0.03;
      }

      for (const entry of this.lamppostEntries) {
        if (lampSpr && entry.spriteMat.map !== lampSpr.texture) {
          entry.spriteMat.map = lampSpr.texture;
          entry.spriteMat.needsUpdate = true;
        }
        entry.haloMat.opacity = haloOpacity;
      }

      // Spawn glowing evening/night Fireflies over meadow & shoreline reeds
      if ((phaseName === 'night' || phaseName === 'sunset') && !isRaining) {
        this.fireflyTimer += dt;
        if (this.fireflyTimer >= 0.36) {
          this.fireflyTimer = 0;
          const fz = -5.5 + Math.random() * 12.5;
          const fx = -10.5 + Math.random() * (getShoreX(fz) + 10.8);
          particles.spawnFirefly(fx, 0.55 + Math.random() * 0.85, fz);
        }
      }

      // Spawn Pixel Rain Streaks & Raindrop Water Rings during Rain!
      if (isRaining) {
        this.rainSpawnAcc += dt * 42;
        while (this.rainSpawnAcc >= 1) {
          this.rainSpawnAcc -= 1;
          particles.spawnRainStreak(camX, camZ);
        }
      }
    }

    // 5. Periodic Surface Ripples (faster during Rain!)
    this.ambientTimer += dt;
    const rippleInterval = envState?.isRaining ? 0.18 : 0.62;
    if (this.ambientTimer >= rippleInterval) {
      this.ambientTimer = 0;
      const wz = (Math.random() - 0.5) * 16;
      const wx = getShoreX(wz) + 0.9 + Math.random() * 13.0;
      particles.spawnRipple(wx, wz, envState?.isRaining ? 0.65 + Math.random() * 0.35 : 0.9 + Math.random() * 0.5);
    }
  }
}
