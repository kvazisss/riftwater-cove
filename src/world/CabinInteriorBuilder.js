import * as THREE from 'three';
import { quantizeSpriteToPPU } from '../gfx/SpriteAtlasSlicer.js';

const CAM_SIN_PITCH = 24.0 / Math.hypot(24.0, 20.0);
const CABIN_PPU = 36;

/**
 * Enforces crisp pixel-art texture settings:
 * THREE.NearestFilter, generateMipmaps = false, THREE.SRGBColorSpace.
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
  return { canvas: c, texture, width, height };
}

/**
 * True 3/4 Top-Down Horizontal Double Bed (pillows flush against left wall,
 * teal-and-ochre plaid blanket extending right, proper bottom wooden legs, zero 90° rotation skew!).
 */
function buildHorizontalBedSprite() {
  return makeCanvasPixelSprite(68, 48, (px) => {
    // Dark 1px outer frame silhouette
    px(1, 3, 66, 42, '#24130b');
    // Left headboard post & tall wooden headboard against left wall
    px(2, 2, 7, 44, '#24130b');
    px(3, 3, 5, 42, '#6e3f22');
    px(3, 3, 5, 4, '#9a613a');
    px(3, 41, 5, 4, '#472613');
    // Right footboard post & legs
    px(59, 4, 7, 42, '#24130b');
    px(60, 5, 5, 40, '#6e3f22');
    px(60, 5, 5, 4, '#9a613a');
    px(60, 40, 5, 5, '#472613');
    // Top & bottom wooden side rails
    px(9, 4, 50, 3, '#5c341c');
    px(9, 36, 50, 5, '#6e3f22');
    px(9, 41, 50, 2, '#3d2010');
    // Mattress & cream sheet base
    px(9, 7, 50, 29, '#eadbc0');
    // Two stacked cream pillows on the left side against headboard
    px(10, 8, 12, 13, '#593d2b');
    px(11, 9, 10, 11, '#f7eed9');
    px(12, 10, 8, 4, '#ffffff');
    px(13, 14, 6, 1, '#d8c5a3');

    px(10, 22, 12, 13, '#593d2b');
    px(11, 23, 10, 11, '#f7eed9');
    px(12, 24, 8, 4, '#ffffff');
    px(13, 28, 6, 1, '#d8c5a3');

    // Folded sheet edge
    px(22, 7, 3, 29, '#d8c4a0');
    // Teal & ochre plaid blanket extending horizontally to the right
    px(25, 7, 34, 29, '#2b6f78');
    // Plaid horizontal stripes
    for (let y = 10; y <= 32; y += 6) {
      px(25, y, 34, 2, '#1f535c');
      px(25, y + 2, 34, 1, '#c49d52');
    }
    // Plaid vertical stripes
    for (let x = 29; x <= 55; x += 7) {
      px(x, 7, 2, 29, '#398892');
      px(x + 2, 7, 1, 29, '#b38d47');
    }
    // Cozy folded throw corner with fringe
    px(25, 11, 14, 15, '#3b8c94');
    px(25, 11, 14, 2, '#57a8ad');
    px(38, 11, 2, 15, '#1d4950');
    for (let fy = 12; fy < 25; fy += 2) {
      px(39, fy, 2, 1, '#d8b674');
    }
  });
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

/**
 * Builds the complete, strict-grid, zero-skew Fisherman's Cabin Interior in Three.js.
 */
export function buildCabinInteriorScene(worldBuilder, aquariumFishIds = []) {
  worldBuilder.clearWorld();
  worldBuilder.isInterior = true;
  worldBuilder.scene.background = new THREE.Color('#0c080d');

  const cab = worldBuilder.catalog?.cabin || {};
  const ex = worldBuilder.catalog?.extra || {};

  // Helper: snap crisp pixel sprite on strict unified 36 px/unit grid (zero mixels, zero blur, rotation = 0, alphaTest = 0.5)
  const placeCrispProp = (spr, heightWorld, x, z, opts = {}) => {
    if (!spr) return null;
    const qSpr = quantizeSpriteToPPU(spr, heightWorld, CABIN_PPU);
    enforcePixelTexture(qSpr.texture);
    const {
      castShadow = true,
      shadowScale = 0.82,
      tint = '#ffffff',
      flipX = false,
      customRenderOrder = null,
      collider = null,
    } = opts;

    const aspect = qSpr.width / Math.max(1, qSpr.height);
    const widthWorld = heightWorld * aspect;

    const group = new THREE.Group();
    group.position.set(x, 0.30, z);

    if (castShadow) {
      const shGeo = new THREE.PlaneGeometry(widthWorld * shadowScale, Math.max(0.35, heightWorld * 0.24));
      shGeo.rotateX(-Math.PI / 2);
      const shMat = new THREE.MeshBasicMaterial({
        color: 0x160c07,
        transparent: true,
        opacity: 0.30,
        depthTest: false,
        depthWrite: false,
      });
      const sh = new THREE.Mesh(shGeo, shMat);
      sh.position.set(0, 0.01, 0.08);
      sh.renderOrder = 32;
      sh.frustumCulled = false;
      group.add(sh);
    }

    const mat = new THREE.SpriteMaterial({
      map: qSpr.texture,
      color: new THREE.Color(tint),
      transparent: true,
      alphaTest: 0.5,
      rotation: 0,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.center.set(0.5, 0.02); // strict foot-pivot anchor
    sprite.scale.set(flipX ? -widthWorld : widthWorld, heightWorld, 1);
    sprite.renderOrder =
      customRenderOrder !== null
        ? customRenderOrder
        : 100 + Math.round((z + 20) * 10);
    sprite.frustumCulled = false;
    group.add(sprite);

    worldBuilder.worldGroup.add(group);

    if (collider) {
      worldBuilder.colliders.push({
        minX: x - collider.rx,
        maxX: x + collider.rx,
        minZ: z - collider.rz,
        maxZ: z + collider.rz,
      });
    }
    return { group, sprite, mat };
  };

  // =========================================================================
  // 1. BASE 14x10 WOODEN CABIN ROOM (Quantized to unified 36 PPU, NearestFilter, zero mipmaps)
  // =========================================================================
  if (cab.cabin_room_bg) {
    const roomW = 24.4;
    const aspect = cab.cabin_room_bg.width / Math.max(1, cab.cabin_room_bg.height);
    const roomScreenH = roomW / aspect;
    const roomD = roomScreenH / CAM_SIN_PITCH;
    const qBg = quantizeSpriteToPPU(cab.cabin_room_bg, roomScreenH, CABIN_PPU);
    const bgTex = enforcePixelTexture(qBg.texture);
    const geo = new THREE.PlaneGeometry(roomW, roomD);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: bgTex,
      transparent: false,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.0, 0.55);
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    worldBuilder.worldGroup.add(mesh);
  }

  // 2. WOVEN HARBOR FLOOR RUG (Crisp unified 32 PPU woven rug matching floorboards & furniture!)
  {
    const rc = document.createElement('canvas');
    rc.width = 112;
    rc.height = 84;
    const rctx = rc.getContext('2d');
    rctx.imageSmoothingEnabled = false;
    const cx = 56, cy = 42;
    for (let y = 0; y < 84; y++) {
      for (let x = 0; x < 112; x++) {
        const dx = (x + 0.5 - cx) / 52;
        const dy = (y + 0.5 - cy) / 38;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 1.0) continue;
        const weave = ((x + y) & 1) === 0;
        let col = '#8c2d2e';
        if (d > 0.94) col = '#2b1610';
        else if (d > 0.84) col = weave ? '#702022' : '#5e1a1c';
        else if (d > 0.76) col = weave ? '#d8b46c' : '#c49c52';
        else if (d > 0.64) col = weave ? '#8c2d2e' : '#7a2526';
        else if (d > 0.56) col = weave ? '#b88f4c' : '#a17a3b';
        else if (d > 0.36) col = weave ? '#9c3634' : '#8c2d2e';
        else if (d > 0.28) col = weave ? '#d8b46c' : '#c49c52';
        else col = weave ? '#7a2526' : '#6c1f20';
        rctx.fillStyle = col;
        rctx.fillRect(x, y, 1, 1);
      }
    }
    const rTex = enforcePixelTexture(new THREE.CanvasTexture(rc));
    const geo = new THREE.PlaneGeometry(4.1, 3.1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: rTex,
      transparent: true,
      alphaTest: 0.5,
      depthTest: false,
      depthWrite: false,
    });
    const rugMesh = new THREE.Mesh(geo, mat);
    rugMesh.position.set(0.0, 0.04, 1.35);
    rugMesh.renderOrder = 24;
    rugMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(rugMesh);
  }

  // 3. LIVING ANIMATED PIXEL-ART WEATHER WINDOW (Clouds, Sun/Moon, Stars, Pine Horizon & Rain!)
  {
    const wc = document.createElement('canvas');
    wc.width = 48;
    wc.height = 40;
    const wctx = wc.getContext('2d');
    wctx.imageSmoothingEnabled = false;
    const wTex = enforcePixelTexture(new THREE.CanvasTexture(wc));
    const skySprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: wTex,
        transparent: true,
        opacity: 1.0,
        depthTest: false,
        depthWrite: false,
      })
    );
    skySprite.center.set(0.5, 0.02);
    skySprite.scale.set(1.52, 1.68, 1);
    skySprite.position.set(-1.25, 0.30, -4.63);
    skySprite.renderOrder = 100 + Math.round((-4.63 + 20) * 10) - 2;
    skySprite.frustumCulled = false;
    worldBuilder.worldGroup.add(skySprite);
    worldBuilder.cabinWindowSkyMat = skySprite.material;
    worldBuilder.cabinWindowCanvas = wc;
    worldBuilder.cabinWindowCtx = wctx;
    worldBuilder.cabinWindowTex = wTex;
    worldBuilder._lastWinDrawT = -1;
  }

  // =========================================================================
  // 4. TOP WALL (Left-to-Right, evenly spaced with visible timber gaps)
  // =========================================================================
  if (cab.cabin_cobweb) {
    placeCrispProp(cab.cabin_cobweb, 0.95, 5.65, -5.35, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((-5.35 + 20) * 10) + 1,
    });
  }
  if (cab.cabin_painting) {
    placeCrispProp(cab.cabin_painting, 0.92, -4.15, -5.18, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((-5.18 + 20) * 10),
    });
  }
  if (cab.cabin_tv_radio) {
    placeCrispProp(cab.cabin_tv_radio, 1.56, -3.75, -3.00, {
      collider: { rx: 0.90, rz: 0.52 },
    });
  }
  if (cab.cabin_plant_1) {
    placeCrispProp(cab.cabin_plant_1, 0.88, -4.78, -3.10, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((-3.10 + 20) * 10) + 2,
    });
  }
  if (cab.cabin_dried_fish) {
    placeCrispProp(cab.cabin_dried_fish, 0.94, -3.00, -5.05, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((-5.05 + 20) * 10),
    });
  }
  if (cab.cabin_window) {
    placeCrispProp(cab.cabin_window, 1.85, -1.25, -4.60, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((-4.60 + 20) * 10),
    });
  }
  if (cab.cabin_clock) {
    placeCrispProp(cab.cabin_clock, 1.40, 0.05, -4.70, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((-4.70 + 20) * 10),
    });
  }
  if (ex.chest_closed) {
    // Natural dark oak/iron chest flush beneath the wall clock (no glowing gold outline)
    const chestPlaced = placeCrispProp(ex.chest_closed, 1.06, 0.05, -2.95, {
      tint: '#9c8e82',
      collider: { rx: 0.65, rz: 0.50 },
    });
    if (chestPlaced) worldBuilder.crateSpriteMat = chestPlaced.mat;
  }
  if (cab.cabin_aquarium) {
    placeCrispProp(cab.cabin_aquarium, 2.28, 2.10, -3.05, {
      collider: { rx: 1.18, rz: 0.68 },
    });
    worldBuilder.cabinAquariumGroup = new THREE.Group();
    worldBuilder.worldGroup.add(worldBuilder.cabinAquariumGroup);
    worldBuilder.refreshCabinAquarium(aquariumFishIds);
  }
  if (cab.cabin_ship_wheel) {
    placeCrispProp(cab.cabin_ship_wheel, 1.10, 3.72, -4.78, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((-4.78 + 20) * 10),
    });
  }
  if (cab.cabin_rod_rack) {
    placeCrispProp(cab.cabin_rod_rack, 2.12, 5.05, -3.55, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((-3.55 + 20) * 10),
    });
  }
  // Top-right corner harbor props cleanly separated
  if (cab.cabin_barrel) {
    placeCrispProp(cab.cabin_barrel, 1.04, 3.62, -2.55, {
      customRenderOrder: 100 + Math.round((-2.55 + 20) * 10),
    });
  }
  if (cab.cabin_rod_bucket) {
    placeCrispProp(cab.cabin_rod_bucket, 1.02, 4.52, -2.55, {
      customRenderOrder: 100 + Math.round((-2.55 + 20) * 10) + 1,
    });
  }
  if (cab.cabin_rope) {
    placeCrispProp(cab.cabin_rope, 0.78, 5.42, -2.45, {
      customRenderOrder: 100 + Math.round((-2.45 + 20) * 10) + 2,
    });
  }

  // =========================================================================
  // 5. LEFT WALL (Side-Facing Stone Fireplace w/ Tall Chimney exiting top wall +
  //    Warm Fire Glow + Firewood Stack right in front + Horizontal Bed & Boots)
  // =========================================================================
  const fpSpr = cab.cabin_fireplace_side || cab.cabin_fireplace_tall || cab.cabin_fireplace;
  if (fpSpr) {
    // Tall side-facing fireplace flush against the left wall, chimney rising straight out the top!
    placeCrispProp(fpSpr, 6.20, -5.78, 1.15, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((1.15 + 20) * 10),
      collider: { rx: 0.72, rz: 1.05 },
    });
  }
  // Crisp 16-bit stepped Bayer-dithered firelight pool (zero blurry airbrush radial gradient!)
  {
    const gc = document.createElement('canvas');
    gc.width = 48;
    gc.height = 40;
    const gctx = gc.getContext('2d');
    gctx.imageSmoothingEnabled = false;
    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 48; x++) {
        const d = Math.hypot((x - 12) / 26, (y - 20) / 18);
        if (d > 1.0) continue;
        const checker = (x + y) % 2 === 0;
        if (d < 0.42) {
          gctx.fillStyle = 'rgba(255, 174, 62, 0.42)';
          gctx.fillRect(x, y, 1, 1);
        } else if (d < 0.72) {
          gctx.fillStyle = checker ? 'rgba(255, 140, 44, 0.28)' : 'rgba(255, 120, 32, 0.16)';
          gctx.fillRect(x, y, 1, 1);
        } else if (checker) {
          gctx.fillStyle = 'rgba(255, 102, 24, 0.14)';
          gctx.fillRect(x, y, 1, 1);
        }
      }
    }
    const glowTex = enforcePixelTexture(new THREE.CanvasTexture(gc));
    const gGeo = new THREE.PlaneGeometry(4.2, 3.4);
    gGeo.rotateX(-Math.PI / 2);
    const gMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const gMesh = new THREE.Mesh(gGeo, gMat);
    gMesh.position.set(-4.35, 0.08, 0.45);
    gMesh.renderOrder = 30;
    gMesh.frustumCulled = false;
    worldBuilder.worldGroup.add(gMesh);
    worldBuilder.cabinFireGlowMat = gMat;
  }
  // Neat firewood stack & iron poker right in front of / slightly above the side firebox!
  if (cab.cabin_firewood) {
    placeCrispProp(cab.cabin_firewood, 1.06, -4.45, 0.30, {
      collider: { rx: 0.50, rz: 0.42 },
    });
  }
  // Bottom-Left Wall (replacing the bed): Side-Facing Trophy Shelf turned 90° left against the left wall!
  {
    const shelfSpr = buildLeftWallTrophyShelfSprite();
    placeCrispProp(shelfSpr, 2.65, -5.62, 4.45, {
      shadowScale: 0.72,
      collider: { rx: 0.78, rz: 1.08 },
    });
  }

  // =========================================================================
  // 6. RIGHT WALL (Vertical Workbench + Study Desk + Tucked Chair & Trash Bin;
  //    Fisherman Boots neatly placed beside the Cabin Exit Mat!)
  // =========================================================================
  if (cab.cabin_workbench_vert) {
    placeCrispProp(cab.cabin_workbench_vert, 2.68, 5.42, 0.95, {
      collider: { rx: 0.80, rz: 1.22 },
    });
  }
  // Fisherman boots neatly placed by the exit doorway (never floating in mid-room!)
  if (cab.cabin_boots) {
    placeCrispProp(cab.cabin_boots, 0.72, 1.65, 5.25, {
      castShadow: false,
      customRenderOrder: 100 + Math.round((5.25 + 20) * 10),
    });
  }
  if (cab.cabin_chair_right) {
    placeCrispProp(cab.cabin_chair_right, 1.38, 4.38, 4.65, {
      collider: { rx: 0.38, rz: 0.40 },
    });
  }
  if (cab.cabin_desk_right) {
    placeCrispProp(cab.cabin_desk_right, 2.48, 5.42, 4.75, {
      collider: { rx: 0.82, rz: 1.02 },
    });
  }
  // Trash bin neatly tucked beside the lower desk corner
  if (cab.cabin_trash_bin) {
    placeCrispProp(cab.cabin_trash_bin, 0.70, 4.58, 5.36, {
      shadowScale: 0.55,
      customRenderOrder: 100 + Math.round((5.36 + 20) * 10) + 4,
    });
  }
}
