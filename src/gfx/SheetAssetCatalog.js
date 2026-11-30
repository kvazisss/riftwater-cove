import * as THREE from 'three';
import { SpriteAtlasSlicer, canvasToPixelTexture } from './SpriteAtlasSlicer.js';
import { LPCCharacterBuilder } from './LPCCharacterBuilder.js';
import {
  RARITY_TIERS,
  SHEET1_BAND1_NAMES,
  SHEET1_BAND2_NAMES,
  SHEET1_BAND3_NAMES,
  SHEET1_BAND4_BOSS_NAMES,
  SHEET1_BAND4_FRY_NAMES,
  SHEET1_BAND5_JUNK_NAMES,
  SHEET1_ARTIFACTS_NAMES,
  LOW_LEVEL_RELICS_LOOT,
  COSMIC_TRANSCENDENT_LOOT,
  BIOME_UNIQUE_FISH_LOOT,
  CURSED_RELICS_LOOT,
  BOSS_LEVIATHANS_LOOT,
  UNIQUE_RODS,
  CRAFTABLE_REELS,
  CRAFTABLE_LINES,
  CRAFTABLE_BAITS,
  BIOME_THEMED_FISH_LOOT,
  getFishBiomeId,
} from '../data/gameData.js';

export class SheetAssetCatalog {
  constructor() {
    this.loaded = false;
    this.sheet1 = null;
    this.sheet2 = null;
    this.sheet3 = null;
    this.extra = {};           // Clean zero-halo PNG sprites sliced from the 5 village/pond/biome sheets
    this.cosmic = {};          // Clean zero-halo PNG sprites sliced from the 5 cosmic/boss/relic/gear sheets
    this.cabin = {};           // Fisherman's Cabin Interior room & furniture PNG sprites
    this.lowRelics = {};       // 15 Grounded Low-Level Coastal Relic PNG sprites
    this.biomes = {};          // 40 Biome Architecture, Pier, Boat, Tree & Prop PNG sprites
    this.rods = {};            // 20 Unique Collectible & Specialized Fishing Rod PNG sprites
    this.tackle = {};          // 15 HD Craftable Tackle PNG sprites (5 Reels, 5 Lines, 5 Baits)
    this.biomeFish = {};       // 18 Bespoke Biome-Themed Fish PNG sprites (3 per biome)
    this.smoothPlayer = null; // 32-bit HD Stardew-smooth multi-frame LPC fisherman animations
    this.lootCatalog = []; // Complete list of catchable fish, bosses, junk, and artifacts
  }

  async loadExtraSprites() {
    const names = [
      // Sheet 1: Village Props, Trees, Bushes & Cliffs
      'crate_stack', 'crate_single', 'barrel_pair', 'wooden_bench',
      'fish_sign', 'arrow_sign', 'chest_closed', 'chest_open',
      'oak_tree', 'maple_tree', 'tree_stump', 'flower_bush', 'berry_bush',
      'mushroom_cluster', 'mossy_pebbles',
      'tuft_grass', 'tuft_white_flowers', 'tuft_pink_flowers', 'tuft_clover',
      'cliff_straight', 'cliff_corner_l', 'cliff_corner_r', 'cliff_mound',
      // Sheet 2: Pond, Underwater & Shore
      'wooden_pier', 'auto_rod_idle', 'auto_rod_bent', 'wooden_rowboat',
      'cattails', 'lilypad_lotus', 'lilypad_plain',
      'underwater_rocks', 'underwater_driftwood', 'kelp_1', 'kelp_2',
      'sunken_chest', 'sunken_anchor', 'sunken_bottle_skull', 'underwater_crystal',
      'bobber_classic', 'bobber_enchanted', 'splash_small', 'splash_large', 'bite_star',
      // Sheet 3: UI Icons
      'rod_wood', 'rod_bamboo', 'rod_fiberglass', 'rod_gold', 'rod_rune',
      'bait_worm', 'bait_swamp_grub', 'bait_spinner', 'bait_deep_blue', 'bait_royal_star',
      'hook_iron', 'hook_gold', 'key_bronze', 'key_gold', 'scrap_gears',
      'weather_sun', 'weather_cloudy', 'weather_rain', 'weather_storm', 'weather_night',
      // Sheet 4: Biomes 2, 3, 4
      'marsh_willow', 'marsh_hollow_log', 'marsh_mushrooms', 'marsh_lantern', 'marsh_pier',
      'chasm_volcano_rock', 'chasm_dead_tree', 'chasm_amber_crystal', 'chasm_brazier', 'chasm_pier',
      'void_monolith', 'void_star_tree', 'void_amethyst_crystal', 'void_orb_lamp', 'void_pier',
      // Sheet 5: Boat Rowing & Shopkeeper NPC
      'boat_row_r1', 'boat_row_r2', 'boat_row_l1', 'boat_row_l2',
      'npc_idle_1', 'npc_idle_2', 'npc_wave', 'npc_hold_fish',
    ];

    const loadOne = (name) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0);
          resolve([name, {
            canvas: c,
            texture: canvasToPixelTexture(c, 1, 1, false),
            width: c.width,
            height: c.height,
            dataUrl: `./assets/extra/${name}.png`,
          }]);
        };
        img.onerror = () => resolve([name, null]);
        img.src = `./assets/extra/${name}.png`;
      });

    const entries = await Promise.all(names.map(loadOne));
    const map = {};
    for (const [k, v] of entries) {
      if (v) map[k] = v;
    }
    return map;
  }

  async loadCabinSprites() {
    const names = [
      'cabin_room_bg',
      'cabin_fireplace',
      'cabin_window',
      'cabin_clock',
      'cabin_aquarium',
      'cabin_rod_rack',
      'cabin_bed',
      'cabin_tv_radio',
      'cabin_bestiary_desk',
      'cabin_workbench',
      'cabin_rug',
      'cabin_painting',
      'cabin_dried_fish',
      'cabin_ship_wheel',
      'cabin_cobweb',
      'cabin_grand_clock',
      'cabin_firewood',
      'cabin_barrel',
      'cabin_rod_bucket',
      'cabin_rope',
      'cabin_blueprints',
      'cabin_plant_1',
      'cabin_plant_2',
      'cabin_boots',
      'cabin_slippers',
      'cabin_trash_bin',
      'cabin_bed_horiz',
      'cabin_workbench_vert',
      'cabin_desk_right',
      'cabin_chair_right',
      'cabin_fireplace_tall',
      'cabin_fireplace_side',
    ];
    const loadOne = (name) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0);
          resolve([name, {
            canvas: c,
            texture: canvasToPixelTexture(c, 1, 1, false),
            width: c.width,
            height: c.height,
            dataUrl: `./assets/cabin/${name}.png`,
          }]);
        };
        img.onerror = () => resolve([name, null]);
        img.src = `./assets/cabin/${name}.png`;
      });

    const entries = await Promise.all(names.map(loadOne));
    const map = {};
    for (const [k, v] of entries) {
      if (v) map[k] = v;
    }
    return map;
  }

  async loadCosmicSprites() {
    const names = [
      // 15 Transcendent Creatures (Celestial / Chrono / Eldritch / Paradox / Singularity)
      ...COSMIC_TRANSCENDENT_LOOT.map((r) => r[0]),
      // 16 Biome Unique Fish
      ...BIOME_UNIQUE_FISH_LOOT.map((r) => r[0]),
      // 16 Cursed Relics & Sunken Artifacts
      ...CURSED_RELICS_LOOT.map((r) => r[0]),
      // 9 Colossal Boss Leviathans
      ...BOSS_LEVIATHANS_LOOT.map((r) => r[0]),
      // 16 Cosmic Endgame Gear Icons
      'gear_rod_celestial', 'gear_rod_chrono', 'gear_rod_eldritch', 'gear_rod_singularity',
      'gear_reel_sundial', 'gear_reel_clockwork', 'gear_reel_amethyst', 'gear_reel_blackhole',
      'gear_lure_moth', 'gear_lure_nebula', 'gear_lure_clockfish', 'gear_lure_glitch',
      'gear_bob_suncrown', 'gear_bob_hourglass', 'gear_bob_voideye', 'gear_bob_saturn',
    ];

    const loadOne = (name) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0);
          resolve([name, {
            canvas: c,
            texture: canvasToPixelTexture(c, 1, 1, false),
            width: c.width,
            height: c.height,
            dataUrl: `./assets/cosmic/${name}.png`,
          }]);
        };
        img.onerror = () => resolve([name, null]);
        img.src = `./assets/cosmic/${name}.png`;
      });

    const entries = await Promise.all(names.map(loadOne));
    const map = {};
    for (const [k, v] of entries) {
      if (v) map[k] = v;
    }
    return map;
  }

  async loadLowRelicSprites() {
    const names = LOW_LEVEL_RELICS_LOOT.map((r) => r[0]);
    const loadOne = (name) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0);
          resolve([name, {
            canvas: c,
            texture: canvasToPixelTexture(c, 1, 1, false),
            width: c.width,
            height: c.height,
            dataUrl: `./assets/relics/${name}.png`,
          }]);
        };
        img.onerror = () => resolve([name, null]);
        img.src = `./assets/relics/${name}.png`;
      });

    const entries = await Promise.all(names.map(loadOne));
    const map = {};
    for (const [k, v] of entries) {
      if (v) map[k] = v;
    }
    return map;
  }

  async loadBiomeSprites() {
    const names = [
      'marsh_cabin', 'fjord_cabin', 'atoll_cabin', 'chasm_cabin', 'void_cabin',
      'marsh_pier',  'fjord_pier',  'atoll_pier',  'chasm_pier',  'void_pier',
      'peninsula_boat', 'marsh_boat',  'fjord_boat',  'atoll_boat',  'chasm_boat',  'void_boat',
      'marsh_willow', 'marsh_mushrooms', 'marsh_lantern', 'marsh_log', 'marsh_fern',
      'fjord_pine_tall', 'fjord_pine_med', 'fjord_bush', 'fjord_ice_floe', 'fjord_lantern',
      'atoll_palm_l', 'atoll_palm_r', 'atoll_hibiscus', 'atoll_coral', 'atoll_shells',
      'chasm_tree', 'chasm_crystal', 'chasm_brazier', 'chasm_lava_rock', 'chasm_boulder',
      'void_pine_purple', 'void_pine_teal', 'void_crystal', 'void_orb_lamp', 'auto_rod_winch',
    ];
    const loadOne = (name) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0);
          resolve([name, {
            canvas: c,
            texture: canvasToPixelTexture(c, 1, 1, false),
            width: c.width,
            height: c.height,
            dataUrl: `./assets/biomes/${name}.png`,
          }]);
        };
        img.onerror = () => resolve([name, null]);
        img.src = `./assets/biomes/${name}.png`;
      });

    const entries = await Promise.all(names.map(loadOne));
    const map = {};
    for (const [k, v] of entries) {
      if (v) map[k] = v;
    }
    return map;
  }

  async loadRodSprites() {
    const names = UNIQUE_RODS.map((r) => r.id);
    const loadOne = (name) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0);
          resolve([name, {
            canvas: c,
            texture: canvasToPixelTexture(c, 1, 1, false),
            width: c.width,
            height: c.height,
            dataUrl: `./assets/rods/${name}.png`,
          }]);
        };
        img.onerror = () => resolve([name, null]);
        img.src = `./assets/rods/${name}.png`;
      });

    const entries = await Promise.all(names.map(loadOne));
    const map = {};
    for (const [k, v] of entries) {
      if (v) map[k] = v;
    }
    return map;
  }

  async loadTackleSprites() {
    const names = [
      ...CRAFTABLE_REELS.map((r) => r.id),
      ...CRAFTABLE_LINES.map((l) => l.id),
      ...CRAFTABLE_BAITS.map((b) => b.id),
    ];
    const loadOne = (name) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0);
          resolve([name, {
            canvas: c,
            texture: canvasToPixelTexture(c, 1, 1, false),
            width: c.width,
            height: c.height,
            dataUrl: `./assets/tackle/${name}.png`,
          }]);
        };
        img.onerror = () => resolve([name, null]);
        img.src = `./assets/tackle/${name}.png`;
      });

    const entries = await Promise.all(names.map(loadOne));
    const map = {};
    for (const [k, v] of entries) {
      if (v) map[k] = v;
    }
    return map;
  }

  async loadBiomeFishSprites() {
    const names = BIOME_THEMED_FISH_LOOT.map((row) => row[0]);
    const loadOne = (name) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0);
          resolve([name, {
            canvas: c,
            texture: canvasToPixelTexture(c, 1, 1, false),
            width: c.width,
            height: c.height,
            dataUrl: `./assets/biome_fish/${name}.png`,
          }]);
        };
        img.onerror = () => resolve([name, null]);
        img.src = `./assets/biome_fish/${name}.png`;
      });

    const entries = await Promise.all(names.map(loadOne));
    const map = {};
    for (const [k, v] of entries) {
      if (v) map[k] = v;
    }
    return map;
  }

  async loadDefaultSheets() {
    const [img1, img2, img3, smoothPlayer, extra, cosmic, cabin, lowRelics, biomes, rods, tackle, biomeFish] = await Promise.all([
      SpriteAtlasSlicer.loadImageWithFallback('1'),
      SpriteAtlasSlicer.loadImageWithFallback('2'),
      SpriteAtlasSlicer.loadImageWithFallback('3'),
      LPCCharacterBuilder.loadSmoothPlayerAnimations('./assets/lpc'),
      this.loadExtraSprites(),
      this.loadCosmicSprites(),
      this.loadCabinSprites(),
      this.loadLowRelicSprites(),
      this.loadBiomeSprites(),
      this.loadRodSprites(),
      this.loadTackleSprites(),
      this.loadBiomeFishSprites(),
    ]);
    this.smoothPlayer = smoothPlayer;
    this.extra = extra || {};
    this.cosmic = cosmic || {};
    this.cabin = cabin || {};
    this.lowRelics = lowRelics || {};
    this.biomes = biomes || {};
    this.rods = rods || {};
    this.tackle = tackle || {};
    this.biomeFish = biomeFish || {};
    if (img1 && img2 && img3) {
      this.processImages(img1, img2, img3);
      return true;
    }
    return false;
  }

  async loadFromFiles(fileList) {
    const files = Array.from(fileList);
    if (files.length === 0) return false;

    const matchSheet = (num) =>
      files.find((f) => {
        const base = f.name.replace(/\.[^.]+$/, '').trim();
        return base === String(num) || base.endsWith(String(num)) || f.name.includes(String(num));
      });

    const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));
    const f1 = matchSheet(1) || sorted[0];
    const f2 = matchSheet(2) || sorted[1];
    const f3 = matchSheet(3) || sorted[2];
    if (!f1 || !f2 || !f3) return false;

    const [img1, img2, img3] = await Promise.all([
      SpriteAtlasSlicer.loadImageFromFile(f1),
      SpriteAtlasSlicer.loadImageFromFile(f2),
      SpriteAtlasSlicer.loadImageFromFile(f3),
    ]);
    this.processImages(img1, img2, img3);
    return true;
  }

  processImages(img1, img2, img3) {
    const c1 = SpriteAtlasSlicer.cleanSheet(img1, 1);
    const c2 = SpriteAtlasSlicer.cleanSheet(img2, 2);
    const c3 = SpriteAtlasSlicer.cleanSheet(img3, 3);

    this.sheet1 = this.sliceSheet1(c1);
    this.sheet2 = this.sliceSheet2(c2);
    this.sheet3 = this.sliceSheet3(c3);
    this.custom = this.buildCozyHelperSprites();
    this.buildLootCatalog();
    this.loaded = true;
  }

  /**
   * Crisp 16-Bit Pixel-Oval Contact Shadow (Strict THREE.NearestFilter, zero blurry filters!).
   * Grounded directly beneath every tree trunk, rock, bush, chest, portal pillar, pier post, and character.
   */
  static getProjectedShadow(spr, { contactScale = 1.0 } = {}) {
    if (!spr || !spr.canvas) return null;
    const cacheKey = `pixel_oval_${contactScale.toFixed(2)}`;
    if (spr._projShadow && spr._projShadowKey === cacheKey) return spr._projShadow;

    const sw = Math.max(16, spr.canvas.width);
    const sh = Math.max(16, spr.canvas.height);
    const cw = 32;
    const ch = 16;

    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const cx = cw * 0.5;
    const cy = ch * 0.52;
    const rx = 13.5;
    const ry = 5.8;

    // Crisp 2-step 16-bit pixel-art dark shadow oval (Stardew Valley grounded shadow style!)
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d <= 0.72) {
          ctx.fillStyle = 'rgba(14, 28, 18, 0.50)';
          ctx.fillRect(x, y, 1, 1);
        } else if (d <= 1.0) {
          ctx.fillStyle = 'rgba(14, 28, 18, 0.28)';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }

    const tex = canvasToPixelTexture(c, 1, 1, false);
    const res = {
      texture: tex,
      widthPx: cw,
      heightPx: ch,
      anchorU: 0.5,
      anchorV: 0.52,
      scaleW: 0.86 * contactScale,
      scaleH: (sw / Math.max(1, sh)) * 0.42 * contactScale,
    };
    spr._projShadow = res;
    spr._projShadowKey = cacheKey;
    return res;
  }

  // Hand-crafted 32-bit HD wooden rowboat, organic cattails, veined lotus lilypads, oak pier & glint stars!
  buildCozyHelperSprites() {
    // 1. 32-Bit HD Cozy Wooden Rowboat (104x56)
    const bc = document.createElement('canvas');
    bc.width = 104;
    bc.height = 56;
    const ctx = bc.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const px = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };

    // Sleek dark-mahogany chromatic outline (not harsh thick black!)
    px(20, 14, 64, 30, '#2b180e');
    px(14, 18, 76, 22, '#2b180e');
    px(10, 22, 84, 14, '#2b180e');
    // Warm cedar hull planks with layered wood highlights
    px(22, 16, 60, 26, '#8f5834');
    px(16, 20, 72, 18, '#a3673e');
    px(12, 24, 80, 10, '#ba794c');
    // Interior deck boards & ribs
    px(24, 20, 56, 16, '#5c361e');
    for (let rx = 28; rx < 76; rx += 8) px(rx, 21, 2, 14, '#472816');
    px(32, 18, 6, 20, '#cf935f'); // Stern bench
    px(52, 18, 6, 20, '#cf935f'); // Mid rower bench
    px(70, 20, 6, 16, '#cf935f'); // Bow seat
    px(33, 19, 2, 18, '#e3ad78');
    px(53, 19, 2, 18, '#e3ad78');
    // Gunwale highlight rim
    px(20, 16, 64, 3, '#dea572');
    px(20, 39, 64, 3, '#6e3f21');
    // Warm golden bow lantern
    px(88, 16, 8, 10, '#301d12');
    px(90, 18, 4, 6, '#ffe585');
    px(91, 19, 2, 3, '#fff9d6');
    // Wooden oars resting on oarlocks
    px(42, 6, 4, 14, '#b8794c');
    px(40, 2, 8, 6, '#dba16e');
    px(42, 38, 4, 14, '#b8794c');
    px(40, 50, 8, 6, '#dba16e');

    // 2. Wooden Build-Site Stake for empty Auto-Fisher pier/shore slots (52x56 HD)
    const sc = document.createElement('canvas');
    sc.width = 52;
    sc.height = 56;
    const sctx = sc.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    const spx = (x, y, w, h, col) => { sctx.fillStyle = col; sctx.fillRect(x, y, w, h); };
    spx(22, 24, 8, 28, '#2b180e');
    spx(24, 26, 4, 24, '#8f5834');
    spx(10, 10, 32, 20, '#2b180e');
    spx(12, 12, 28, 16, '#d4a676');
    spx(16, 16, 20, 4, '#6b3e22');
    spx(18, 22, 16, 2, '#6b3e22');

    // 3. 32-Bit HD Pond Cattails / Bullrushes (96x104, sleek dark-emerald outlines & sunlit blades!)
    const cc = document.createElement('canvas');
    cc.width = 96;
    cc.height = 104;
    const cctx = cc.getContext('2d');
    cctx.imageSmoothingEnabled = false;
    const drawReedArc = (pts, w, outlineCol, darkCol, midCol, hiCol) => {
      pts.forEach(([x, y], idx) => {
        const taper = 1 - idx / (pts.length * 1.18);
        const r = Math.max(1.2, w * taper);
        cctx.fillStyle = outlineCol;
        cctx.fillRect(Math.round(x - r - 1), Math.round(y - 1), Math.round(r * 2 + 2), 4);
      });
      pts.forEach(([x, y], idx) => {
        const taper = 1 - idx / (pts.length * 1.18);
        const r = Math.max(1.0, w * taper);
        cctx.fillStyle = idx < pts.length * 0.25 ? darkCol : midCol;
        cctx.fillRect(Math.round(x - r), Math.round(y), Math.round(r * 2), 3);
        if (hiCol && idx > 3) {
          cctx.fillStyle = hiCol;
          cctx.fillRect(Math.round(x - r + 1), Math.round(y), Math.max(1, Math.round(r * 0.85)), 2);
        }
      });
    };
    const makeArc = (x0, y0, x1, y1, bendX, steps = 34) => {
      const arr = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const bx = (1 - t) * x0 + t * x1 + Math.sin(t * Math.PI) * bendX;
        const by = (1 - t) * y0 + t * y1;
        arr.push([bx, by]);
      }
      return arr;
    };

    // Delicate translucent water ripple ring around submerged reed stalks
    cctx.fillStyle = 'rgba(218, 252, 255, 0.65)';
    cctx.fillRect(18, 92, 60, 2);
    cctx.fillStyle = 'rgba(130, 232, 240, 0.42)';
    cctx.fillRect(24, 95, 48, 2);
    cctx.fillStyle = 'rgba(18, 72, 74, 0.32)';
    cctx.fillRect(28, 97, 40, 3);

    // Rich fanning reed blades with sleek chromatic dark-pine outlines (zero thick black!)
    drawReedArc(makeArc(38, 92, 14, 42, -7.0), 2.8, '#17331c', '#265c24', '#378030', '#58ad42');
    drawReedArc(makeArc(58, 92, 82, 46,  7.0), 2.8, '#17331c', '#265c24', '#378030', '#58ad42');
    drawReedArc(makeArc(44, 92, 34, 14, -3.5), 2.6, '#17331c', '#2c6b28', '#429136', '#6bc44f');
    drawReedArc(makeArc(53, 92, 63, 20,  3.8), 2.6, '#17331c', '#2c6b28', '#429136', '#6bc44f');
    drawReedArc(makeArc(48, 92, 49, 28,  1.2), 3.0, '#17331c', '#347c2d', '#4ea83e', '#80db5e');
    drawReedArc(makeArc(42, 92, 24, 56, -5.5), 2.6, '#17331c', '#347c2d', '#54b043', '#84e062');
    drawReedArc(makeArc(55, 92, 72, 58,  5.5), 2.6, '#17331c', '#347c2d', '#54b043', '#84e062');

    // Detailed velvety brown cattail seed heads with warm top-left highlight & slim stem spike
    const drawCattailHead = (cx, cy) => {
      cctx.fillStyle = '#331c0e';
      cctx.fillRect(cx - 5, cy - 11, 10, 22);
      cctx.fillRect(cx - 4, cy - 13, 8, 26);
      cctx.fillStyle = '#6e3a1c';
      cctx.fillRect(cx - 4, cy - 11, 8, 22);
      cctx.fillStyle = '#8f4f28';
      cctx.fillRect(cx - 3, cy - 10, 5, 20);
      cctx.fillStyle = '#b86c3b';
      cctx.fillRect(cx - 3, cy - 8, 2, 14);
      cctx.fillStyle = '#d48a55';
      cctx.fillRect(cx - 2, cy - 6, 1, 8);
      // Tapered green stem tip
      cctx.fillStyle = '#3e8c33';
      cctx.fillRect(cx - 1, cy - 19, 2, 6);
      cctx.fillStyle = '#74cf54';
      cctx.fillRect(cx - 1, cy - 18, 1, 4);
    };
    drawCattailHead(35, 26);
    drawCattailHead(61, 32);

    // 4. 32-Bit HD Veined Lily Pads + Layered Blooming Pink Lotus (104x72)
    const drawHDLilyPad = (ctx2, cx, cy, rx, ry, notchAngle = 0.35) => {
      // Soft dark-teal water contact shadow slightly offset ESE (+2, +3)
      ctx2.fillStyle = 'rgba(8, 46, 54, 0.34)';
      ctx2.beginPath();
      ctx2.ellipse(cx + 2, cy + 3.5, rx * 1.03, ry * 1.02, 0, 0, Math.PI * 2);
      ctx2.fill();

      for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++) {
        for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
          const dx = (x - cx) / rx;
          const dy = (y - cy) / ry;
          const d = Math.sqrt(dx * dx + dy * dy);
          let ang = Math.atan2(dy, dx) - notchAngle;
          while (ang > Math.PI) ang -= Math.PI * 2;
          while (ang < -Math.PI) ang += Math.PI * 2;
          const inNotch = Math.abs(ang) < 0.24 && d > 0.16;
          if (inNotch || d > 1.08) continue;

          if (d > 0.96 || (Math.abs(ang) < 0.30 && d > 0.20)) {
            ctx2.fillStyle = '#1d4727'; // Sleek 1px chromatic dark-emerald outline!
          } else {
            // Subtle radial leaf veins
            const vein = Math.abs(Math.sin(ang * 5.0)) < 0.12 && d > 0.22 && d < 0.85;
            if (vein) {
              ctx2.fillStyle = '#388531';
            } else if (dx * 0.7 + dy * 0.8 < -0.32) {
              ctx2.fillStyle = '#84de5f'; // Sunlit top-left highlight
            } else if (dx * 0.7 + dy * 0.8 < 0.28) {
              ctx2.fillStyle = '#5abf48'; // Lush mid emerald
            } else {
              ctx2.fillStyle = '#3b9134'; // Shaded lower-right rim
            }
          }
          ctx2.fillRect(x, y, 1, 1);
        }
      }
    };

    const lc = document.createElement('canvas');
    lc.width = 104;
    lc.height = 72;
    const lctx = lc.getContext('2d');
    lctx.imageSmoothingEnabled = false;

    drawHDLilyPad(lctx, 38, 42, 24, 13.5, 0.48);
    drawHDLilyPad(lctx, 73, 47, 19, 10.5, -0.58);

    // 32-Bit HD Multi-Petal Blooming Pink Lotus Blossom (crisp dark-magenta outline, glowing gold center!)
    const drawPetal = (cx, cy, rx, ry, ang, baseCol, hiCol) => {
      lctx.save();
      lctx.translate(cx, cy);
      lctx.rotate(ang);
      lctx.fillStyle = '#4a1b33';
      lctx.beginPath(); lctx.ellipse(0, 0, rx + 1.2, ry + 1.2, 0, 0, Math.PI * 2); lctx.fill();
      lctx.fillStyle = baseCol;
      lctx.beginPath(); lctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); lctx.fill();
      lctx.fillStyle = hiCol;
      lctx.beginPath(); lctx.ellipse(-rx * 0.15, -ry * 0.2, rx * 0.55, ry * 0.55, 0, 0, Math.PI * 2); lctx.fill();
      lctx.restore();
    };
    drawPetal(37, 25, 11, 5.5, -0.15, '#e05896', '#ff94c4');
    drawPetal(51, 25, 11, 5.5,  0.15, '#e05896', '#ff94c4');
    drawPetal(35, 21, 9.5, 5.0, -0.45, '#f272ad', '#ffb8d9');
    drawPetal(53, 21, 9.5, 5.0,  0.45, '#f272ad', '#ffb8d9');
    drawPetal(44, 18, 7.5, 7.5,  0.0,  '#ff8fc4', '#ffd9ec');
    drawPetal(44, 24, 10, 4.8,   0.0,  '#ff9ece', '#ffe6f2');
    lctx.fillStyle = '#ffd954';
    lctx.fillRect(41, 20, 6, 4);
    lctx.fillStyle = '#fff5b8';
    lctx.fillRect(42, 20, 3, 2);

    // 5. 32-Bit HD Twin Veined Lily Pads (80x52)
    const lp2 = document.createElement('canvas');
    lp2.width = 80;
    lp2.height = 52;
    const lp2ctx = lp2.getContext('2d');
    lp2ctx.imageSmoothingEnabled = false;
    drawHDLilyPad(lp2ctx, 29, 24, 19, 10.8, 0.38);
    drawHDLilyPad(lp2ctx, 57, 33, 14.5, 8.2, -0.72);

    // 6. 32-Bit HD Wooden Pier (256x120 — fine oak grain, warm sunlight bevels, mossy pilings & delicate water foam!)
    const dc = document.createElement('canvas');
    dc.width = 256;
    dc.height = 120;
    const dctx = dc.getContext('2d');
    dctx.imageSmoothingEnabled = false;
    const dpx = (x, y, w, h, col) => { dctx.fillStyle = col; dctx.fillRect(x, y, w, h); };

    const postXs = [32, 96, 160, 224];
    // 4 Submerged Oak Pilings with mossy wet base + delicate layered turquoise-white water foam
    postXs.forEach((px0) => {
      // Translucent ripple & crisp foam collar around piling waterline
      dpx(px0 - 8, 102, 28, 4, 'rgba(225, 253, 255, 0.78)');
      dpx(px0 - 4, 106, 20, 3, 'rgba(130, 232, 240, 0.50)');
      dpx(px0 - 11, 109, 34, 2, 'rgba(210, 250, 255, 0.34)');
      // Vertical timber piling (sleek dark umber 1px outline)
      dpx(px0, 66, 12, 38, '#2b170c');
      dpx(px0 + 1, 67, 10, 36, '#754223');
      dpx(px0 + 2, 67, 3, 32, '#995b34');
      dpx(px0 + 8, 67, 3, 34, '#593018');
      // Wet darkened waterline & subtle emerald algae moss
      dpx(px0 + 1, 92, 10, 11, '#442616');
      dpx(px0 + 2, 95, 4, 4, '#2f5e42');
    });

    // Horizontal Front Apron / Stringer Beam
    dpx(4, 62, 246, 11, '#2b170c');
    dpx(5, 63, 244, 9, '#6e3d20');
    dpx(5, 63, 244, 2, '#945630');
    dpx(5, 70, 244, 2, '#4f2a15');

    // Main Oak Plank Deck (16 finely grained 32-bit planks!)
    dpx(3, 14, 248, 50, '#2b170c');
    const numBoards = 16;
    const boardW = 15;
    for (let i = 0; i < numBoards; i++) {
      const bx = 6 + i * boardW;
      const baseShades = ['#b07042', '#bd7d4d', '#a36438', '#b87748'];
      const shade = baseShades[i % baseShades.length];
      dpx(bx, 16, boardW - 2, 46, shade);
      // Warm sunlit upper chamfer & lower shadow lip
      dpx(bx, 16, boardW - 2, 4, '#d99a68');
      dpx(bx, 16, boardW - 2, 1, '#ebb586');
      dpx(bx, 58, boardW - 2, 4, '#824b26');
      // Subtle woodgrain streaks & knots
      dpx(bx + 3, 24 + (i % 3) * 4, 1, 18, '#915730');
      dpx(bx + 8, 28 + ((i + 1) % 3) * 3, 1, 16, '#cf905e');
      if (i % 4 === 1) {
        dpx(bx + 5, 38, 3, 3, '#7d4825');
        dpx(bx + 6, 39, 1, 1, '#5e3318');
      }
      // Crisp iron nail heads top & bottom
      dpx(bx + 3, 20, 2, 2, '#422515');
      dpx(bx + 9, 20, 2, 2, '#422515');
      dpx(bx + 3, 55, 2, 2, '#422515');
      dpx(bx + 9, 55, 2, 2, '#422515');
      // Plank seam shadow
      dpx(bx + boardW - 2, 16, 2, 46, '#3d2212');
    }

    // 4 Back Mooring Bollards + 4 Front Mooring Bollards with warm end-grain caps!
    postXs.forEach((px0) => {
      // Back bollard
      dpx(px0 - 2, 2, 16, 17, '#2b170c');
      dpx(px0 - 1, 3, 14, 15, '#965a33');
      dpx(px0, 3, 5, 14, '#b57245');
      dpx(px0 - 1, 3, 14, 6, '#d9a775');
      dpx(px0 + 1, 4, 10, 3, '#edd0a4');
      // Front bollard
      dpx(px0 - 2, 48, 16, 20, '#2b170c');
      dpx(px0 - 1, 49, 14, 18, '#965a33');
      dpx(px0, 49, 5, 17, '#b57245');
      dpx(px0 - 1, 49, 14, 6, '#d9a775');
      dpx(px0 + 1, 50, 10, 3, '#edd0a4');
    });

    // 7. Crisp Pixel-Stepped Lantern Glow (Strict THREE.NearestFilter — zero blurry gradients!)
    const gc = document.createElement('canvas');
    gc.width = 32;
    gc.height = 32;
    const gctx = gc.getContext('2d');
    gctx.imageSmoothingEnabled = false;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const d = Math.hypot(x + 0.5 - 16, y + 0.5 - 16) / 15.5;
        if (d < 0.35) { gctx.fillStyle = 'rgba(255, 224, 130, 0.72)'; gctx.fillRect(x, y, 1, 1); }
        else if (d < 0.65) { gctx.fillStyle = 'rgba(255, 190, 90, 0.36)'; gctx.fillRect(x, y, 1, 1); }
        else if (d < 0.96 && ((x + y) % 2 === 0)) { gctx.fillStyle = 'rgba(255, 165, 65, 0.16)'; gctx.fillRect(x, y, 1, 1); }
      }
    }

    // 8. Crisp Pixel-Stepped Underwater Glint Aura (Strict THREE.NearestFilter!)
    const ac = document.createElement('canvas');
    ac.width = 32;
    ac.height = 20;
    const actx = ac.getContext('2d');
    actx.imageSmoothingEnabled = false;
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 32; x++) {
        const d = Math.hypot((x + 0.5 - 16) / 15, (y + 0.5 - 10) / 9);
        if (d < 0.45) { actx.fillStyle = 'rgba(255, 255, 255, 0.55)'; actx.fillRect(x, y, 1, 1); }
        else if (d < 0.82 && ((x + y) % 2 === 0)) { actx.fillStyle = 'rgba(255, 255, 255, 0.24)'; actx.fillRect(x, y, 1, 1); }
      }
    }
    const auraTex = canvasToPixelTexture(ac, 1, 1, false);

    // 9. Crisp 32-Bit HD 4-Point Sparkle Glint ('✦') for Water, Sunken Treasures & Rare Fish!
    const spc = document.createElement('canvas');
    spc.width = 24;
    spc.height = 24;
    const spctx = spc.getContext('2d');
    spctx.imageSmoothingEnabled = false;
    // Soft cyan-white outer diamond halo
    spctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    spctx.fillRect(11, 2, 2, 20);
    spctx.fillRect(2, 11, 20, 2);
    spctx.fillRect(8, 8, 8, 8);
    // Crisp bright 4-point star core
    spctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    spctx.fillRect(11, 4, 2, 16);
    spctx.fillRect(4, 11, 16, 2);
    spctx.fillRect(9, 9, 6, 6);
    spctx.fillStyle = '#ffffff';
    spctx.fillRect(10, 10, 4, 4);

    const ex = this.extra || {};

    // Compose a seamless 2-bay weathered oak pier directly from the hand-drawn Sheet 2 `wooden_pier` sprite!
    let customWoodenDock = { canvas: dc, texture: canvasToPixelTexture(dc), dataUrl: dc.toDataURL(), width: 256, height: 120 };
    if (ex.wooden_pier && ex.wooden_pier.canvas) {
      const src = ex.wooden_pier.canvas;
      const sw = src.width;
      const sh = src.height;
      // Stitch left 70% of wooden_pier (clean planks & pilings, no right bollard) + full wooden_pier (with right bollard)
      const leftSpan = Math.floor(sw * 0.68);
      const pw = leftSpan + sw;
      const ph = sh + 16; // extra 16px at bottom for subtle teal piling water-ripples
      const pc = document.createElement('canvas');
      pc.width = pw;
      pc.height = ph;
      const pctx = pc.getContext('2d');
      pctx.imageSmoothingEnabled = false;

      // Subtle translucent turquoise-teal water ripple rings beneath each piling (no harsh white bars!)
      const drawPilingRipple = (rx, ry) => {
        pctx.fillStyle = 'rgba(14, 72, 82, 0.34)';
        pctx.fillRect(rx - 22, ry - 2, 44, 6);
        pctx.fillStyle = 'rgba(182, 246, 248, 0.52)';
        pctx.fillRect(rx - 18, ry + 2, 36, 3);
        pctx.fillStyle = 'rgba(225, 253, 255, 0.42)';
        pctx.fillRect(rx - 12, ry + 5, 24, 2);
      };
      [34, 128, leftSpan + 34, leftSpan + 128, leftSpan + 228].forEach((rx) => {
        drawPilingRipple(rx, sh - 6);
      });

      // Draw left extension bay (anchored firmly into shoreline bank) + right main bay (with mooring bollard)
      pctx.drawImage(src, 0, 0, leftSpan, sh, 0, 0, leftSpan, sh);
      pctx.drawImage(src, 0, 0, sw, sh, leftSpan - 8, 0, sw, sh);

      customWoodenDock = {
        canvas: pc,
        texture: canvasToPixelTexture(pc, 1, 1, false),
        dataUrl: pc.toDataURL(),
        width: pw,
        height: ph,
      };
    }

    return {
      rowboat: ex.wooden_rowboat || { canvas: bc, texture: canvasToPixelTexture(bc), dataUrl: bc.toDataURL(), width: 104, height: 56 },
      buildStake: { canvas: sc, texture: canvasToPixelTexture(sc), dataUrl: sc.toDataURL(), width: 52, height: 56 },
      cattails: ex.cattails || { canvas: cc, texture: canvasToPixelTexture(cc), dataUrl: cc.toDataURL(), width: 96, height: 104 },
      lilyPadLotus: ex.lilypad_lotus || { canvas: lc, texture: canvasToPixelTexture(lc), dataUrl: lc.toDataURL(), width: 104, height: 72 },
      lilyPadPlain: ex.lilypad_plain || { canvas: lp2, texture: canvasToPixelTexture(lp2), dataUrl: lp2.toDataURL(), width: 80, height: 52 },
      woodenDock: customWoodenDock,
      radialGlow: { canvas: gc, texture: canvasToPixelTexture(gc), dataUrl: gc.toDataURL(), width: 96, height: 96 },
      fishAura: { canvas: ac, texture: auraTex, width: 64, height: 44 },
      sparkleStar: { canvas: spc, texture: canvasToPixelTexture(spc), dataUrl: spc.toDataURL(), width: 24, height: 24 },
    };
  }

  // =========================================================================
  // SHEET 1: FISH, DEEP-SEA BOSSES, TINY FRY, JUNK & ARTIFACTS
  // =========================================================================
  sliceSheet1(c1) {
    const W = c1.width;
    const H = c1.height;

    const band1 = SpriteAtlasSlicer.extractSpritesFromRect(c1, 0, H * 0.004, W, H * 0.103, { mergeGap: 3 });
    const band2 = SpriteAtlasSlicer.extractSpritesFromRect(c1, 0, H * 0.113, W, H * 0.106, { mergeGap: 3 });
    const band3 = SpriteAtlasSlicer.extractSpritesFromRect(c1, 0, H * 0.225, W, H * 0.102, { mergeGap: 4 });

    // Band 4: 7 Major Deep-Water Giants & Bosses left-to-right across exact column spans
    const bossSpans = [
      [0.003, 0.186], // [0] Giant black shark/catfish silhouette
      [0.190, 0.250], // [1] Striped bass
      [0.252, 0.375], // [2] Long brown catfish
      [0.377, 0.499], // [3] Large grey carp
      [0.501, 0.686], // [4] Dark bioluminescent-ribbed leviathan catfish (Ancient)
      [0.688, 0.873], // [5] Full fish skeleton fossil (Relic)
      [0.876, 0.997], // [6] Glowing-teal deep-sea angler monster (Ancient)
    ];
    const band4Bosses = bossSpans.map(([x0, x1]) =>
      SpriteAtlasSlicer.cropRect(c1, W * x0, H * 0.333, W * (x1 - x0), H * 0.216, true)
    );

    // 2 Tiny Fry sitting beneath slots [1] and [2]
    const band4Fry = SpriteAtlasSlicer.extractSpritesFromRect(
      c1,
      W * 0.04,
      H * 0.556,
      W * 0.30,
      H * 0.102,
      { mergeGap: 3 }
    );

    const band5Junk = SpriteAtlasSlicer.extractSpritesFromRect(c1, 0, H * 0.665, W, H * 0.106, { mergeGap: 4 });
    const band6Artifacts = SpriteAtlasSlicer.extractSpritesFromRect(c1, 0, H * 0.777, W, H * 0.106, { mergeGap: 4 });
    const band7Artifacts = SpriteAtlasSlicer.extractSpritesFromRect(c1, 0, H * 0.888, W, H * 0.108, { mergeGap: 4 });

    return {
      band1,
      band2,
      band3,
      band4Bosses,
      band4Fry,
      band5Junk,
      artifacts: [...band6Artifacts, ...band7Artifacts],
    };
  }

  buildLootCatalog() {
    this.lootCatalog = [];
    const rarityIdxById = (id) => Math.max(0, RARITY_TIERS.findIndex((r) => r.id === id));

    const registerGroup = (sprites, metaList, category = 'fish', defaultRarity = 'common', forceTiny = false) => {
      sprites.forEach((spr, idx) => {
        const meta = metaList[idx] || [`Specimen #${idx + 1}`, 1.2, 15, defaultRarity];
        const [name, baseWeight, baseGold, fourth, fifth, sixth] = meta;
        const rarityId = category === 'junk' ? 'junk' : category === 'artifact' ? 'artifact' : (fourth || defaultRarity);
        this.lootCatalog.push({
          id: `${category}_${this.lootCatalog.length}_${idx}`,
          name,
          category, // 'fish' | 'junk' | 'artifact'
          biomeId: category === 'fish' ? getFishBiomeId({ name, category, rarityId }) : null,
          artifactRole: category === 'artifact' ? (fourth || 'treasure') : null, // 'key' | 'chest' | 'map' | 'treasure'
          scrapYield: category === 'junk' ? (fourth || 2) : 0,
          rainBoost: category === 'fish' ? Boolean(fifth) : false,
          nightBoost: category === 'fish' ? Boolean(sixth) : false,
          rarityId,
          rarityIndex: rarityIdxById(rarityId),
          baseWeight: baseWeight || 1.0,
          baseGold: baseGold || 10,
          forceTiny,
          sprite: spr,
        });
      });
    };

    registerGroup(this.sheet1.band1, SHEET1_BAND1_NAMES, 'fish', 'common');
    registerGroup(this.sheet1.band2, SHEET1_BAND2_NAMES, 'fish', 'rare');
    registerGroup(this.sheet1.band3, SHEET1_BAND3_NAMES, 'fish', 'epic');
    registerGroup(this.sheet1.band4Bosses, SHEET1_BAND4_BOSS_NAMES, 'fish', 'legendary');
    registerGroup(this.sheet1.band4Fry, SHEET1_BAND4_FRY_NAMES, 'fish', 'common', true);
    registerGroup(this.sheet1.band5Junk, SHEET1_BAND5_JUNK_NAMES, 'junk', 'junk');

    // Register the 15 Grounded Low-Level Coastal Relics as the primary `artifact` (Coastal Find) pool!
    const lowRelicMap = this.lowRelics || {};
    const artifactTier = RARITY_TIERS.find((t) => t.id === 'artifact') || RARITY_TIERS[5];
    const artifactIdx = rarityIdxById('artifact');
    let registeredLowRelics = 0;
    LOW_LEVEL_RELICS_LOOT.forEach(([key, name, baseWeight, baseGold, role]) => {
      const spr = lowRelicMap[key];
      if (!spr) return;
      registeredLowRelics++;
      this.lootCatalog.push({
        id: `low_${key}`,
        name,
        category: 'artifact',
        artifactRole: role || 'treasure',
        scrapYield: 0,
        rainBoost: false,
        nightBoost: false,
        rarityId: 'artifact',
        rarityName: artifactTier.name,
        rarityColor: artifactTier.color,
        rarityIndex: artifactIdx,
        stars: artifactTier.stars,
        baseWeight,
        baseGold,
        forceTiny: false,
        sprite: spr,
      });
    });

    // Fall back to Sheet 1 artifacts ONLY if low-relic PNGs failed to load
    if (registeredLowRelics === 0) {
      registerGroup(this.sheet1.artifacts, SHEET1_ARTIFACTS_NAMES, 'artifact', 'artifact');
    }

    // Register 18 Bespoke Biome-Themed Fish (Common / Uncommon / Rare for each of the 6 biomes)
    const bfMap = this.biomeFish || {};
    BIOME_THEMED_FISH_LOOT.forEach(([key, name, baseWeight, baseGold, rarityId, biomeId, rainBoost, nightBoost]) => {
      const spr = bfMap[key];
      if (!spr) return;
      const tier = RARITY_TIERS.find((t) => t.id === rarityId) || RARITY_TIERS[1];
      const rIdx = RARITY_TIERS.findIndex((t) => t.id === tier.id);
      this.lootCatalog.push({
        id: `bf_${key}`,
        name,
        category: 'fish',
        biomeId,
        artifactRole: null,
        scrapYield: 0,
        rainBoost: Boolean(rainBoost),
        nightBoost: Boolean(nightBoost),
        rarityId: tier.id,
        rarityName: tier.name,
        rarityColor: tier.color,
        rarityIndex: rIdx >= 0 ? rIdx : 1,
        stars: tier.stars,
        baseWeight,
        baseGold,
        forceTiny: false,
        sprite: spr,
      });
    });

    // Register ALL 56 New Cosmic / Biome / Relic / Boss Catches from `./assets/cosmic/`!
    const cos = this.cosmic || {};
    const registerCosmic = (key, name, baseWeight, baseGold, rarityId, category, extraMeta = {}) => {
      const spr = cos[key];
      if (!spr) return;
      const tier = RARITY_TIERS.find((t) => t.id === rarityId) || RARITY_TIERS[1];
      const rIdx = RARITY_TIERS.findIndex((t) => t.id === tier.id);
      this.lootCatalog.push({
        id: `cosmic_${key}`,
        name,
        category,
        biomeId: category === 'fish' ? getFishBiomeId({ name, category, rarityId: tier.id }) : null,
        sprite: spr,
        baseWeight,
        baseGold,
        rarityId: tier.id,
        rarityName: tier.name,
        rarityColor: tier.color,
        rarityIndex: rIdx,
        stars: tier.stars,
        difficulty: tier.difficulty,
        fightTime: tier.fightTime,
        minZone: tier.minZone,
        isTinyFry: false,
        rainFavorite: false,
        nightFavorite: rIdx >= 10,
        scrapYield: 0,
        artifactRole: extraMeta.artifactRole || null,
        biomeAffinity: extraMeta.biomeId || null,
      });
    };

    COSMIC_TRANSCENDENT_LOOT.forEach(([key, name, w, g, rId]) => {
      registerCosmic(key, name, w, g, rId, 'fish');
    });
    BIOME_UNIQUE_FISH_LOOT.forEach(([key, name, w, g, rId, bId]) => {
      registerCosmic(key, name, w, g, rId, 'fish', { biomeId: bId });
    });
    CURSED_RELICS_LOOT.forEach(([key, name, w, g, rId, role]) => {
      registerCosmic(key, name, w, g, rId, 'artifact', { artifactRole: role });
    });
    BOSS_LEVIATHANS_LOOT.forEach(([key, name, w, g, rId]) => {
      registerCosmic(key, name, w, g, rId, 'fish');
    });
  }

  // =========================================================================
  // SHEET 2: WORLD TILES, PIER, RIFT PORTAL, HUB PROPS, RIGS & SHADOWS
  // =========================================================================
  sliceSheet2(c2) {
    const W = c2.width;
    const H = c2.height;

    // 1. Top-Left Tile Block (inset cleanly inside grid lines so tiles repeat with zero dark seams!)
    const colSpans = [
      [23 / 1376, 97 / 1376],    // [0] Seamless Grass
      [110 / 1376, 183 / 1376],  // [1] Path curve 1
      [196 / 1376, 270 / 1376],  // [2] Path curve 2 / shore cove
      [283 / 1376, 358 / 1376],  // [3] Stone shoreline border
      [371 / 1376, 422 / 1376],  // [4] Shallow water edge
    ];
    const rowSpans = [
      [19 / 768, 94 / 768],
      [107 / 768, 179 / 768],
    ];
    const tiles = [];
    for (const [y0, y1] of rowSpans) {
      for (const [x0, x1] of colSpans) {
        tiles.push(
          SpriteAtlasSlicer.cropRect(c2, W * x0, H * y0, W * (x1 - x0), H * (y1 - y0), false, 1, 1, { purify: false })
        );
      }
    }

    // Remove the flat blue water corner on Shoreline Border tiles (tiles[3] & tiles[8]) so they blend organically over animated water!
    [tiles[3], tiles[8]].forEach((stTile) => {
      if (!stTile) return;
      const tctx = stTile.canvas.getContext('2d', { willReadFrequently: true });
      const tw = stTile.canvas.width;
      const th = stTile.canvas.height;
      const imgD = tctx.getImageData(0, 0, tw, th);
      const d = imgD.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        // Water pixels in shoreline tile have dominant blue (B > R + 28 && B > G + 8)
        if (b > r + 28 && b > g + 6) {
          d[i + 3] = 0;
        }
      }
      tctx.putImageData(imgD, 0, 0);
      stTile.texture = canvasToPixelTexture(stTile.canvas);
    });

    // Make seamless repeating textures for Grass & Water (mirror-blended edges eliminate any 1px tile line!)
    const makeSeamlessTile = (srcCanvas, repX, repY) => {
      const sw = srcCanvas.width;
      const sh = srcCanvas.height;
      const sc = document.createElement('canvas');
      sc.width = sw * 2;
      sc.height = sh * 2;
      const sctx = sc.getContext('2d');
      sctx.imageSmoothingEnabled = false;
      sctx.drawImage(srcCanvas, 0, 0);
      sctx.save(); sctx.translate(sw * 2, 0); sctx.scale(-1, 1); sctx.drawImage(srcCanvas, 0, 0); sctx.restore();
      sctx.save(); sctx.translate(0, sh * 2); sctx.scale(1, -1); sctx.drawImage(srcCanvas, 0, 0); sctx.restore();
      sctx.save(); sctx.translate(sw * 2, sh * 2); sctx.scale(-1, -1); sctx.drawImage(srcCanvas, 0, 0); sctx.restore();
      return canvasToPixelTexture(sc, repX, repY);
    };

    const grassTileRepeat = makeSeamlessTile(tiles[0].canvas, 5, 5);
    const waterTileRepeat = makeSeamlessTile(tiles[4].canvas, 5, 5);

    // 2. Top-Center Modular Wooden Pier
    const pierBridgeVert = SpriteAtlasSlicer.cropRect(c2, W * (446 / 1376), H * (9 / 768), W * (75 / 1376), H * (186 / 768), true);
    const pierPlankPanel = SpriteAtlasSlicer.cropRect(c2, W * (523 / 1376), H * (11 / 768), W * (48 / 1376), H * (86 / 768), true);
    const pierDeckHoriz = SpriteAtlasSlicer.cropRect(c2, W * (572 / 1376), H * (11 / 768), W * (177 / 1376), H * (90 / 768), true);
    const pierSupportSingle = SpriteAtlasSlicer.cropRect(c2, W * (523 / 1376), H * (104 / 768), W * (78 / 1376), H * (88 / 768), true);
    const pierSupportWide = SpriteAtlasSlicer.cropRect(c2, W * (614 / 1376), H * (104 / 768), W * (135 / 1376), H * (88 / 768), true);

    // 3. Top-Right Rift Portal Arch, Monolith (with glowing cyan runes!) & 3x2 Swirling Cosmic Vortex (6 frames)
    const portalArchRaw = SpriteAtlasSlicer.cropRect(
      c2, W * (776 / 1376), H * (12 / 768), W * (178 / 1376), H * (184 / 768),
      true, 1, 1, { keepMultiPart: true }
    );
    const runeMonolithRaw = SpriteAtlasSlicer.cropRect(
      c2, W * (986 / 1376), H * (30 / 768), W * (64 / 1376), H * (166 / 768), true
    );

    // Illuminate the engraved runes on the Rift Portal Arch & flanking Monoliths in arcane cyan (like concept art!)
    const illuminateStoneRunes = (spr, isMonolith = false) => {
      if (!spr?.canvas) return spr;
      const rc = document.createElement('canvas');
      rc.width = spr.canvas.width;
      rc.height = spr.canvas.height;
      const rctx = rc.getContext('2d', { willReadFrequently: true });
      rctx.imageSmoothingEnabled = false;
      rctx.drawImage(spr.canvas, 0, 0);
      const id = rctx.getImageData(0, 0, rc.width, rc.height);
      const d = id.data;
      const rw = rc.width, rh = rc.height;

      for (let y = Math.floor(rh * (isMonolith ? 0.14 : 0.16)); y < Math.floor(rh * (isMonolith ? 0.78 : 0.72)); y++) {
        for (let x = Math.floor(rw * 0.12); x < Math.floor(rw * 0.88); x++) {
          const i = (y * rw + x) * 4;
          if (d[i + 3] < 200) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const isRuneStroke =
            (g > r + 14 && g > 125 && b > 105 && r < 165) ||
            (isMonolith && r > 158 && g > 170 && b > 150 && g - r >= 6);
          if (isRuneStroke) {
            d[i] = 115;
            d[i + 1] = 244;
            d[i + 2] = 255;
          }
        }
      }
      rctx.putImageData(id, 0, 0);
      return {
        ...spr,
        canvas: rc,
        texture: canvasToPixelTexture(rc),
        dataUrl: rc.toDataURL(),
      };
    };

    const portalArch = illuminateStoneRunes(portalArchRaw, false);
    const runeMonolith = illuminateStoneRunes(runeMonolithRaw, true);

    const vortexFrames = [];
    const vxCols = [
      [1072 / 1376, 1167 / 1376],
      [1169 / 1376, 1263 / 1376],
      [1265 / 1376, 1364 / 1376],
    ];
    const vyRows = [
      [6 / 768, 102 / 768],
      [103 / 768, 199 / 768],
    ];
    for (const [vy0, vy1] of vyRows) {
      for (const [vx0, vx1] of vxCols) {
        vortexFrames.push(
          SpriteAtlasSlicer.cropRect(
            c2, W * vx0, H * vy0, W * (vx1 - vx0), H * (vy1 - vy0),
            false, 1, 1, { keepMultiPart: true, preserveSoftGlow: true }
          )
        );
      }
    }

    // Warm sunlit storybook color-harmony helper so cabin, pines, rocks & bushes share ONE unified palette!
    const harmonizeWorldProp = (spr, { warmHi = 1.04, shadowCool = 0.96, sat = 1.06 } = {}) => {
      if (!spr?.canvas) return spr;
      const hc = document.createElement('canvas');
      hc.width = spr.canvas.width;
      hc.height = spr.canvas.height;
      const hctx = hc.getContext('2d', { willReadFrequently: true });
      hctx.imageSmoothingEnabled = false;
      hctx.drawImage(spr.canvas, 0, 0);
      const id = hctx.getImageData(0, 0, hc.width, hc.height);
      const d = id.data;
      const hw = hc.width, hh = hc.height;
      for (let y = 0; y < hh; y++) {
        // Gentle vertical grounding fade at the very bottom 5% of base pixels so props nestle naturally into grass/soil!
        const bottomShade = y > hh * 0.93 ? 1.0 - ((y - hh * 0.93) / (hh * 0.07)) * 0.14 : 1.0;
        for (let x = 0; x < hw; x++) {
          const i = (y * hw + x) * 4;
          if (d[i + 3] < 140) continue;
          let r = d[i], g = d[i + 1], b = d[i + 2];
          const avg = (r + g + b) / 3;
          if (avg < 38) continue; // Keep crisp dark outlines untouched
          // Subtle saturation + warm sunlit highlight / cool shadow cohesion
          r = avg + (r - avg) * sat;
          g = avg + (g - avg) * sat;
          b = avg + (b - avg) * sat;
          if (avg > 115) {
            r *= warmHi;
            g *= 1.0 + (warmHi - 1.0) * 0.55;
            b *= 1.0 - (warmHi - 1.0) * 0.25;
          } else {
            r *= shadowCool;
            b *= 1.0 + (1.0 - shadowCool) * 0.55;
          }
          d[i] = Math.max(0, Math.min(255, Math.round(r * bottomShade)));
          d[i + 1] = Math.max(0, Math.min(255, Math.round(g * bottomShade)));
          d[i + 2] = Math.max(0, Math.min(255, Math.round(b * bottomShade)));
        }
      }
      hctx.putImageData(id, 0, 0);
      return {
        ...spr,
        canvas: hc,
        texture: canvasToPixelTexture(hc),
        dataUrl: hc.toDataURL(),
      };
    };

    // 4. Upper-Middle Band: Cabin, Trophy Board, Pines, Bushes/Flowers, Boulders, Lampposts, Crates/Barrels
    const cabinFront = harmonizeWorldProp(
      SpriteAtlasSlicer.cropRect(c2, W * (10 / 1376), H * (198 / 768), W * (140 / 1376), H * (168 / 768), true),
      { warmHi: 1.07, shadowCool: 0.95, sat: 1.10 }
    );
    const cabinSide = harmonizeWorldProp(
      SpriteAtlasSlicer.cropRect(c2, W * (152 / 1376), H * (204 / 768), W * (122 / 1376), H * (162 / 768), true),
      { warmHi: 1.07, shadowCool: 0.95, sat: 1.10 }
    );
    const trophyBoard = SpriteAtlasSlicer.cropRect(c2, W * (276 / 1376), H * (272 / 768), W * (86 / 1376), H * (94 / 768), true);

    const pineTrees = [
      harmonizeWorldProp(SpriteAtlasSlicer.cropRect(c2, W * (370 / 1376), H * (198 / 768), W * (92 / 1376), H * (168 / 768), true), { warmHi: 1.04, sat: 1.08 }),
      harmonizeWorldProp(SpriteAtlasSlicer.cropRect(c2, W * (465 / 1376), H * (212 / 768), W * (78 / 1376), H * (154 / 768), true), { warmHi: 1.04, sat: 1.08 }),
    ];

    const foliage = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (546 / 1376), H * (216 / 768), W * (144 / 1376), H * (150 / 768),
      { mergeGap: 2, sortMode: 'grid', rowTolerance: 36 }
    ).map((f) => harmonizeWorldProp(f, { warmHi: 1.05, sat: 1.09 }));

    const boulders = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (692 / 1376), H * (216 / 768), W * (148 / 1376), H * (150 / 768),
      { mergeGap: 2, sortMode: 'grid', rowTolerance: 36 }
    ).map((b) => harmonizeWorldProp(b, { warmHi: 1.06, shadowCool: 0.95, sat: 1.04 }));

    // Slice clean lamppost [0], lit lamppost [2], and wooden signpost [3]!
    // Note: Sheet 2's middle lamppost (x=922..988) had a muddy semi-transparent brown circle baked over the dark sheet bg,
    // so we craft a crystal-clean warm-lit version directly from clean lamppost [0] with zero muddy circle!
    const cleanLampUnlit = SpriteAtlasSlicer.cropRect(c2, W * (858 / 1376), H * (216 / 768), W * (62 / 1376), H * (148 / 768), true);
    const cleanLampBright = SpriteAtlasSlicer.cropRect(c2, W * (989 / 1376), H * (216 / 768), W * (48 / 1376), H * (148 / 768), true);
    const signPostSpr = SpriteAtlasSlicer.cropRect(c2, W * (1038 / 1376), H * (242 / 768), W * (66 / 1376), H * (122 / 768), true);

    const cleanWarmLitLamp = (() => {
      const lc = document.createElement('canvas');
      lc.width = cleanLampUnlit.canvas.width;
      lc.height = cleanLampUnlit.canvas.height;
      const lctx = lc.getContext('2d', { willReadFrequently: true });
      lctx.imageSmoothingEnabled = false;
      lctx.drawImage(cleanLampUnlit.canvas, 0, 0);
      // Warm up the interior glass panes of the hanging lantern (cool grey glass -> warm golden flame!)
      const id = lctx.getImageData(0, 0, lc.width, lc.height);
      const px = id.data;
      for (let y = Math.floor(lc.height * 0.14); y < Math.floor(lc.height * 0.48); y++) {
        for (let x = Math.floor(lc.width * 0.42); x < lc.width - 1; x++) {
          const i = (y * lc.width + x) * 4;
          if (px[i + 3] < 200) continue;
          const r = px[i], g = px[i + 1], b = px[i + 2];
          // Glass pane pixels inside the iron cage are neutral/cool grey-blue (b >= r && r > 55)
          if (b >= r - 4 && g > 55 && r > 45) {
            const bright = (r + g + b) / (3 * 255);
            px[i] = Math.min(255, Math.round(235 + bright * 20));
            px[i + 1] = Math.min(255, Math.round(165 + bright * 75));
            px[i + 2] = Math.min(255, Math.round(65 + bright * 55));
          }
        }
      }
      lctx.putImageData(id, 0, 0);
      return {
        canvas: lc,
        texture: canvasToPixelTexture(lc),
        dataUrl: lc.toDataURL(),
        width: lc.width,
        height: lc.height,
      };
    })();

    const lamppostsAndSign = [
      cleanLampUnlit,
      cleanWarmLitLamp,
      cleanLampBright,
      signPostSpr,
    ];

    const cratesAndBarrels = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (1116 / 1376), H * (214 / 768), W * (250 / 1376), H * (152 / 768),
      { mergeGap: 4, sortMode: 'grid', rowTolerance: 36 }
    );

    // 5. Lower-Middle Band: 3 Pier Winch Rigs, 3 Buoys, 3 Drones, 2 Small Bobbers, Water Splashes & Ripples
    const winchRigs = [
      SpriteAtlasSlicer.cropRect(c2, W * (16 / 1376), H * (374 / 768), W * (102 / 1376), H * (118 / 768), true),
      SpriteAtlasSlicer.cropRect(c2, W * (162 / 1376), H * (374 / 768), W * (106 / 1376), H * (118 / 768), true),
      SpriteAtlasSlicer.cropRect(c2, W * (322 / 1376), H * (374 / 768), W * (104 / 1376), H * (118 / 768), true),
    ];

    const buoys = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (436 / 1376), H * (392 / 768), W * (174 / 1376), H * (100 / 768),
      { mergeGap: 5 }
    );

    const drones = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (612 / 1376), H * (380 / 768), W * (284 / 1376), H * (112 / 768),
      { mergeGap: 5 }
    );

    const smallBobbers = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (915 / 1376), H * (410 / 768), W * (95 / 1376), H * (78 / 768),
      { mergeGap: 4 }
    );

    const splashesAndRipples = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (1012 / 1376), H * (382 / 768), W * (354 / 1376), H * (112 / 768),
      { mergeGap: 9, keepMultiPart: true, preserveSoftGlow: true }
    );

    // 6. Bottom Band: 12 Progressive Fish Shadows + 4 Ethereal Deep Shadows + Giant 6-Eyed Sea Serpent!
    const fishShadowsLeft = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (14 / 1376), H * (502 / 768), W * (638 / 1376), H * (262 / 768),
      { mergeGap: 5, minWidth: 18, minHeight: 10, sortMode: 'grid', rowTolerance: 36, keepMultiPart: true, preserveSoftGlow: true }
    );

    const etherealShadows = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (680 / 1376), H * (502 / 768), W * (352 / 1376), H * (262 / 768),
      { mergeGap: 6, minWidth: 22, minHeight: 14, sortMode: 'grid', rowTolerance: 48, keepMultiPart: true, preserveSoftGlow: true }
    );

    const seaSerpentBoss = SpriteAtlasSlicer.cropRect(
      c2, W * (1052 / 1376), H * (496 / 768), W * (316 / 1376), H * (268 / 768),
      true, 1, 1, { keepMultiPart: true, preserveSoftGlow: true }
    );

    return {
      tiles,
      grassTileRepeat,
      waterTileRepeat,
      pier: {
        bridgeVert: pierBridgeVert,
        plankPanel: pierPlankPanel,
        deckHoriz: pierDeckHoriz,
        supportSingle: pierSupportSingle,
        supportWide: pierSupportWide,
      },
      portal: {
        arch: portalArch,
        monolith: runeMonolith,
        // Frame [5] on Sheet 2 is the dim/inactive portal state; loop frames 0..4 so the bright swirl never disappears!
        vortexFrames: vortexFrames.slice(0, 5),
      },
      props: {
        cabinFront,
        cabinSide,
        trophyBoard,
        pineTrees,
        foliage,
        boulders,
        lamppostsAndSign,
        cratesAndBarrels,
        fishFilledCrate: cratesAndBarrels[cratesAndBarrels.length - 1] || cratesAndBarrels[0],
        emptyCrate: cratesAndBarrels[0],
      },
      autoFisher: {
        winchRigs,
        buoys,
        drones,
        smallBobbers,
        splashesAndRipples,
      },
      shadows: {
        progressive: fishShadowsLeft,
        ethereal: etherealShadows,
        seaSerpent: seaSerpentBoss,
      },
    };
  }

  // =========================================================================
  // SHEET 3: CHARACTER ANIMATIONS, TENSION BAR UI, UPGRADES, BAITS & VFX
  // =========================================================================
  sliceSheet3(c3) {
    const W = c3.width;
    const H = c3.height;

    const extractGroupGrid = (x0f, x1f, y0f, y1f, mergeGap = 4) =>
      SpriteAtlasSlicer.extractSpritesFromRect(
        c3, W * x0f, H * y0f, W * (x1f - x0f), H * (y1f - y0f),
        { mergeGap, minWidth: 10, minHeight: 12, sortMode: 'grid', rowTolerance: 42 }
      );

    // Band 1: Fisherman Player Animations (y = 68..239 / 768)
    const b1Y0 = 68 / 768;
    const b1Y1 = 239 / 768;
    const walkDown = extractGroupGrid(12 / 1376, 172 / 1376, b1Y0, b1Y1);
    const walkUp = extractGroupGrid(175 / 1376, 338 / 1376, b1Y0, b1Y1);
    // Note: Sheet 3's "WALK LEFT/RIGHT" sprites face LEFT natively, so mirror them for WALK RIGHT!
    const walkLeftRaw = extractGroupGrid(342 / 1376, 576 / 1376, b1Y0, b1Y1);
    const walkLeft = walkLeftRaw.slice(0, 4);
    const castingRod = extractGroupGrid(586 / 1376, 852 / 1376, b1Y0, b1Y1, 5);
    const reelingRod = extractGroupGrid(856 / 1376, 1122 / 1376, b1Y0, b1Y1, 5);

    const triumphPoses = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (1126 / 1376), H * b1Y0, W * (162 / 1376), H * (b1Y1 - b1Y0),
      { mergeGap: 4, minWidth: 14, minHeight: 24, sortMode: 'x' }
    );
    const triumphStarburst = SpriteAtlasSlicer.cropRect(
      c3, W * (1292 / 1376), H * (156 / 768), W * (72 / 1376), H * (82 / 768), true
    );

    // Pre-generate horizontally mirrored WALK LEFT frames so scale/UV stays crisp
    const mirrorSprite = (spr) => {
      const mc = document.createElement('canvas');
      mc.width = spr.canvas.width;
      mc.height = spr.canvas.height;
      const mctx = mc.getContext('2d');
      mctx.imageSmoothingEnabled = false;
      mctx.translate(mc.width, 0);
      mctx.scale(-1, 1);
      mctx.drawImage(spr.canvas, 0, 0);
      return {
        canvas: mc,
        texture: canvasToPixelTexture(mc),
        dataUrl: mc.toDataURL(),
        width: mc.width,
        height: mc.height,
      };
    };
    const walkRight = walkLeft.map(mirrorSprite);

    // Band 2: Tension Bar UI, Exclamation Popups, Level Up Ribbons, Hearts & Coins
    // Extract exact metallic-wood horizontal Tension Bar Frame, Swimming Fish Cursor, Red Danger Triangle, Vertical Gauge, and Reel Icon!
    const tensionFrameRaw = SpriteAtlasSlicer.cropRect(
      c3, W * (32 / 1376), H * (324 / 768), W * (382 / 1376), H * (92 / 768), true
    );
    // Slice the green fish cursor & red danger triangle right out of the Sheet 3 tension bar demo!
    const tensionFishCursor = SpriteAtlasSlicer.cropRect(
      c3, W * (178 / 1376), H * (352 / 768), W * (68 / 1376), H * (38 / 768), true
    );
    const tensionDangerTri = SpriteAtlasSlicer.cropRect(
      c3, W * (356 / 1376), H * (353 / 768), W * (34 / 1376), H * (34 / 768), true
    );
    const tensionVertGauge = SpriteAtlasSlicer.cropRect(
      c3, W * (420 / 1376), H * (316 / 768), W * (34 / 1376), H * (112 / 768), true
    );
    const tensionReelIcon = SpriteAtlasSlicer.cropRect(
      c3, W * (464 / 1376), H * (344 / 768), W * (56 / 1376), H * (62 / 768), true
    );

    // Clean the interior track of tensionFrameRaw so the live green zone & fish cursor glide cleanly inside the real Sheet 3 frame
    const cleanTensionFrame = (() => {
      const fc = document.createElement('canvas');
      fc.width = tensionFrameRaw.canvas.width;
      fc.height = tensionFrameRaw.canvas.height;
      const fctx = fc.getContext('2d');
      fctx.imageSmoothingEnabled = false;
      fctx.drawImage(tensionFrameRaw.canvas, 0, 0);
      const bx = Math.round(fc.width * 0.035);
      const by = Math.round(fc.height * 0.16);
      const bw = Math.round(fc.width * 0.93);
      const bh = Math.round(fc.height * 0.68);
      fctx.fillStyle = '#264037';
      fctx.fillRect(bx, by, bw, bh);
      return {
        canvas: fc,
        dataUrl: fc.toDataURL(),
        width: fc.width,
        height: fc.height,
      };
    })();

    // Exclamation Popups & Badges
    const alertRed = SpriteAtlasSlicer.cropRect(c3, W * (574 / 1376), H * (308 / 768), W * (92 / 1376), H * (76 / 768), true);
    const alertYellow = SpriteAtlasSlicer.cropRect(c3, W * (674 / 1376), H * (308 / 768), W * (90 / 1376), H * (76 / 768), true);
    const alertBlue = SpriteAtlasSlicer.cropRect(c3, W * (770 / 1376), H * (308 / 768), W * (90 / 1376), H * (76 / 768), true);

    const badgeHold = SpriteAtlasSlicer.cropRect(c3, W * (570 / 1376), H * (384 / 768), W * (96 / 1376), H * (50 / 768), true);
    const badgeHit = SpriteAtlasSlicer.cropRect(c3, W * (672 / 1376), H * (384 / 768), W * (92 / 1376), H * (50 / 768), true);
    const badgePull = SpriteAtlasSlicer.cropRect(c3, W * (768 / 1376), H * (384 / 768), W * (94 / 1376), H * (50 / 768), true);

    const levelUpBlue = SpriteAtlasSlicer.cropRect(c3, W * (880 / 1376), H * (308 / 768), W * (168 / 1376), H * (68 / 768), true);
    const levelUpRed = SpriteAtlasSlicer.cropRect(c3, W * (880 / 1376), H * (376 / 768), W * (168 / 1376), H * (60 / 768), true);

    // HUD Individual Hearts, Coins & Backpack (sliced per-heart so adjacent 1px hearts never merge into a strip!)
    const heartFull = SpriteAtlasSlicer.cropRect(c3, W * (1090 / 1376), H * (310 / 768), W * (26 / 1376), H * (28 / 768), true);
    const heartHalf = SpriteAtlasSlicer.cropRect(c3, W * (1168 / 1376), H * (338 / 768), W * (26 / 1376), H * (28 / 768), true);
    const heartEmpty = SpriteAtlasSlicer.cropRect(c3, W * (1222 / 1376), H * (310 / 768), W * (26 / 1376), H * (28 / 768), true);
    const hudCoins = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (1088 / 1376), H * (365 / 768), W * (270 / 1376), H * (36 / 768), { mergeGap: 2 }
    );

    // Band 3: Equipment Icons (Rods, Reels, Hooks, Lines), Baits & Lures, Auto-Fisher Status Overlays
    const rods = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (14 / 1376), H * (510 / 768), W * (286 / 1376), H * (96 / 768), { mergeGap: 3 }
    );
    const reels = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (302 / 1376), H * (510 / 768), W * (122 / 1376), H * (96 / 768),
      { mergeGap: 2, sortMode: 'grid', rowTolerance: 28 }
    );
    const hooks = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (426 / 1376), H * (510 / 768), W * (120 / 1376), H * (96 / 768),
      { mergeGap: 3, sortMode: 'grid', rowTolerance: 28 }
    );
    const lines = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (548 / 1376), H * (510 / 768), W * (62 / 1376), H * (96 / 768),
      { mergeGap: 2, sortMode: 'grid', rowTolerance: 28 }
    );

    const baits = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (618 / 1376), H * (510 / 768), W * (486 / 1376), H * (96 / 768), { mergeGap: 4 }
    );

    const autoOverlays = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (1124 / 1376), H * (510 / 768), W * (238 / 1376), H * (96 / 768),
      { mergeGap: 4, sortMode: 'grid', rowTolerance: 28 }
    );

    // Band 4: Water Splash & Ripples (6 frames), Bobber Indicators, Spacebar/E Prompt & Sparkles
    const waterSplashFrames = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (12 / 1376), H * (682 / 768), W * (492 / 1376), H * (84 / 768),
      { mergeGap: 6, keepMultiPart: true, preserveSoftGlow: true }
    );
    const bobberIndicators = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (530 / 1376), H * (682 / 768), W * (446 / 1376), H * (84 / 768),
      { mergeGap: 5, keepMultiPart: true, preserveSoftGlow: true }
    );
    const handCursor = SpriteAtlasSlicer.cropRect(
      c3, W * (1014 / 1376), H * (684 / 768), W * (54 / 1376), H * (78 / 768), true
    );
    const spacebarBadge = SpriteAtlasSlicer.cropRect(
      c3, W * (1120 / 1376), H * (700 / 768), W * (104 / 1376), H * (48 / 768),
      true, 1, 1, { keepMultiPart: true }
    );
    const sparkleFrames = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (1226 / 1376), H * (682 / 768), W * (140 / 1376), H * (84 / 768),
      { mergeGap: 4, keepMultiPart: true, preserveSoftGlow: true }
    );

    return {
      player: {
        walkDown,
        walkUp,
        walkRight,
        walkLeft,
        castingRod,
        reelingRod,
        triumphPoses,
        triumphStarburst,
      },
      ui: {
        tensionFrame: cleanTensionFrame,
        tensionFishCursor,
        tensionDangerTri,
        tensionVertGauge,
        tensionReelIcon,
        alertRed,
        alertYellow,
        alertBlue,
        badgeHold,
        badgeHit,
        badgePull,
        levelUpBlue,
        levelUpRed,
        heartFull,
        heartHalf,
        heartEmpty,
        coin1: hudCoins[0],
        coin5: hudCoins[1] || hudCoins[0],
        coin10: hudCoins[2] || hudCoins[0],
        backpack: hudCoins[hudCoins.length - 1] || hudCoins[0],
      },
      upgrades: {
        rods,
        reels,
        hooks,
        lines,
        baits,
        autoOverlays,
      },
      vfx: {
        waterSplashFrames,
        bobberIndicators,
        handCursor,
        spacebarBadge,
        sparkleFrames,
      },
    };
  }
}
