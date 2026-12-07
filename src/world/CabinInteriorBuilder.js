import * as THREE from 'three';
import { quantizeSpriteToPPU } from '../gfx/SpriteAtlasSlicer.js';

const CAM_SIN_PITCH = 24.0 / Math.hypot(24.0, 20.0);
const CABIN_PPU = 36;

/**
 * Preserves full native 16-bit texture quality without harsh NearestFilter decimation aliasing
 * when high-resolution hand-drawn sprites are displayed at room scale.
 */
function enforceSmooth16BitTexture(tex) {
  if (!tex) return tex;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Enforces crisp nearest-neighbor texture settings for low-res procedural pixel canvases (e.g. weather sky).
 */
function enforcePixelTexture(tex) {
  if (!tex) return tex;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvasPixelSprite(width, height, drawFn) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const px = (x, y, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  drawFn(px, ctx, width, height);
  const texture = enforcePixelTexture(new THREE.CanvasTexture(c));
  texture.userData.disposeOnClear = true;
  return { canvas: c, texture, width, height };
}

/**
 * True 3/4 Top-Down Vertical Upgrade Workbench flush against the right wall
 * (blue blueprint on upper-middle, hammer, metal gears, vise, proper legs facing down!).
 */
function buildVerticalWorkbenchSprite() {
  return makeCanvasPixelSprite(44, 68, (px) => {
    // Tabletop & front edge outline
    px(2, 2, 40, 56, '#24130b');
    // Legs at bottom-front & bottom-back
    px(4, 57, 7, 10, '#24130b');
    px(5, 58, 5, 8, '#5e361d');
    px(33, 57, 7, 10, '#24130b');
    px(34, 58, 5, 8, '#5e361d');
    // Cross-beam under table
    px(10, 58, 24, 5, '#472714');
    // Main oak tabletop surface
    px(4, 4, 36, 46, '#966238');
    px(4, 4, 36, 4, '#b57d4e');
    // Vertical plank seams
    px(16, 4, 1, 46, '#704523');
    px(28, 4, 1, 46, '#704523');
    // Front tabletop lip (3/4 thickness)
    px(4, 50, 36, 6, '#6e4222');
    px(4, 50, 36, 2, '#82512c');

    // Blue blueprint scroll on upper half of bench
    px(8, 7, 26, 22, '#17385c');
    px(9, 8, 24, 20, '#2c6eb0');
    px(9, 8, 24, 3, '#549ae0');
    px(12, 13, 16, 1, '#a8dcff');
    px(12, 17, 12, 1, '#a8dcff');
    px(12, 21, 18, 1, '#a8dcff');
    px(22, 13, 1, 9, '#a8dcff');

    // Hammer resting diagonally across lower blueprint
    px(17, 23, 11, 5, '#3b4652');
    px(18, 24, 9, 3, '#94a6b8');
    px(12, 27, 7, 3, '#5e351a');
    px(9, 29, 5, 3, '#7a4826');

    // Two metal gears on middle-right
    px(26, 33, 8, 8, '#38434f');
    px(27, 34, 6, 6, '#8d9eae');
    px(29, 36, 2, 2, '#38434f');
    px(20, 40, 7, 7, '#38434f');
    px(21, 41, 5, 5, '#a6b6c4');
    px(23, 43, 1, 1, '#38434f');

    // Heavy iron bench vise mounted on lower-left edge (facing into room)
    px(1, 36, 14, 11, '#26303a');
    px(2, 37, 12, 9, '#5e7082');
    px(3, 38, 10, 3, '#9cb0c2');
    px(0, 40, 4, 3, '#c8d6e3'); // vise handle
  });
}

/**
 * True 3/4 Side-Facing Stone Fireplace with tall chimney flush against the LEFT wall,
 * glowing orange firebox opening facing right into the room, wooden mantle & candle!
 */
function buildLeftWallFireplaceSprite() {
  return makeCanvasPixelSprite(38, 92, (px) => {
    // Tall stone chimney going straight up to top wall edge (flush left x=0..22)
    px(1, 1, 22, 42, '#241c1a');
    px(2, 2, 20, 40, '#6a727e');
    for (let y = 4; y < 40; y += 6) {
      px(2, y, 20, 1, '#3b414a');
      const off = ((y / 6) % 2) * 7;
      px(6 + off, y, 1, 6, '#3b414a');
      px(14 + (off ? -2 : 0), y, 1, 6, '#3b414a');
      px(3, y + 1, 8, 2, '#87909e');
    }
    // Right bevel of chimney catching room light
    px(20, 2, 2, 40, '#99a2b0');

    // Wooden mantelpiece protruding right from left wall
    px(1, 42, 31, 9, '#24130b');
    px(2, 43, 29, 7, '#7c4b2a');
    px(2, 43, 29, 2, '#a86b3e');
    px(2, 48, 29, 2, '#4d2b16');

    // Lit cream candle sitting on the right end of mantle
    px(22, 35, 5, 8, '#24130b');
    px(23, 36, 3, 6, '#f6ebd2');
    px(24, 32, 2, 4, '#ffae2b');
    px(24, 33, 1, 2, '#fff59e');

    // Main stone fireplace body (flush left, facing right)
    px(1, 51, 30, 35, '#241c1a');
    px(2, 52, 28, 33, '#68707c');
    for (let y = 55; y < 84; y += 6) {
      px(2, y, 28, 1, '#393f48');
      px(3, y + 1, 9, 2, '#868f9c');
    }

    // Firebox opening on the right side facing into the cabin!
    px(14, 58, 16, 23, '#170c08');
    px(16, 60, 13, 19, '#3d160b');
    // Glowing animated-look pixel fire & charred logs inside
    px(18, 72, 10, 5, '#5e2e16');
    px(19, 70, 8, 3, '#7d3f1e');
    px(18, 63, 10, 9, '#e85a1c');
    px(20, 61, 6, 10, '#ff9c2a');
    px(21, 65, 4, 6, '#fff08c');

    // Raised stone hearth pad protruding slightly onto oak floor
    px(1, 84, 36, 7, '#241c1a');
    px(2, 85, 34, 5, '#86909e');
    px(2, 85, 34, 2, '#a7b1bf');
    px(2, 89, 34, 1, '#4f5763');
  });
}

/**
 * True 3/4 Vertical Bestiary Study Desk flush against the LEFT wall
 * (open illustrated Bestiary book + warm glowing brass lamp, proper downward legs!).
 */
function buildVerticalBestiaryDeskSprite() {
  return makeCanvasPixelSprite(38, 56, (px) => {
    // Desk frame outline
    px(1, 2, 36, 44, '#24130b');
    // Proper downward wooden legs
    px(3, 45, 6, 10, '#24130b');
    px(4, 46, 4, 8, '#5c341b');
    px(29, 45, 6, 10, '#24130b');
    px(30, 46, 4, 8, '#5c341b');
    px(9, 46, 20, 4, '#452512');
    // Oak tabletop surface
    px(3, 4, 32, 36, '#8c5731');
    px(3, 4, 32, 3, '#ad7144');
    px(14, 4, 1, 36, '#6b3f20');
    px(24, 4, 1, 36, '#6b3f20');
    // Front lip thickness
    px(3, 40, 32, 5, '#663c1e');

    // Warm brass desk lamp at the top end of desk
    px(11, 5, 12, 11, '#24130b');
    px(12, 6, 10, 7, '#f7cf54');
    px(13, 7, 8, 4, '#fff2a6');
    px(15, 13, 4, 4, '#9c6824');
    px(13, 16, 8, 2, '#734a18');

    // Open leather-bound Bestiary Almanac book in center-bottom
    px(7, 21, 24, 16, '#3a1d10');
    px(9, 22, 9, 14, '#f8eed4');
    px(20, 22, 9, 14, '#f8eed4');
    px(18, 22, 2, 14, '#8a6944');
    // Tiny fish illustration & notes on pages
    px(11, 25, 5, 4, '#3da1ba');
    px(11, 31, 6, 1, '#7d5b3e');
    px(22, 25, 5, 1, '#7d5b3e');
    px(22, 28, 6, 1, '#7d5b3e');
    px(22, 31, 5, 1, '#7d5b3e');
  });
}

/**
 * True 3/4 Top-Down Wooden Study Chair facing right toward a desk (use flipX: true to face left!).
 */
function buildStudyChairSprite() {
  return makeCanvasPixelSprite(24, 30, (px) => {
    // Tall wooden backrest on the left
    px(2, 2, 6, 24, '#24130b');
    px(3, 3, 4, 22, '#6e4022');
    px(3, 3, 4, 3, '#965c36');
    // Seat extending right
    px(7, 13, 15, 10, '#24130b');
    px(8, 14, 13, 7, '#87522e');
    px(8, 14, 13, 2, '#ab6e43');
    px(8, 20, 13, 2, '#542e17');
    // Front & back legs
    px(3, 25, 4, 4, '#3d2010');
    px(17, 22, 4, 7, '#24130b');
    px(18, 23, 2, 5, '#5e351c');
  });
}

/**
 * True 3/4 Side-Facing Wooden Trophy Shelf ("Полка с кубками") rotated 90° left
 * so it stands flush against the LEFT cabin wall (where the bed used to be),
 * displaying gleaming gold, silver, and bronze cups and opening the Gold Ranking on [E].
 */
export function buildLeftWallTrophyShelfSprite() {
  return makeCanvasPixelSprite(32, 64, (px) => {
    // Left vertical timber back panel flush against the left cabin wall (x=1..7)
    px(1, 3, 7, 58, '#24130b');
    px(2, 4, 5, 56, '#593118');
    px(2, 4, 2, 56, '#402110');
    px(5, 4, 2, 56, '#7a4726');

    // Sturdy bottom cabinet legs resting on floorboards
    px(2, 58, 6, 5, '#24130b');
    px(3, 59, 4, 3, '#5c3319');
    px(21, 53, 6, 7, '#24130b');
    px(22, 54, 4, 5, '#6e3f22');

    // Side-angled wooden bookshelf/trophy cabinet extending right into room (3/4 perspective)
    for (let dx = 0; dx < 20; dx++) {
      const yShift = Math.floor(dx * 0.22);
      const colX = 7 + dx;
      // Outer cabinet silhouette
      px(colX, 5 - yShift, 1, 52, '#24130b');
      // Top cornice & bottom base molding
      px(colX, 6 - yShift, 1, 3, dx < 18 ? '#8f5730' : '#ab6d41');
      px(colX, 52 - yShift, 1, 4, '#542e16');

      if (dx >= 17) {
        // Front-right vertical oak frame post
        px(colX, 6 - yShift, 1, 50, dx === 19 ? '#24130b' : '#945a32');
      } else if (dx >= 2) {
        // Recessed dark mahogany interior bays (3 shelves)
        px(colX, 9 - yShift, 1, 43, '#2b160c');
        // 3 wooden shelf planks
        px(colX, 22 - yShift, 1, 3, '#7d4a27');
        px(colX, 22 - yShift, 1, 1, '#a6683c');
        px(colX, 37 - yShift, 1, 3, '#7d4a27');
        px(colX, 37 - yShift, 1, 1, '#a6683c');
        px(colX, 50 - yShift, 1, 2, '#7d4a27');
      } else {
        // Inner left shadow trim
        px(colX, 9 - yShift, 1, 43, '#472512');
      }
    }

    // Helper to paint a crisp gleaming trophy cup sitting on a shelf
    const drawShelfCup = (cx, baseY, mainCol, hiCol, gemCol = null) => {
      // Base pedestal
      px(cx - 3, baseY - 2, 7, 2, '#1f1008');
      px(cx - 2, baseY - 3, 5, 2, mainCol);
      // Stem
      px(cx - 1, baseY - 6, 3, 3, mainCol);
      // Cup chalice & handles
      px(cx - 4, baseY - 12, 9, 6, '#1f1008');
      px(cx - 3, baseY - 11, 7, 5, mainCol);
      px(cx - 2, baseY - 11, 2, 3, hiCol);
      px(cx - 5, baseY - 10, 1, 3, mainCol);
      px(cx + 5, baseY - 10, 1, 3, mainCol);
      if (gemCol) px(cx, baseY - 9, 1, 2, gemCol);
    };

    // Top shelf: Grand Golden Championship Cup
    drawShelfCup(15, 20, '#f2c138', '#fff5a6', '#e64c4c');
    // Middle shelf: Gleaming Silver Cup
    drawShelfCup(15, 35, '#c4d2de', '#ffffff', '#4bb3fd');
    // Bottom shelf: Polished Bronze Cup
    drawShelfCup(15, 49, '#cd7f32', '#f5b878', '#52d681');
  });
}

export const CABIN_ROOM_W = 16.4;
export const CABIN_ROOM_PX_W = 1024;
export const CABIN_ROOM_PX_H = 764;
export const CABIN_ROOM_D = (CABIN_ROOM_W * CABIN_ROOM_PX_H / CABIN_ROOM_PX_W) / CAM_SIN_PITCH;
export const CABIN_ROOM_CENTER_Z = 0.40;
const CAM_Z_PER_Y = 20.0 / 24.0;

/**
 * Exact orthographic pixel-to-world projection onto cabin_room_master.png (1024x764).
 * Compensates for camera pitch (0, 24, 20) whenever y > 0 so overlays lock pixel-accurately to painted props.
 */
export function cabinPxToX(px) {
  return (px / CABIN_ROOM_PX_W - 0.5) * CABIN_ROOM_W;
}

export function cabinPyToZ(py, y = 0) {
  return (py / CABIN_ROOM_PX_H - 0.5) * CABIN_ROOM_D + CABIN_ROOM_CENTER_Z + y * CAM_Z_PER_Y;
}

export function cabinPwToW(pw) {
  return (pw / CABIN_ROOM_PX_W) * CABIN_ROOM_W;
}

export function cabinPhToD(ph) {
  return (ph / CABIN_ROOM_PX_H) * CABIN_ROOM_D;
}

function makeRadialGlowTexture(stops, size = 96) {
  const gc = document.createElement('canvas');
  gc.width = size;
  gc.height = size;
  const gctx = gc.getContext('2d');
  const half = size * 0.5;
  const grad = gctx.createRadialGradient(half, half, 1, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(gc);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.disposeOnClear = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Extracts a vivid 3-color palette (body dorsal, light belly, accent fins) from a caught fish sprite
 * so each 3D aquarium fish faithfully reflects the species placed by the player.
 */
function extractFishPalette(entry) {
  const fallbackByRarity = {
    common:    { body: 0x5da4b8, belly: 0xcbe8ef, fin: 0x3b7a91 },
    uncommon:  { body: 0x4db88a, belly: 0xcff5e3, fin: 0x2c8c64 },
    rare:      { body: 0xe89b3c, belly: 0xffe4b0, fin: 0xd96828 },
    epic:      { body: 0x9b6ae8, belly: 0xe3d1ff, fin: 0x6f3ec4 },
    legendary: { body: 0xf4c430, belly: 0xfff3ba, fin: 0xe87b1e },
    mythic:    { body: 0xe85692, belly: 0xffcee2, fin: 0xb82c6b },
  };
  const fb = fallbackByRarity[entry?.rarityId] || fallbackByRarity.rare;
  const canvas = entry?.sprite?.canvas;
  const srgbHex = (hex) => new THREE.Color().setHex(hex, THREE.NoColorSpace);
  if (!canvas) {
    return {
      body: srgbHex(fb.body),
      belly: srgbHex(fb.belly),
      fin: srgbHex(fb.fin),
    };
  }
  try {
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
    let bestSat = -1, finR = 232, finG = 148, finB = 56;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 38) continue; // skip dark pixel outlines
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = (mx - mn) / Math.max(1, mx);
      const weight = 0.4 + sat * 1.6;
      rSum += r * weight;
      gSum += g * weight;
      bSum += b * weight;
      wSum += weight;
      if (sat > bestSat && lum > 65 && lum < 235) {
        bestSat = sat;
        finR = r; finG = g; finB = b;
      }
    }
    if (wSum > 5) {
      const body = new THREE.Color(rSum / (wSum * 255), gSum / (wSum * 255), bSum / (wSum * 255));
      const belly = body.clone().lerp(new THREE.Color(0xf4fbff), 0.52);
      const fin = new THREE.Color(finR / 255, finG / 255, finB / 255);
      // Slight saturation lift so fish read vividly inside turquoise water
      const hsl = {};
      body.getHSL(hsl);
      body.setHSL(hsl.h, Math.min(0.88, hsl.s * 1.15 + 0.08), Math.max(0.38, Math.min(0.68, hsl.l)));
      return { body, belly, fin };
    }
  } catch {
    // fallback safely
  }
  return {
    body: srgbHex(fb.body),
    belly: srgbHex(fb.belly),
    fin: srgbHex(fb.fin),
  };
}

function make3DFishShaderMaterial(dorsalCol, bellyCol, initialDepth = 0.3, isFin = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDorsal: { value: dorsalCol.clone() },
      uBelly: { value: bellyCol.clone() },
      uDepth: { value: initialDepth },
      uTime: { value: 0.0 },
      uIsFin: { value: isFin ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDorsal;
      uniform vec3 uBelly;
      uniform float uDepth;
      uniform float uTime;
      uniform float uIsFin;
      varying vec3 vNormalW;
      varying vec3 vLocalPos;

      void main() {
        vec3 n = normalize(vNormalW);
        // Overhead aquarium light + gentle front-top fill light
        vec3 lightDir = normalize(vec3(0.20, 0.88, 0.42));
        float ndl = clamp(dot(n, lightDir) * 0.5 + 0.5, 0.0, 1.0);

        // Smooth dorsal-to-belly organic gradient
        float bellyMix = smoothstep(0.03, -0.06, vLocalPos.y);
        vec3 baseCol = mix(uDorsal, uBelly, bellyMix * (1.0 - uIsFin * 0.65));

        // Subtle scale/caustic shimmer on upper back
        float caust = smoothstep(0.50, 0.95, sin(vLocalPos.x * 26.0 + uTime * 3.4) * cos(vLocalPos.z * 22.0 - uTime * 2.2) * 0.5 + 0.5);
        vec3 lit = baseCol * (0.58 + 0.56 * ndl) + vec3(0.35, 0.92, 0.98) * caust * max(0.0, n.y) * 0.24;

        // Crisp subtle rim darken for readable silhouette in water
        float rim = 1.0 - clamp(abs(n.z) * 0.65 + abs(n.y) * 0.35, 0.0, 1.0);
        lit *= mix(1.0, 0.72, rim * 0.55);

        // Natural aquatic depth tint (deeper back-half of tank blends softly into turquoise water!)
        vec3 waterCol = vec3(0.08, 0.52, 0.62);
        float submerge = mix(0.16, 0.44, clamp(uDepth, 0.0, 1.0));
        vec3 finalCol = mix(lit, waterCol, submerge);

        float alpha = uIsFin > 0.5 ? 0.86 : 1.0;
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
    // Keep body & fins in the SAME transparent render bucket so renderOrder strictly sorts fish
    // ABOVE water caustics (14) & sand shadows (16), and cleanly BEHIND/IN FRONT OF corals (21)!
    transparent: true,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: !isFin,
  });
}

/**
 * Builds a genuine stylized 3D aquarium fish (THREE.Group) with:
 * - Sculpted 3D streamlined body shaded with underwater lighting & depth fog
 * - Articulated 3D tail fin pivot that wags smoothly in 3D
 * - Dorsal fin + animated left/right pectoral fins + crisp 3D eyes
 */
export function build3DAquariumFish(entry, sizeScale = 1.0) {
  const pal = extractFishPalette(entry);
  const root = new THREE.Group();
  const bodyMat = make3DFishShaderMaterial(pal.body, pal.belly, 0.3, false);
  const finMat = make3DFishShaderMaterial(pal.fin, pal.body, 0.3, true);
  const eyeDarkMat = new THREE.MeshBasicMaterial({ color: 0x111722, transparent: true, opacity: 1.0, depthTest: true, depthWrite: true });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1.0, depthTest: true, depthWrite: true });

  // 1. Streamlined 3D ellipsoid body (nose at +X, tail at -X)
  const bodyGeo = new THREE.SphereGeometry(0.10, 14, 10);
  bodyGeo.scale(1.65, 0.82, 0.52);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  root.add(bodyMesh);

  // 2. Sculpted 3D dorsal fin on upper ridge
  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(-0.08, 0.0);
  dorsalShape.quadraticCurveTo(-0.01, 0.085, 0.06, 0.03);
  dorsalShape.lineTo(0.04, 0.0);
  dorsalShape.closePath();
  const dorsalGeo = new THREE.ShapeGeometry(dorsalShape);
  const dorsalMesh = new THREE.Mesh(dorsalGeo, finMat);
  dorsalMesh.position.set(-0.01, 0.062, 0);
  root.add(dorsalMesh);

  // 3. Articulated forked 3D tail fin pivot at rear (-X)
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.145, 0, 0);
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0.0, 0.0);
  tailShape.lineTo(-0.115, 0.082);
  tailShape.quadraticCurveTo(-0.075, 0.0, -0.115, -0.082);
  tailShape.closePath();
  const tailGeo = new THREE.ShapeGeometry(tailShape);
  const tailMesh = new THREE.Mesh(tailGeo, finMat);
  tailPivot.add(tailMesh);
  root.add(tailPivot);

  // 4. Pair of 3D pectoral side fins that flutter gently
  const pecShape = new THREE.Shape();
  pecShape.moveTo(0, 0);
  pecShape.lineTo(-0.065, -0.036);
  pecShape.lineTo(-0.02, -0.055);
  pecShape.closePath();
  const pecGeo = new THREE.ShapeGeometry(pecShape);

  const leftFinPivot = new THREE.Group();
  leftFinPivot.position.set(0.035, -0.02, 0.046);
  const leftFin = new THREE.Mesh(pecGeo, finMat);
  leftFin.rotation.y = 0.55;
  leftFinPivot.add(leftFin);
  root.add(leftFinPivot);

  const rightFinPivot = new THREE.Group();
  rightFinPivot.position.set(0.035, -0.02, -0.046);
  const rightFin = new THREE.Mesh(pecGeo, finMat);
  rightFin.rotation.y = -0.55;
  rightFinPivot.add(rightFin);
  root.add(rightFinPivot);

  // 5. Crisp 3D eyes on both sides of the head (+X)
  const eyeGeo = new THREE.SphereGeometry(0.021, 8, 6);
  const glintGeo = new THREE.SphereGeometry(0.009, 6, 4);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeDarkMat);
    eye.position.set(0.105, 0.022, side * 0.036);
    root.add(eye);
    const glint = new THREE.Mesh(glintGeo, eyeWhiteMat);
    glint.position.set(0.115, 0.030, side * 0.046);
    root.add(glint);
  }

  root.scale.setScalar(sizeScale);
  return {
    root,
    tailPivot,
    leftFinPivot,
    rightFinPivot,
    materials: [bodyMat, finMat],
  };
}

export function makeAquariumShadowTexture() {
  return makeRadialGlowTexture([
    [0.0, 'rgba(5, 38, 48, 0.48)'],
    [0.55, 'rgba(8, 52, 64, 0.24)'],
    [1.0, 'rgba(10, 60, 72, 0.0)'],
  ], 48);
}

/**
 * Soft warm radial spotlight positions for each interactive station when the player walks within reach.
 * ZERO outlines, ZERO boxes — only gentle, cozy lighting!
 */
export const CABIN_PROXIMITY_GLOW_SPECS = {
  cabin_workbench:   { px: 874, py: 314, rx: 3.1, rz: 3.6, color: 0x8ad4ff, maxOpacity: 0.42 },
  cabin_bestiary:    { px: 875, py: 530, rx: 3.0, rz: 3.3, color: 0xffd27a, maxOpacity: 0.40 },
  cabin_rods:        { px: 132, py: 405, rx: 3.0, rz: 3.4, color: 0xffde88, maxOpacity: 0.42 },
  cabin_leaderboard: { px: 144, py: 248, rx: 2.6, rz: 3.6, color: 0xffd766, maxOpacity: 0.42 },
  cabin_chest:       { px: 516, py: 204, rx: 3.0, rz: 2.8, color: 0xffd46e, maxOpacity: 0.44 },
  cabin_aquarium:    { px: 784, py: 150, rx: 3.4, rz: 3.0, color: 0x7ef8f0, maxOpacity: 0.36 },
  cabin_tv:          { px: 308, py: 178, rx: 3.0, rz: 2.8, color: 0x9ef5b2, maxOpacity: 0.38 },
  cabin_clock:       { px: 518, py:  93, rx: 2.4, rz: 2.8, color: 0xffd67a, maxOpacity: 0.40 },
  cabin_exit:        { px: 512, py: 645, rx: 3.2, rz: 3.0, color: 0xffe2a8, maxOpacity: 0.34 },
};

function makeColumnWallLanternSprite() {
  // Strictly symmetric 20x32 forged-iron wall lantern centered cleanly on column pilasters!
  return makeCanvasPixelSprite(20, 32, (px) => {
    // Symmetric top wall mount plate & ring
    px(7, 1, 6, 3, '#1a1310');
    px(8, 2, 4, 1, '#584b44');
    px(9, 4, 2, 3, '#1a1310');
    // Stepped forged-iron roof cap
    px(5, 7, 10, 2, '#1a1310');
    px(6, 8, 8, 1, '#4b3f39');
    px(3, 9, 14, 3, '#1a1310');
    px(4, 10, 12, 1, '#61534a');
    // Warm amber glass chamber (10px wide, strictly symmetric x=5..14)
    px(4, 12, 12, 12, '#1a1310');
    px(5, 13, 10, 10, '#d97b24');
    px(6, 13, 8, 10, '#f7b944');
    px(7, 14, 6, 8, '#ffe682');
    px(8, 16, 4, 4, '#fffbe0'); // warm glowing flame core
    // Subtle symmetrical iron side stiles
    px(5, 12, 1, 12, '#2d221e');
    px(14, 12, 1, 12, '#2d221e');
    // Stepped forged-iron base & finial
    px(3, 24, 14, 3, '#1a1310');
    px(4, 25, 12, 1, '#574942');
    px(6, 27, 8, 2, '#1a1310');
    px(8, 29, 4, 2, '#1a1310');
  });
}

/**
 * Builds the complete Fisherman's Cabin Interior using cabin_room_master.png (1024x764)
 * upgraded with unified Riftwater Cove shaders:
 * - Living time-of-day / rain window shader + diagonal Golden Hour God Rays from the window
 * - Full-room interior lighting & atmosphere shader (day/dawn/sunset/night + warm lamp/aquarium/TV pools)
 * - Live aquarium water caustics + glass reflection + pixel-locked DoubleSide swimming fish & bubbles
 * - Subtle CRT scanline shimmer on the shifted TV console
 * - Two-tier interactive station highlights + floating pixel beacons for every active station
 */
export function buildCabinInteriorScene(worldBuilder, aquariumFishIds = []) {
  worldBuilder.clearWorld();
  worldBuilder.isInterior = true;
  worldBuilder.scene.background = new THREE.Color('#09080b');

  const cab = worldBuilder.catalog?.cabin || {};
  const masterRoom = cab.cabin_room_master || cab.cabin_room_bg;

  // =========================================================================
  // 1. MASTER 16/32-BIT CABIN ROOM ARTWORK
  // =========================================================================
  let masterBgTex = null;
  if (masterRoom) {
    masterBgTex = enforceSmooth16BitTexture(masterRoom.texture);
    const geo = new THREE.PlaneGeometry(CABIN_ROOM_W, CABIN_ROOM_D);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: masterBgTex,
      transparent: false,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.0, CABIN_ROOM_CENTER_Z);
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    worldBuilder.worldGroup.add(mesh);
  }

  // =========================================================================
  // 2. SOFT PROXIMITY LIGHTING (NO outlines, NO frames — gentle warm glow when walking close!)
  // =========================================================================
  worldBuilder.cabinProximityGlow = null;
  {
    const proxTex = makeRadialGlowTexture([
      [0.0, 'rgba(255, 250, 232, 0.72)'],
      [0.42, 'rgba(255, 232, 178, 0.34)'],
      [0.78, 'rgba(255, 206, 128, 0.09)'],
      [1.0, 'rgba(255, 190, 100, 0.0)'],
    ], 96);
    const pGeo = new THREE.PlaneGeometry(1, 1);
    pGeo.rotateX(-Math.PI / 2);
    const pMat = new THREE.MeshBasicMaterial({
      map: proxTex,
      color: new THREE.Color(0xffd98a),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const pMesh = new THREE.Mesh(pGeo, pMat);
    pMesh.position.set(0, 0.03, 0);
    pMesh.renderOrder = 8;
    pMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(pMesh);
    worldBuilder.cabinProximityGlow = {
      mesh: pMesh,
      mat: pMat,
      activeKey: null,
      opacity: 0.0,
      targetMax: 0.0,
    };
  }

  // =========================================================================
  // 3. LIVING WINDOW SHADER (Day / Dawn / Sunset / Night / Rain behind glass!)
  // =========================================================================
  {
    const winGeo = new THREE.PlaneGeometry(cabinPwToW(62), cabinPhToD(76));
    winGeo.rotateX(-Math.PI / 2);
    const winMat = new THREE.ShaderMaterial({
      uniforms: {
        uHour: { value: 9.5 },
        uTime: { value: 0.0 },
        uRain: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uHour;
        uniform float uTime;
        uniform float uRain;
        varying vec2 vUv;

        void main() {
          float h = mod(uHour, 24.0);
          float wDawn = smoothstep(4.5, 6.0, h) * (1.0 - smoothstep(6.8, 8.2, h));
          float wDay = smoothstep(6.8, 8.6, h) * (1.0 - smoothstep(16.2, 18.0, h));
          float wSunset = smoothstep(16.2, 18.4, h) * (1.0 - smoothstep(19.6, 21.2, h));
          float wNight = clamp(1.0 - (wDawn + wDay + wSunset), 0.0, 1.0);

          // Keep window mullion frame crisp by fading slightly at outer perimeter
          vec2 edge = min(vUv, 1.0 - vUv);
          float mask = smoothstep(0.0, 0.07, edge.x) * smoothstep(0.0, 0.07, edge.y);

          // Sky tint matched to outdoor time-of-day
          vec3 colDay = mix(vec3(0.68, 0.91, 1.0), vec3(1.0, 0.96, 0.80), 1.0 - vUv.y);
          vec3 colDawn = mix(vec3(0.58, 0.50, 0.82), vec3(1.0, 0.72, 0.56), 1.0 - vUv.y);
          vec3 colSunset = mix(vec3(0.62, 0.34, 0.56), vec3(1.0, 0.62, 0.28), 1.0 - vUv.y);
          vec3 colNight = mix(vec3(0.06, 0.12, 0.28), vec3(0.14, 0.24, 0.48), 1.0 - vUv.y);

          vec3 sky = colDay * wDay + colDawn * wDawn + colSunset * wSunset + colNight * wNight;
          sky = mix(sky, vec3(0.32, 0.44, 0.54), uRain * 0.65);

          // Twinkling stars at night
          if (wNight > 0.15 && uRain < 0.5) {
            vec2 g = floor(vUv * vec2(12.0, 14.0));
            float rnd = fract(sin(dot(g, vec2(127.1, 311.7))) * 43758.5453);
            if (rnd > 0.87) {
              float tw = 0.5 + 0.5 * sin(uTime * 3.5 + rnd * 25.0);
              sky += vec3(0.85, 0.92, 1.0) * tw * wNight * 0.75;
            }
          }

          // Animated rain streaks on glass when raining
          if (uRain > 0.1) {
            float streak = sin((vUv.x * 18.0 + vUv.y * 5.0) * 3.14159) * sin(vUv.y * 22.0 + uTime * 11.0);
            sky += vec3(0.45, 0.62, 0.78) * smoothstep(0.65, 0.95, streak) * uRain * 0.35;
          }

          // Don't obscure wooden muntin bars (3x3 panes)
          float bx = smoothstep(0.035, 0.065, abs(vUv.x - 0.34)) * smoothstep(0.035, 0.065, abs(vUv.x - 0.66));
          float by = smoothstep(0.035, 0.065, abs(vUv.y - 0.34)) * smoothstep(0.035, 0.065, abs(vUv.y - 0.66));
          float panes = mask * bx * by;

          // Subtle daylight lift / deep nocturnal glass darkening
          float alpha = mix(0.28, 0.76, clamp(wNight + wSunset * 0.55 + uRain * 0.4, 0.0, 1.0)) * panes;
          gl_FragColor = vec4(sky, alpha);
        }
      `,
      transparent: true,
      blending: THREE.NormalBlending,
      depthTest: false,
      depthWrite: false,
    });
    const winMesh = new THREE.Mesh(winGeo, winMat);
    winMesh.position.set(cabinPxToX(646.5), 0.03, cabinPyToZ(84, 0.03));
    winMesh.renderOrder = 12;
    winMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(winMesh);
    worldBuilder.cabinWindowShaderMat = winMat;
  }

  // =========================================================================
  // 4. RETRO TV CRT SCANLINE SHADER (at new shifted position x=284.5, y=158!)
  // =========================================================================
  {
    const tvGeo = new THREE.PlaneGeometry(cabinPwToW(27), cabinPhToD(20));
    tvGeo.rotateX(-Math.PI / 2);
    const tvMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0.0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float scan = 0.5 + 0.5 * sin(vUv.y * 42.0 - uTime * 9.0);
          float bar = exp(-pow(fract(vUv.y - uTime * 0.28) - 0.5, 2.0) * 38.0);
          float flicker = 0.85 + 0.15 * sin(uTime * 19.0) * cos(uTime * 7.3);
          vec2 e = min(vUv, 1.0 - vUv);
          float m = smoothstep(0.0, 0.12, e.x) * smoothstep(0.0, 0.12, e.y);
          vec3 col = vec3(0.42, 1.0, 0.56);
          float a = (0.10 + scan * 0.06 + bar * 0.16) * flicker * m;
          // AdditiveBlending with premultipliedAlpha=false already multiplies RGB by alpha!
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const tvMesh = new THREE.Mesh(tvGeo, tvMat);
    tvMesh.position.set(cabinPxToX(284.5), 0.035, cabinPyToZ(158, 0.035));
    tvMesh.renderOrder = 12;
    tvMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(tvMesh);
    worldBuilder.cabinTvShaderMat = tvMat;
  }

  // =========================================================================
  // 5. LIVE AQUARIUM: WATER CAUSTICS + PIXEL-LOCKED SWIMMERS + GLASS SHEEN
  // =========================================================================
  // 5A. Underwater caustics & shimmering water surface (strictly inside px=732..837, py=96..163)
  {
    const aqGeo = new THREE.PlaneGeometry(cabinPwToW(105), cabinPhToD(67));
    aqGeo.rotateX(-Math.PI / 2);
    const aqWaterMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0.0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 e = min(vUv, 1.0 - vUv);
          float mask = smoothstep(0.0, 0.05, e.x) * smoothstep(0.0, 0.06, e.y);

          // Gentle underwater caustic waves across the tank
          float w1 = sin(vUv.x * 16.0 + uTime * 1.9 + sin(vUv.y * 8.0 - uTime * 1.2));
          float w2 = cos((vUv.x * 11.0 - vUv.y * 10.0) - uTime * 1.45);
          float caust = smoothstep(0.32, 0.92, (w1 + w2) * 0.25 + 0.5);

          // Shimmering top water surface band (vUv.y ~ 0.72..0.96 -> top glass & meniscus)
          float topBand = smoothstep(0.68, 0.80, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
          float ripple = smoothstep(0.45, 0.90, sin(vUv.x * 22.0 - uTime * 2.6 + vUv.y * 6.0) * 0.5 + 0.5);

          // Soft light shafts descending from top lamp of tank
          float shaft = (0.5 + 0.5 * sin(vUv.x * 9.5 + uTime * 0.6)) * smoothstep(0.08, 0.85, vUv.y);

          vec3 col = mix(vec3(0.30, 0.94, 0.96), vec3(0.76, 1.0, 0.98), topBand);
          float alpha = (caust * 0.12 + topBand * ripple * 0.18 + shaft * 0.07) * mask;
          // AdditiveBlending with premultipliedAlpha=false already multiplies RGB by alpha!
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const aqWaterMesh = new THREE.Mesh(aqGeo, aqWaterMat);
    aqWaterMesh.position.set(cabinPxToX(784.5), 0.04, cabinPyToZ(129.5, 0.04));
    aqWaterMesh.renderOrder = 14;
    aqWaterMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(aqWaterMesh);
    worldBuilder.cabinAquariumWaterMat = aqWaterMat;
  }

  // 5B. Live pixel-locked underwater swimmers (back lane renderOrder 18-20, front lane 22-24) + sand shadows (16) + bubbles (25-26)
  worldBuilder.cabinAquariumGroup = new THREE.Group();
  worldBuilder.worldGroup.add(worldBuilder.cabinAquariumGroup);
  worldBuilder.refreshCabinAquarium(aquariumFishIds);

  // 5B-mid. Foreground coral & kelp layer (renderOrder=21) so deep-lane fish genuinely swim BEHIND the corals!
  if (cab.cabin_aquarium_fg_plants?.texture) {
    const fgPlantTex = enforcePixelTexture(cab.cabin_aquarium_fg_plants.texture);
    const fgGeo = new THREE.PlaneGeometry(cabinPwToW(105), cabinPhToD(67));
    fgGeo.rotateX(-Math.PI / 2);
    const fgMat = new THREE.MeshBasicMaterial({
      map: fgPlantTex,
      transparent: true,
      alphaTest: 0.15,
      depthTest: false,
      depthWrite: false,
    });
    const fgMesh = new THREE.Mesh(fgGeo, fgMat);
    fgMesh.position.set(cabinPxToX(784.5), 0.068, cabinPyToZ(129.5, 0.068));
    fgMesh.renderOrder = 21;
    fgMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(fgMesh);
  }

  // 5C. Front Water Volume + Inner Glass Frame Shadow + Specular Glass Sheen ABOVE ALL SWIMMERS!
  //     Uses NormalBlending so translucent turquoise water & inner frame shadow genuinely sit IN FRONT of every fish!
  {
    const glGeo = new THREE.PlaneGeometry(cabinPwToW(105), cabinPhToD(67));
    glGeo.rotateX(-Math.PI / 2);
    const glMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0.0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          // Only cover the front glass window (vUv.y < 0.72 -> below the top bevel bar) + gentle top water surface
          float frontWindow = 1.0 - smoothstep(0.68, 0.74, vUv.y);

          // 1. Translucent turquoise front-water glass film sitting IN FRONT of the fish
          float depthGrad = mix(0.24, 0.13, smoothstep(0.05, 0.68, vUv.y));
          vec3 waterFilm = mix(vec3(0.06, 0.42, 0.52), vec3(0.26, 0.84, 0.90), smoothstep(0.0, 0.72, vUv.y));
          float filmA = depthGrad * frontWindow;

          // 2. Inner glass frame shadow around left/right/bottom/top edges of the front pane
          //    (Makes fish look deeply recessed behind the dark iron frame when swimming near walls!)
          float edgeL = smoothstep(0.075, 0.0, vUv.x);
          float edgeR = smoothstep(0.925, 1.0, vUv.x);
          float edgeB = smoothstep(0.11, 0.0, vUv.y);
          float edgeTopBar = smoothstep(0.07, 0.0, abs(vUv.y - 0.70)) * frontWindow;
          float innerShade = clamp(edgeL * 0.45 + edgeR * 0.45 + edgeB * 0.35 + edgeTopBar * 0.38, 0.0, 0.62);

          // 3. Crisp animated glass diagonal reflection streaks ON THE FRONT GLASS above fish!
          float d1 = abs((vUv.x * 0.82 + vUv.y * 0.58) - 0.46);
          float d2 = abs((vUv.x * 0.82 + vUv.y * 0.58) - 0.57);
          float d3 = abs((vUv.x * 0.82 + vUv.y * 0.58) - 0.88);
          float sheen = (smoothstep(0.045, 0.012, d1) * 0.22 + smoothstep(0.022, 0.006, d2) * 0.15 + smoothstep(0.032, 0.010, d3) * 0.11) * frontWindow;
          // Bright rim specular along top meniscus line (vUv.y ~ 0.66..0.72)
          float meniscus = smoothstep(0.035, 0.005, abs(vUv.y - 0.69)) * (0.14 + 0.06 * sin(vUv.x * 18.0 + uTime * 2.2));

          // Combine translucent water + inner frame shadow + bright glass sheen cleanly in NormalBlending
          vec3 baseCol = mix(waterFilm, vec3(0.02, 0.14, 0.18), clamp(innerShade / max(filmA + innerShade, 0.001), 0.0, 0.85));
          float baseA = clamp(filmA + innerShade * 0.55, 0.0, 0.68);
          float specA = clamp(sheen + meniscus, 0.0, 0.38);
          vec3 finalCol = mix(baseCol, vec3(0.86, 0.99, 1.0), clamp(specA / max(baseA + specA, 0.001), 0.0, 1.0));
          float finalA = clamp(baseA + specA * 0.72, 0.0, 0.72);

          gl_FragColor = vec4(finalCol, finalA);
        }
      `,
      transparent: true,
      blending: THREE.NormalBlending,
      depthTest: false,
      depthWrite: false,
    });
    const glMesh = new THREE.Mesh(glGeo, glMat);
    glMesh.position.set(cabinPxToX(784.5), 0.08, cabinPyToZ(129.5, 0.08));
    glMesh.renderOrder = 28;
    glMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(glMesh);
    worldBuilder.cabinAquariumGlassMat = glMat;
  }

  // =========================================================================
  // 6. COZY WALL LANTERNS (2 on central pilasters + 1 on left wall) & GLOW POOLS
  // =========================================================================
  const addGlowPool = (px, py, radiusX, radiusZ, stops, baseOpacity, renderOrder = 30) => {
    const tex = makeRadialGlowTexture(stops, 96);
    const gGeo = new THREE.PlaneGeometry(radiusX, radiusZ);
    gGeo.rotateX(-Math.PI / 2);
    const gMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: baseOpacity,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const gMesh = new THREE.Mesh(gGeo, gMat);
    gMesh.position.set(cabinPxToX(px), 0.09, cabinPyToZ(py, 0.09));
    gMesh.renderOrder = renderOrder;
    gMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(gMesh);
    return gMat;
  };

  // Mount 3 perfectly aligned, symmetric wrought-iron lanterns centered on all 3 wall pilasters (all at py=90!):
  //   1) Left corner pilaster   (px=85,  py=90) - illuminates trophy shelf, rod rack & left side
  //   2) Left-center pilaster   (px=444, py=90) - illuminates TV, chest, clock & center rug
  //   3) Right-center pilaster  (px=586, py=90) - symmetric pair, illuminates center-right & window area
  const colLanternSpr = makeColumnWallLanternSprite();
  worldBuilder.cabinLanternGlows = [];

  const mountWallLantern = (spr, px, py, pw, ph, glowRadius, phase) => {
    // Symmetric soft drop shadow centered directly behind the lantern on the pilaster
    const shGeo = new THREE.PlaneGeometry(cabinPwToW(pw * 1.10), cabinPhToD(ph * 0.90));
    shGeo.rotateX(-Math.PI / 2);
    const shTex = makeRadialGlowTexture([
      [0.0, 'rgba(12, 8, 6, 0.38)'],
      [0.65, 'rgba(12, 8, 6, 0.14)'],
      [1.0, 'rgba(12, 8, 6, 0.0)'],
    ], 48);
    const shMat = new THREE.MeshBasicMaterial({
      map: shTex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const shMesh = new THREE.Mesh(shGeo, shMat);
    shMesh.position.set(cabinPxToX(px), 0.075, cabinPyToZ(py + 3, 0.075));
    shMesh.renderOrder = 25;
    shMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(shMesh);

    // Crisp symmetric pixel-art lantern body
    const lGeo = new THREE.PlaneGeometry(cabinPwToW(pw), cabinPhToD(ph));
    lGeo.rotateX(-Math.PI / 2);
    const lMat = new THREE.MeshBasicMaterial({
      map: spr.texture,
      transparent: true,
      alphaTest: 0.25,
      depthTest: false,
      depthWrite: false,
    });
    const lMesh = new THREE.Mesh(lGeo, lMat);
    lMesh.position.set(cabinPxToX(px), 0.082, cabinPyToZ(py, 0.082));
    lMesh.renderOrder = 27;
    lMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(lMesh);

    // Tight bright flame core halo + wide warm golden spill onto walls and floor
    // Rendered ABOVE atmosphereMat (415) so night darkening never dulls warm lantern halos!
    const coreMat = addGlowPool(
      px, py + 2, 1.35, 1.45,
      [
        [0.0, 'rgba(255, 246, 188, 0.65)'],
        [0.45, 'rgba(255, 198, 86, 0.26)'],
        [1.0, 'rgba(255, 150, 40, 0.0)'],
      ],
      0.52,
      422
    );
    const spillMat = addGlowPool(
      px, py + 24, glowRadius, glowRadius * 1.05,
      [
        [0.0, 'rgba(255, 210, 112, 0.28)'],
        [0.45, 'rgba(255, 166, 62, 0.12)'],
        [1.0, 'rgba(255, 128, 32, 0.0)'],
      ],
      0.42,
      420
    );
    worldBuilder.cabinLanternGlows.push({ coreMat, spillMat, phase });
  };

  mountWallLantern(colLanternSpr,  85, 90, 20, 32, 5.6, 0.0);
  mountWallLantern(colLanternSpr, 444, 90, 20, 32, 5.4, 2.1);
  mountWallLantern(colLanternSpr, 586, 90, 20, 32, 5.2, 4.2);

  // Warm flickering oil lamp glow on Bestiary Desk (px=895, py=472)
  worldBuilder.cabinFireGlowMat = addGlowPool(
    895, 472, 3.8, 4.0,
    [
      [0.0, 'rgba(255, 224, 130, 0.48)'],
      [0.35, 'rgba(255, 174, 68, 0.20)'],
      [0.75, 'rgba(255, 130, 36, 0.05)'],
      [1.0, 'rgba(255, 110, 20, 0.0)'],
    ],
    0.62,
    420
  );

  // Soft aquamarine light spill from the Aquarium onto nearby floorboards & wall
  worldBuilder.cabinAquariumGlowMat = addGlowPool(
    785, 152, 3.8, 3.4,
    [
      [0.0, 'rgba(110, 248, 240, 0.30)'],
      [0.45, 'rgba(56, 208, 224, 0.12)'],
      [1.0, 'rgba(32, 160, 192, 0.0)'],
    ],
    0.50,
    421
  );

  // Subtle green-amber phosphor spill from the shifted TV screen
  worldBuilder.cabinTvGlowMat = addGlowPool(
    285, 162, 2.2, 2.2,
    [
      [0.0, 'rgba(130, 255, 156, 0.28)'],
      [0.48, 'rgba(72, 210, 118, 0.10)'],
      [1.0, 'rgba(40, 160, 90, 0.0)'],
    ],
    0.40,
    421
  );

  // =========================================================================
  // 7. UNIFIED RIFTWATER COVE POST-LIGHTING SHADERS FOR CABIN INTERIOR
  //    (Bright cozy lantern-lit nights + Golden Hour Grade + Window God Rays + Vignette)
  // =========================================================================
  const atmoGeo = new THREE.PlaneGeometry(CABIN_ROOM_W + 6, CABIN_ROOM_D + 6);
  atmoGeo.rotateX(-Math.PI / 2);
  worldBuilder.atmosphereMat = new THREE.ShaderMaterial({
    uniforms: {
      uHour: { value: 9.5 },
      uTime: { value: 0.0 },
      uRain: { value: 0.0 },
      uIsInterior: { value: 1.0 },
      uLampPos: { value: new THREE.Vector2(cabinPxToX(895), cabinPyToZ(472)) },
      uLantern1Pos: { value: new THREE.Vector2(cabinPxToX(444), cabinPyToZ(108)) },
      uLantern2Pos: { value: new THREE.Vector2(cabinPxToX(586), cabinPyToZ(108)) },
      uLantern3Pos: { value: new THREE.Vector2(cabinPxToX(85), cabinPyToZ(108)) },
      uAquariumPos: { value: new THREE.Vector2(cabinPxToX(785), cabinPyToZ(150)) },
      uTvPos: { value: new THREE.Vector2(cabinPxToX(285), cabinPyToZ(165)) },
      uWindowPos: { value: new THREE.Vector2(cabinPxToX(646), cabinPyToZ(115)) },
      uPlayerPos: { value: new THREE.Vector2(0.0, 2.0) },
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
      uniform vec2 uLampPos;
      uniform vec2 uLantern1Pos;
      uniform vec2 uLantern2Pos;
      uniform vec2 uLantern3Pos;
      uniform vec2 uAquariumPos;
      uniform vec2 uTvPos;
      uniform vec2 uWindowPos;
      uniform vec2 uPlayerPos;
      varying vec3 vWorldPos;

      float lightFalloff(vec2 p, vec2 center, float radius) {
        float d = length(p - center) / max(radius, 0.001);
        float raw = clamp(1.0 - d * d, 0.0, 1.0);
        return raw * raw;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float h = mod(uHour, 24.0);
        float wDawn = smoothstep(4.5, 6.0, h) * (1.0 - smoothstep(6.8, 8.2, h));
        float wDay = smoothstep(6.8, 8.6, h) * (1.0 - smoothstep(16.2, 18.0, h));
        float wSunset = smoothstep(16.2, 18.4, h) * (1.0 - smoothstep(19.6, 21.2, h));
        float wNight = clamp(1.0 - (wDawn + wDay + wSunset), 0.0, 1.0);

        // Bright, cozy, lantern-warm interior ambient even at night!
        vec3 colDay = vec3(1.04, 1.00, 0.93);
        vec3 colDawn = vec3(0.98, 0.91, 0.89);
        vec3 colSunset = vec3(1.06, 0.89, 0.74);
        vec3 colNight = vec3(0.70, 0.68, 0.76);
        vec3 ambient = colDay * wDay + colDawn * wDawn + colSunset * wSunset + colNight * wNight;

        // Gentle cozy rain cooling (never darkens the cabin!)
        ambient = mix(ambient, ambient * vec3(0.94, 0.96, 1.00), uRain * 0.35);

        // Very soft radial room depth (keeps corners readable!)
        float roomDist = length((p - vec2(0.0, 0.4)) * vec2(0.105, 0.125));
        float cornerShade = clamp(1.0 - roomDist * roomDist * 0.14, 0.86, 1.0);
        ambient *= cornerShade;

        // Warm localized light pools from all 3 wall lanterns + desk lamp + aquarium + TV
        float darkWeight = clamp(wNight + wSunset * 0.60 + wDawn * 0.40 + uRain * 0.22, 0.0, 1.0);
        float lampFlicker = 1.0 + sin(uTime * 6.2) * 0.025 + cos(uTime * 11.4) * 0.015;
        float l1Flick = 1.0 + sin(uTime * 5.4 + 0.7) * 0.025;
        float l2Flick = 1.0 + sin(uTime * 5.8 + 2.3) * 0.025;
        float l3Flick = 1.0 + sin(uTime * 5.1 + 4.1) * 0.025;

        float fLamp = lightFalloff(p, uLampPos, 6.2 * lampFlicker) * mix(0.28, 1.0, darkWeight);
        float fLan1 = lightFalloff(p, uLantern1Pos, 7.2 * l1Flick) * mix(0.25, 1.0, darkWeight);
        float fLan2 = lightFalloff(p, uLantern2Pos, 7.0 * l2Flick) * mix(0.25, 1.0, darkWeight);
        float fLan3 = lightFalloff(p, uLantern3Pos, 7.4 * l3Flick) * mix(0.28, 1.0, darkWeight);
        float fWarmTotal = clamp(fLamp + fLan1 + fLan2 + fLan3, 0.0, 1.0);

        float fAq = lightFalloff(p, uAquariumPos, 4.6) * mix(0.20, 0.85, darkWeight);
        float fTv = lightFalloff(p, uTvPos, 3.2) * mix(0.14, 0.65, darkWeight);
        float fWin = lightFalloff(p, uWindowPos, 5.8) * mix(0.28, 0.60, wDay + wSunset * 0.8);
        float fPlayer = lightFalloff(p, uPlayerPos, 3.2) * wNight * 0.45;

        ambient = mix(ambient, max(ambient, vec3(1.14, 0.99, 0.76)), clamp(fWarmTotal * 0.92, 0.0, 0.96));
        ambient = mix(ambient, max(ambient, vec3(0.80, 1.06, 1.08)), clamp(fAq * 0.68, 0.0, 0.78));
        ambient = mix(ambient, max(ambient, vec3(0.86, 1.05, 0.88)), clamp(fTv * 0.55, 0.0, 0.65));
        ambient = mix(ambient, max(ambient, mix(vec3(1.10, 1.04, 0.90), vec3(0.84, 0.90, 1.06), wNight)), clamp(fWin * 0.50, 0.0, 0.60));
        ambient = mix(ambient, max(ambient, vec3(0.96, 0.96, 0.98)), clamp(fPlayer, 0.0, 0.45));

        gl_FragColor = vec4(clamp(ambient, 0.58, 1.18), 1.0);
      }
    `,
    transparent: true,
    blending: THREE.MultiplyBlending,
    premultipliedAlpha: false,
    depthTest: false,
    depthWrite: false,
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, worldBuilder.atmosphereMat);
  atmoMesh.position.set(0, 2.9, CABIN_ROOM_CENTER_Z);
  atmoMesh.renderOrder = 415;
  atmoMesh.frustumCulled = false;
  worldBuilder.worldGroup.add(atmoMesh);

  // Screen-space shared quad for Color Grade, God Rays, and Vignette
  const screenQuadGeo = new THREE.PlaneGeometry(2, 2);
  const screenQuadVert = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  // 7A. Cozy Warm Interior Color Grading (ties cabin warmth visually to outdoor Riftwater Cove)
  worldBuilder.colorGradeMat = new THREE.ShaderMaterial({
    uniforms: {
      uHour: { value: 9.5 },
      uRain: { value: 0.0 },
      uIsInterior: { value: 1.0 },
    },
    vertexShader: screenQuadVert,
    fragmentShader: /* glsl */ `
      uniform float uHour;
      uniform float uRain;
      varying vec2 vUv;
      void main() {
        float h = mod(uHour, 24.0);
        float wSunset = smoothstep(16.0, 18.2, h) * (1.0 - smoothstep(19.6, 21.2, h));
        float wNight = 1.0 - smoothstep(4.8, 6.2, h) * (1.0 - smoothstep(19.6, 21.2, h));
        // Subtle warm golden lift from upper-center window & top-left sun, cool cozy tone at bottom edges
        float topWarm = smoothstep(0.25, 0.95, vUv.y);
        vec3 warmCol = mix(vec3(1.0, 0.80, 0.44), vec3(1.0, 0.62, 0.30), wSunset);
        vec3 nightCol = vec3(0.14, 0.24, 0.46);
        vec3 col = mix(warmCol, nightCol, clamp(wNight * 0.8 + uRain * 0.35, 0.0, 0.85));
        float alpha = mix(0.055, 0.075, wSunset) * (0.45 + 0.55 * topWarm);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthTest: false,
    depthWrite: false,
  });
  const cgMesh = new THREE.Mesh(screenQuadGeo, worldBuilder.colorGradeMat);
  cgMesh.renderOrder = 418;
  cgMesh.frustumCulled = false;
  worldBuilder.worldGroup.add(cgMesh);

  // 7B. Window Diagonal Sunbeams / Moonlight Shafts (World-anchored so rays stay locked to the window!)
  const rayGeo = new THREE.PlaneGeometry(CABIN_ROOM_W, CABIN_ROOM_D);
  rayGeo.rotateX(-Math.PI / 2);
  worldBuilder.sunbeamShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uHour: { value: 9.5 },
      uTime: { value: 0.0 },
      uRain: { value: 0.0 },
      uIsInterior: { value: 1.0 },
      uAspect: { value: 16.0 / 9.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uHour;
      uniform float uTime;
      uniform float uRain;
      varying vec2 vUv;

      void main() {
        float h = mod(uHour, 24.0);
        float wDawn = smoothstep(4.8, 6.2, h) * (1.0 - smoothstep(7.0, 8.4, h));
        float wDay = smoothstep(7.0, 8.8, h) * (1.0 - smoothstep(16.0, 17.8, h));
        float wSunset = smoothstep(16.0, 18.2, h) * (1.0 - smoothstep(19.6, 21.0, h));
        float wNight = clamp(1.0 - (wDawn + wDay + wSunset), 0.0, 1.0);
        float clearSky = 1.0 - uRain * 0.78;

        // Convert plane UV so (0, 0) is top-left of room, (1, 1) is bottom-right
        vec2 p = vec2(vUv.x, 1.0 - vUv.y);

        // 1) Main shafts pouring diagonally down-left from the Cabin Window (center ~ (0.631, 0.11))
        vec2 wp = p - vec2(0.631, 0.105);
        // Ray falls down-left (~34 deg from vertical) toward center carpet
        vec2 wDir = normalize(vec2(-0.52, 0.85));
        vec2 wNrm = vec2(0.85, 0.52);
        float wAlong = dot(wp, wDir);
        float wAcross = dot(wp, wNrm);

        float b1 = 0.84 + 0.16 * sin(uTime * 0.55);
        float b2 = 0.82 + 0.18 * sin(uTime * 0.42 + 1.9);
        float b3 = 0.85 + 0.15 * sin(uTime * 0.48 + 3.6);

        float s1 = exp(-pow((wAcross + 0.022) / 0.028, 2.0)) * 0.90 * b1;
        float s2 = exp(-pow((wAcross - 0.004) / 0.032, 2.0)) * 1.00 * b2;
        float s3 = exp(-pow((wAcross - 0.030) / 0.026, 2.0)) * 0.80 * b3;
        float wFade = smoothstep(-0.01, 0.05, wAlong) * (1.0 - smoothstep(0.24, 0.54, wAlong));
        float windowRays = clamp(s1 + s2 + s3, 0.0, 1.25) * wFade;

        // 2) Subtle upper-left skylight shaft matching the painted top-left ceiling glow (~(0.18, 0.04))
        vec2 lp = p - vec2(0.18, 0.04);
        vec2 lDir = normalize(vec2(0.55, 0.83));
        vec2 lNrm = vec2(-0.83, 0.55);
        float lAlong = dot(lp, lDir);
        float lAcross = dot(lp, lNrm);
        float lFade = smoothstep(-0.01, 0.06, lAlong) * (1.0 - smoothstep(0.18, 0.42, lAlong));
        float leftRay = exp(-pow(lAcross / 0.055, 2.0)) * lFade * 0.55 * b2;

        float dayVis = (wDay + wSunset * 0.95 + wDawn * 0.72) * clearSky;
        float moonVis = wNight * clearSky * 0.50;

        vec3 dayCol = mix(vec3(1.0, 0.94, 0.74), vec3(1.0, 0.76, 0.44), wSunset * 0.75);
        vec3 moonCol = vec3(0.68, 0.84, 1.0);

        vec3 col = dayCol * (windowRays + leftRay) * dayVis * 0.16 + moonCol * windowRays * moonVis * 0.13;
        gl_FragColor = vec4(clamp(col, 0.0, 0.24), 1.0);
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
  const rayMesh = new THREE.Mesh(rayGeo, worldBuilder.sunbeamShaderMat);
  rayMesh.position.set(0, 0.25, CABIN_ROOM_CENTER_Z + 0.25 * CAM_Z_PER_Y);
  rayMesh.renderOrder = 425;
  rayMesh.frustumCulled = false;
  worldBuilder.worldGroup.add(rayMesh);

  // 7C. Soft Screen-Space Corner Vignette
  worldBuilder.vignetteMat = new THREE.ShaderMaterial({
    uniforms: { uIsInterior: { value: 1.0 } },
    vertexShader: screenQuadVert,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vec2 d = (vUv - 0.5) * 2.0;
        float dist = length(d * vec2(0.95, 1.02));
        float edge = smoothstep(0.62, 1.42, dist);
        float alpha = edge * edge * 0.24;
        gl_FragColor = vec4(0.03, 0.05, 0.09, alpha);
      }
    `,
    transparent: true,
    blending: THREE.NormalBlending,
    depthTest: false,
    depthWrite: false,
  });
  const vigMesh = new THREE.Mesh(screenQuadGeo, worldBuilder.vignetteMat);
  vigMesh.renderOrder = 465;
  vigMesh.frustumCulled = false;
  worldBuilder.worldGroup.add(vigMesh);

  // =========================================================================
  // 8. EXACT FURNITURE COLLIDERS MATCHING cabin_room_master.png (TV shifted +51px right!)
  // =========================================================================
  const addBox = (minX, maxX, minZ, maxZ) => {
    worldBuilder.colliders.push({ minX, maxX, minZ, maxZ });
  };
  // TV + Radio + Fern console (shifted +51px right -> cleanly centered between Trophy Shelf & Column)
  addBox(-4.84, -2.45, -4.30, -2.85);
  // Center Chest on Stone Pedestal (top-center)
  addBox(-0.85,  1.00, -4.20, -2.50);
  // Aquarium tank (top-right)
  addBox( 3.35,  5.55, -4.50, -2.85);
  // Trophy Shelf (upper-left wall)
  addBox(-6.65, -4.95, -3.20, -0.60);
  // Wall-Mounted Angled Rod Rack (~80 deg, mid-left wall) + Compact Tackle Cluster tucked beneath
  addBox(-6.65, -4.95, -0.45,  2.30);
  addBox(-6.65, -3.85,  2.30,  4.45);
  // Corner Rod Bucket + Two Barrels (bottom-left)
  addBox(-7.10, -5.85,  4.65,  6.50);
  addBox(-5.15, -2.90,  4.70,  6.50);
  // Blueprint Workbench (upper-right wall)
  addBox( 4.65,  6.80, -2.25,  0.50);
  // Bestiary Study Desk + Chair (lower-right wall)
  addBox( 4.30,  6.80,  2.55,  5.10);
}
