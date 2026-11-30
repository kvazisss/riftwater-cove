import { canvasToPixelTexture } from './SpriteAtlasSlicer.js';
import { PixelArtEnhancer } from './PixelArtEnhancer.js';

/**
 * Loads open-source Universal LPC (Liberated Pixel Cup) multi-frame character animation layers
 * from ./assets/lpc/*.png, applies our fisherman's exact cozy palette (olive field jacket,
 * denim jeans, leather boots, khaki-brown cap with feather, varnished fishing rod),
 * harmonizes outlines & upscales 2x via PixelArtEnhancer into crisp 32-bit HD sprites!
 *
 * All frames share pixel-locked foot anchors so Stardew-style walk/run/cast/reel animations
 * have ZERO jitter or foot sliding.
 */

function loadImg(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Draws an LPC layer onto an offscreen canvas with exact palette tinting (multiply/recolor)
 * while preserving crisp dark pixel outlines and layered shading.
 */
function tintLayerCanvas(img, tintRgb = null, { preserveOutlines = true, lift = 0, satBoost = 1.0 } = {}) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  if (!tintRgb && lift === 0 && satBoost === 1.0) return c;

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const [tr, tg, tb] = tintRgb || [255, 255, 255];

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 20) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    if (preserveOutlines && lum < 0.16) {
      // Slightly warm/harmonize dark outlines toward the tinted material color
      d[i] = clampByte(r * 0.65 + tr * 0.10);
      d[i + 1] = clampByte(g * 0.65 + tg * 0.10);
      d[i + 2] = clampByte(b * 0.65 + tb * 0.10);
      continue;
    }

    let nr, ng, nb;
    if (tintRgb) {
      // Luminance-preserving colorization (great for neutral off-white LPC shirt/pants/boots!)
      const l = Math.min(1.18, lum * 1.12 + lift);
      nr = tr * l;
      ng = tg * l;
      nb = tb * l;
    } else {
      nr = r + lift * 255;
      ng = g + lift * 255;
      nb = b + lift * 255;
    }

    if (satBoost !== 1.0) {
      const avg = (nr + ng + nb) / 3;
      nr = avg + (nr - avg) * satBoost;
      ng = avg + (ng - avg) * satBoost;
      nb = avg + (nb - avg) * satBoost;
    }

    d[i] = clampByte(nr);
    d[i + 1] = clampByte(ng);
    d[i + 2] = clampByte(nb);
  }

  ctx.putImageData(imgData, 0, 0);
  return c;
}

/**
 * Composites a full LPC animation strip (e.g. walk 576x256, run 512x256, idle 128x256, emote 192x256)
 * into clean 32-bit HD per-direction sprite frame arrays with a shared, locked foot anchor!
 */
function buildDirectionalStrip({
  layers,
  cols,
  cellSize = 64,
  cropBox = { x: 14, y: 8, w: 36, h: 54 },
  frameIndices = null,
}) {
  const validLayers = layers.filter(Boolean);
  if (validLayers.length === 0) return null;

  // Row order in Universal LPC: 0 = up, 1 = left, 2 = down, 3 = right
  const dirNames = ['up', 'left', 'down', 'right'];
  const result = { up: [], left: [], down: [], right: [] };
  const colsToUse = frameIndices || Array.from({ length: cols }, (_, i) => i);

  for (let row = 0; row < 4; row++) {
    const dir = dirNames[row];
    for (const col of colsToUse) {
      const cellC = document.createElement('canvas');
      cellC.width = cellSize;
      cellC.height = cellSize;
      const cctx = cellC.getContext('2d');
      cctx.imageSmoothingEnabled = false;

      const sx = col * cellSize;
      const sy = row * cellSize;
      for (const layerC of validLayers) {
        cctx.drawImage(layerC, sx, sy, cellSize, cellSize, 0, 0, cellSize, cellSize);
      }

      // Extract consistent shared crop box so feet NEVER jump or drift between frames!
      // Keep native 1:1 crisp pixel art (NO EPX rounding -> zero plasticine/clay look!)
      const cropC = document.createElement('canvas');
      cropC.width = cropBox.w;
      cropC.height = cropBox.h;
      const crCtx = cropC.getContext('2d');
      crCtx.imageSmoothingEnabled = false;
      crCtx.drawImage(cellC, cropBox.x, cropBox.y, cropBox.w, cropBox.h, 0, 0, cropBox.w, cropBox.h);

      const cleanCanvas = PixelArtEnhancer.enhanceSprite(cropC, {
        upscale2x: false,
        thinOutlines: false,
        defringeWhite: false,
        vibrancy: 1.05,
      });

      result[dir].push({
        canvas: cleanCanvas,
        texture: canvasToPixelTexture(cleanCanvas),
        dataUrl: cleanCanvas.toDataURL(),
        width: cleanCanvas.width,
        height: cleanCanvas.height,
        isWideFishing: false,
      });
    }
  }
  return result;
}

/**
 * Composites the 13-frame 128x128 Fishing Rod sequence (rod_bg + 64x64 shoot character centered at 32,32 + rod_fg)
 * into ultra-crisp 32-bit HD casting, waiting/nibbling, and fighting/reeling frames!
 */
function buildFishingActionStrip({ charLayers, rodBg, rodFg, cropBox = { x: 18, y: 24, w: 92, h: 74 } }) {
  const validChar = charLayers.filter(Boolean);
  if (validChar.length === 0 || !rodFg) return null;

  const dirNames = ['up', 'left', 'down', 'right'];
  const result = { up: [], left: [], down: [], right: [] };

  // Columns 2..12 hold the full 11-frame fishing rod cycle:
  // idx 0..2 (col 2..4): backswing charge -> whip cast smear
  // idx 3..5 (col 5..7): cast follow-through & waiting/nibbling bob
  // idx 6..10 (col 8..12): hook-set yank & bending high-tension reel struggle!
  for (let row = 0; row < 4; row++) {
    const dir = dirNames[row];
    for (let col = 2; col <= 12; col++) {
      const cellC = document.createElement('canvas');
      cellC.width = 128;
      cellC.height = 128;
      const cctx = cellC.getContext('2d');
      cctx.imageSmoothingEnabled = false;

      // 1. Background fishing rod layer (used especially for UP facing)
      if (rodBg) {
        cctx.drawImage(rodBg, col * 128, row * 128, 128, 128, 0, 0, 128, 128);
      }
      // 2. Character body/clothes/cap centered at (32, 32) inside the 128x128 fishing canvas
      for (const layerC of validChar) {
        cctx.drawImage(layerC, col * 64, row * 64, 64, 64, 32, 32, 64, 64);
      }
      // 3. Foreground fishing rod + whip motion arc
      cctx.drawImage(rodFg, col * 128, row * 128, 128, 128, 0, 0, 128, 128);

      // Fixed consistent crop box centered horizontally on the fisherman (x=64 -> local 46)
      // with bottom locked at character feet (y=93 -> local 69) — native crisp pixel art (zero EPX clay!)
      const cropC = document.createElement('canvas');
      cropC.width = cropBox.w;
      cropC.height = cropBox.h;
      const crCtx = cropC.getContext('2d');
      crCtx.imageSmoothingEnabled = false;
      crCtx.drawImage(cellC, cropBox.x, cropBox.y, cropBox.w, cropBox.h, 0, 0, cropBox.w, cropBox.h);

      const cleanCanvas = PixelArtEnhancer.enhanceSprite(cropC, {
        upscale2x: false,
        thinOutlines: false,
        defringeWhite: false,
        vibrancy: 1.05,
      });

      result[dir].push({
        canvas: cleanCanvas,
        texture: canvasToPixelTexture(cleanCanvas),
        dataUrl: cleanCanvas.toDataURL(),
        width: cleanCanvas.width,
        height: cleanCanvas.height,
        isWideFishing: true,
      });
    }
  }
  return result;
}

/**
 * Generates a unified, cohesive 4-frame SEATED ROWING animation (+ resting seated pose)
 * for all 4 directions using the real animated LPC thrust upper body (moving arms, jacket
 * sleeves, shoulders, and head) combined with bent seated knees & tucked boots on the bench!
 * Frame 0: reach forward, Frame 1: catch water, Frame 2: lean back & pull, Frame 3: recover.
 */
function buildSeatedBoatStrip(idleStrip, thrustStrip) {
  const baseStrip = thrustStrip || idleStrip;
  if (!baseStrip) return null;
  const dirs = ['up', 'left', 'down', 'right'];
  const result = { up: [], left: [], down: [], right: [] };

  // 4-frame full-body rowing cycle: [thrustFrameIdx, bodyLeanX, bodyDipY]
  // Uses real animated LPC thrust arms (5 = extended forward -> 4 -> 2 = pulled back -> 3 = mid)
  const ROW_PHASES = [
    { tIdx: 5, lean: 2,  dip: 1 }, // 0: Reach forward (arms out, torso leaned forward)
    { tIdx: 4, lean: 1,  dip: 0 }, // 1: Catch water
    { tIdx: 2, lean: -2, dip: -1 }, // 2: Pull hard (torso leaned back, arms pulled to chest)
    { tIdx: 3, lean: 0,  dip: 0 }, // 3: Smooth recovery / seated idle rest
  ];

  for (const dir of dirs) {
    const seq = baseStrip[dir];
    if (!seq || seq.length === 0) continue;

    for (const phase of ROW_PHASES) {
      const src = seq[Math.min(seq.length - 1, phase.tIdx)] || seq[0];
      if (!src?.canvas) continue;
      const w = src.canvas.width;
      const h = src.canvas.height;

      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      const px = (x, y, rw, rh, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
      };

      const isTall = h >= 58; // thrust strip is 52x58, idle is 36x54
      const waistCutY = isTall ? 43 : 39;
      const dropY = 7 + phase.dip;
      const leanX =
        dir === 'right' ? phase.lean :
        dir === 'left'  ? -phase.lean :
        0;
      const leanYDown =
        dir === 'down' ? phase.dip :
        dir === 'up'   ? -phase.dip :
        0;

      // 1. Draw the FULL animated upper body (cap, head, shoulders, green coat, moving arms!)
      ctx.drawImage(src.canvas, 0, 0, w, waistCutY, leanX, dropY + leanYDown, w, waistCutY);

      // 2. Paint grounded seated bent knees & tucked boots fixed on the boat bench beneath the leaning torso!
      const hipY = (isTall ? 47 : 44);
      const cx = Math.floor(w / 2);
      const DENIM_DK = '#364d69';
      const DENIM = '#587aa2';
      const DENIM_HI = '#789cc4';
      const BOOT_DK = '#3b2112';
      const BOOT = '#74482c';
      const BOOT_HI = '#96613e';

      if (dir === 'right' || dir === 'left') {
        const s = dir === 'right' ? 1 : -1;
        px(cx - (s > 0 ? 4 : 8), hipY, 12, 6, '#1a2330');
        px(cx - (s > 0 ? 3 : 7), hipY + 1, 10, 4, DENIM);
        px(cx - (s > 0 ? 2 : 6), hipY + 1, 8, 2, DENIM_HI);
        const kneeX = cx + (s > 0 ? 3 : -7);
        px(kneeX - 1, hipY + 4, 6, 5, '#1a2330');
        px(kneeX, hipY + 4, 4, 4, DENIM_DK);
        px(kneeX - 1, hipY + 7, 7, 4, BOOT_DK);
        px(kneeX, hipY + 8, 5, 2, BOOT);
        px(kneeX + (s > 0 ? 1 : 0), hipY + 8, 3, 1, BOOT_HI);
      } else if (dir === 'down') {
        px(cx - 7, hipY, 6, 6, '#1a2330');
        px(cx + 1, hipY, 6, 6, '#1a2330');
        px(cx - 6, hipY + 1, 4, 4, DENIM);
        px(cx + 2, hipY + 1, 4, 4, DENIM);
        px(cx - 6, hipY + 1, 3, 2, DENIM_HI);
        px(cx + 2, hipY + 1, 3, 2, DENIM_HI);
        px(cx - 7, hipY + 5, 6, 4, BOOT_DK);
        px(cx + 1, hipY + 5, 6, 4, BOOT_DK);
        px(cx - 6, hipY + 6, 4, 2, BOOT);
        px(cx + 2, hipY + 6, 4, 2, BOOT);
        px(cx - 5, hipY + 6, 2, 1, BOOT_HI);
        px(cx + 3, hipY + 6, 2, 1, BOOT_HI);
      } else {
        px(cx - 6, hipY, 12, 5, '#1a2330');
        px(cx - 5, hipY + 1, 10, 3, DENIM_DK);
        px(cx - 6, hipY + 4, 5, 4, BOOT_DK);
        px(cx + 1, hipY + 4, 5, 4, BOOT_DK);
        px(cx - 5, hipY + 5, 3, 2, BOOT);
        px(cx + 2, hipY + 5, 3, 2, BOOT);
      }

      result[dir].push({
        canvas: c,
        texture: canvasToPixelTexture(c),
        dataUrl: c.toDataURL(),
        width: c.width,
        height: c.height,
        isWideFishing: false,
      });
    }
  }
  return result;
}

export class LPCCharacterBuilder {
  static async loadSmoothPlayerAnimations(basePath = './assets/lpc') {
    const anims = ['walk', 'run', 'idle', 'shoot', 'slash', 'thrust', 'emote'];
    const parts = ['body', 'head', 'eyes', 'hair', 'cap', 'shirt', 'pants', 'boots'];

    const requests = {};
    for (const a of anims) {
      for (const p of parts) {
        requests[`${p}_${a}`] = loadImg(`${basePath}/${p}_${a}.png`);
      }
    }
    requests.jacket_walk = loadImg(`${basePath}/jacket_walk.png`);
    requests.jacket_shoot = loadImg(`${basePath}/jacket_shoot.png`);
    requests.jacket_slash = loadImg(`${basePath}/jacket_slash.png`);
    requests.jacket_thrust = loadImg(`${basePath}/jacket_thrust.png`);
    requests.rod_bg = loadImg(`${basePath}/rod_bg.png`);
    requests.rod_fg = loadImg(`${basePath}/rod_fg.png`);

    const keys = Object.keys(requests);
    const imgs = await Promise.all(keys.map((k) => requests[k]));
    const loaded = {};
    keys.forEach((k, i) => {
      loaded[k] = imgs[i];
    });

    // Require at least walk body + head + shirt + pants + boots to activate smooth LPC pack
    if (!loaded.body_walk || !loaded.head_walk || !loaded.shirt_walk || !loaded.pants_walk) {
      return null;
    }

    // Our Fisherman's Cozy Palette (harmonized directly to our 32-bit HD world & Sheet 3 fisherman!)
    const SHIRT_OLIVE = [118, 138, 82];      // Warm olive-moss fisherman jacket
    const PANTS_DENIM = [88, 122, 162];      // Classic Stardew slate-denim blue
    const BOOTS_LEATHER = [116, 72, 44];     // Sturdy warm chestnut boots
    const HAIR_CHESTNUT = [132, 78, 44];     // Warm dark-chestnut hair

    const prepareAnimLayers = (anim, includeJacket = false) => {
      const body = loaded[`body_${anim}`] ? tintLayerCanvas(loaded[`body_${anim}`], null, { satBoost: 1.04 }) : null;
      const head = loaded[`head_${anim}`] ? tintLayerCanvas(loaded[`head_${anim}`], null, { satBoost: 1.04 }) : null;
      const eyes = loaded[`eyes_${anim}`] || null;
      const pants = loaded[`pants_${anim}`] ? tintLayerCanvas(loaded[`pants_${anim}`], PANTS_DENIM, { lift: 0.04 }) : null;
      const boots = loaded[`boots_${anim}`] ? tintLayerCanvas(loaded[`boots_${anim}`], BOOTS_LEATHER, { lift: 0.03 }) : null;
      const shirt = loaded[`shirt_${anim}`] ? tintLayerCanvas(loaded[`shirt_${anim}`], SHIRT_OLIVE, { lift: 0.05 }) : null;
      const jacket =
        includeJacket && loaded[`jacket_${anim}`]
          ? tintLayerCanvas(loaded[`jacket_${anim}`], null, { lift: 0.07, satBoost: 1.10 })
          : null;
      const hair = loaded[`hair_${anim}`] ? tintLayerCanvas(loaded[`hair_${anim}`], HAIR_CHESTNUT, { lift: 0.02 }) : null;
      const cap = loaded[`cap_${anim}`] ? tintLayerCanvas(loaded[`cap_${anim}`], null, { lift: 0.05, satBoost: 1.08 }) : null;
      return [body, head, eyes, pants, boots, shirt, jacket, hair, cap];
    };

    // 1. 8-Frame Seamless Walk Loop (LPC frames 1..8 exclude the duplicate standing frame 0 -> buttery smooth!)
    const walk = buildDirectionalStrip({
      layers: prepareAnimLayers('walk', true),
      cols: 9,
      frameIndices: [1, 2, 3, 4, 5, 6, 7, 8],
    });

    // 2. 8-Frame Brisk Run Loop (reuse full jacketed walk frames so his coat NEVER vanishes while sprinting!)
    const run = walk;

    // 3. Crisp Standing Idle (uses jacketed neutral walk frame 0 so coat NEVER blinks off while standing!)
    const idleStand = buildDirectionalStrip({
      layers: prepareAnimLayers('walk', true),
      cols: 9,
      frameIndices: [0],
    });
    const idle = {
      up: [idleStand.up[0]],
      down: [idleStand.down[0]],
      left: [idleStand.left[0]],
      right: [idleStand.right[0]],
    };

    // 4. Full 8-Frame Two-Handed Fishing Stance (LPC thrust with full jacket & wide 52x58 crop — zero clipped/missing textures!)
    const reelStrip = loaded.body_thrust
      ? buildDirectionalStrip({
          layers: prepareAnimLayers('thrust', true),
          cols: 8,
          cropBox: { x: 6, y: 4, w: 52, h: 58 },
          frameIndices: [0, 1, 2, 3, 4, 5, 6, 7],
        })
      : null;

    // Use the complete two-handed thrust strip for casting too so coat & arms NEVER vanish!
    const castStrip = reelStrip;

    // Legacy combined fishing strip (fallback)
    const fishing = loaded.body_shoot && loaded.rod_fg
      ? buildFishingActionStrip({
          charLayers: prepareAnimLayers('shoot', true),
          rodBg: loaded.rod_bg,
          rodFg: loaded.rod_fg,
        })
      : null;

    // 5. Joyful Arms-Raised Triumph Celebration (emote facing down!)
    const emoteStrip = loaded.body_emote
      ? buildDirectionalStrip({
          layers: prepareAnimLayers('emote', false),
          cols: 3,
          frameIndices: [0, 1, 2],
        })
      : null;

    const seated = buildSeatedBoatStrip(idle, reelStrip);

    return {
      isSmoothLPC: true,
      idle,
      walk,
      run,
      seated,
      cast: castStrip,
      reel: reelStrip,
      fishing,
      triumph: emoteStrip ? [emoteStrip.down[2], emoteStrip.down[1], emoteStrip.down[2]] : [],
    };
  }
}
