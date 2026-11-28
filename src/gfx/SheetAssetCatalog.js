import { SpriteAtlasSlicer, canvasToPixelTexture } from './SpriteAtlasSlicer.js';
import {
  RARITY_TIERS,
  SHEET1_BAND1_NAMES,
  SHEET1_BAND2_NAMES,
  SHEET1_BAND3_NAMES,
  SHEET1_BAND4_BOSS_NAMES,
  SHEET1_BAND4_FRY_NAMES,
  SHEET1_BAND5_JUNK_NAMES,
  SHEET1_ARTIFACTS_NAMES,
} from '../data/gameData.js';

export class SheetAssetCatalog {
  constructor() {
    this.loaded = false;
    this.sheet1 = null;
    this.sheet2 = null;
    this.sheet3 = null;
    this.lootCatalog = []; // Complete list of catchable fish, bosses, junk, and artifacts
  }

  async loadDefaultSheets() {
    const [img1, img2, img3] = await Promise.all([
      SpriteAtlasSlicer.loadImageWithFallback('1'),
      SpriteAtlasSlicer.loadImageWithFallback('2'),
      SpriteAtlasSlicer.loadImageWithFallback('3'),
    ]);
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

  // Hand-crafted 16-bit wooden rowboat & winch build-stake matching Sheet 2 oak timber palette!
  buildCozyHelperSprites() {
    // 1. Cozy Wooden Rowboat (48x26 pixel skiff with bow lantern, oak ribs, benches & oars!)
    const bc = document.createElement('canvas');
    bc.width = 52;
    bc.height = 28;
    const ctx = bc.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const px = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };

    // Dark pixel outline hull
    px(10, 7, 32, 15, '#1d120b');
    px(7, 9, 38, 11, '#1d120b');
    px(5, 11, 42, 7, '#1d120b');
    // Warm oak hull planks
    px(11, 8, 30, 13, '#8c5532');
    px(8, 10, 36, 9, '#9e633c');
    px(6, 12, 40, 5, '#b5764a');
    // Interior floor & wooden seats
    px(12, 10, 28, 8, '#5c361e');
    px(16, 9, 3, 10, '#c78c59'); // Stern bench
    px(26, 9, 3, 10, '#c78c59'); // Mid rower bench
    px(35, 10, 3, 8, '#c78c59'); // Bow seat
    // Gunwale highlight rim
    px(10, 8, 32, 2, '#d49b68');
    px(10, 19, 32, 2, '#6e3f21');
    // Warm golden bow lantern!
    px(44, 8, 4, 5, '#2b1b12');
    px(45, 9, 2, 3, '#ffe278');
    // Wooden oars resting on oarlocks
    px(21, 3, 2, 7, '#b5764a');
    px(20, 1, 4, 3, '#d49b68');
    px(21, 19, 2, 7, '#b5764a');
    px(20, 25, 4, 3, '#d49b68');

    // 2. Wooden Build-Site Stake for empty Auto-Fisher pier/shore slots
    const sc = document.createElement('canvas');
    sc.width = 26;
    sc.height = 28;
    const sctx = sc.getContext('2d');
    sctx.imageSmoothingEnabled = false;
    const spx = (x, y, w, h, col) => { sctx.fillStyle = col; sctx.fillRect(x, y, w, h); };
    spx(11, 12, 4, 14, '#24140b');
    spx(12, 13, 2, 12, '#8c5532');
    spx(5, 5, 16, 10, '#24140b');
    spx(6, 6, 14, 8, '#cfa272');
    spx(8, 8, 10, 2, '#6b3e22');
    spx(9, 11, 8, 1, '#6b3e22');

    return {
      rowboat: { canvas: bc, texture: canvasToPixelTexture(bc), dataUrl: bc.toDataURL(), width: 52, height: 28 },
      buildStake: { canvas: sc, texture: canvasToPixelTexture(sc), dataUrl: sc.toDataURL(), width: 26, height: 28 },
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
    registerGroup(this.sheet1.artifacts, SHEET1_ARTIFACTS_NAMES, 'artifact', 'artifact');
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
          SpriteAtlasSlicer.cropRect(c2, W * x0, H * y0, W * (x1 - x0), H * (y1 - y0), false)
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

    // 3. Top-Right Rift Portal Arch, Monolith & 3x2 Swirling Cosmic Vortex (6 frames)
    const portalArch = SpriteAtlasSlicer.cropRect(c2, W * (776 / 1376), H * (12 / 768), W * (178 / 1376), H * (184 / 768), true);
    const runeMonolith = SpriteAtlasSlicer.cropRect(c2, W * (986 / 1376), H * (30 / 768), W * (64 / 1376), H * (166 / 768), true);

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
        // Keep uniform cell size (trim=false) so all 6 vortex frames rotate around exact same center!
        vortexFrames.push(
          SpriteAtlasSlicer.cropRect(c2, W * vx0, H * vy0, W * (vx1 - vx0), H * (vy1 - vy0), false)
        );
      }
    }

    // 4. Upper-Middle Band: Cabin, Trophy Board, Pines, Bushes/Flowers, Boulders, Lampposts, Crates/Barrels
    const cabinFront = SpriteAtlasSlicer.cropRect(c2, W * (10 / 1376), H * (198 / 768), W * (140 / 1376), H * (168 / 768), true);
    const cabinSide = SpriteAtlasSlicer.cropRect(c2, W * (152 / 1376), H * (204 / 768), W * (122 / 1376), H * (162 / 768), true);
    const trophyBoard = SpriteAtlasSlicer.cropRect(c2, W * (276 / 1376), H * (272 / 768), W * (86 / 1376), H * (94 / 768), true);

    const pineTrees = [
      SpriteAtlasSlicer.cropRect(c2, W * (370 / 1376), H * (198 / 768), W * (92 / 1376), H * (168 / 768), true),
      SpriteAtlasSlicer.cropRect(c2, W * (465 / 1376), H * (212 / 768), W * (78 / 1376), H * (154 / 768), true),
    ];

    const foliage = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (546 / 1376), H * (216 / 768), W * (144 / 1376), H * (150 / 768),
      { mergeGap: 4, sortMode: 'grid', rowTolerance: 36 }
    );

    const boulders = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (692 / 1376), H * (216 / 768), W * (148 / 1376), H * (150 / 768),
      { mergeGap: 4, sortMode: 'grid', rowTolerance: 36 }
    );

    // Slice the 3 individual lamppost states + wooden signpost cleanly by column so warm glow never merges neighbors!
    const lamppostsAndSign = [
      SpriteAtlasSlicer.cropRect(c2, W * (858 / 1376), H * (216 / 768), W * (62 / 1376), H * (148 / 768), true),
      SpriteAtlasSlicer.cropRect(c2, W * (922 / 1376), H * (216 / 768), W * (66 / 1376), H * (148 / 768), true),
      SpriteAtlasSlicer.cropRect(c2, W * (989 / 1376), H * (216 / 768), W * (48 / 1376), H * (148 / 768), true),
      SpriteAtlasSlicer.cropRect(c2, W * (1038 / 1376), H * (242 / 768), W * (66 / 1376), H * (122 / 768), true),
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
      { mergeGap: 9 }
    );

    // 6. Bottom Band: 12 Progressive Fish Shadows + 4 Ethereal Deep Shadows + Giant 6-Eyed Sea Serpent!
    const fishShadowsLeft = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (14 / 1376), H * (502 / 768), W * (638 / 1376), H * (262 / 768),
      { mergeGap: 5, minWidth: 18, minHeight: 10, sortMode: 'grid', rowTolerance: 36 }
    );

    const etherealShadows = SpriteAtlasSlicer.extractSpritesFromRect(
      c2, W * (680 / 1376), H * (502 / 768), W * (352 / 1376), H * (262 / 768),
      { mergeGap: 6, minWidth: 22, minHeight: 14, sortMode: 'grid', rowTolerance: 48 }
    );

    const seaSerpentBoss = SpriteAtlasSlicer.cropRect(
      c2, W * (1052 / 1376), H * (496 / 768), W * (316 / 1376), H * (268 / 768), true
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
        vortexFrames,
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
    const walkRightRaw = extractGroupGrid(342 / 1376, 582 / 1376, b1Y0, b1Y1);
    const walkRight = walkRightRaw.slice(0, 4);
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
    const walkLeft = walkRight.map(mirrorSprite);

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
      c3, W * (12 / 1376), H * (682 / 768), W * (492 / 1376), H * (84 / 768), { mergeGap: 6 }
    );
    const bobberIndicators = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (530 / 1376), H * (682 / 768), W * (446 / 1376), H * (84 / 768), { mergeGap: 5 }
    );
    const handCursor = SpriteAtlasSlicer.cropRect(
      c3, W * (1014 / 1376), H * (684 / 768), W * (54 / 1376), H * (78 / 768), true
    );
    const spacebarBadge = SpriteAtlasSlicer.cropRect(
      c3, W * (1120 / 1376), H * (700 / 768), W * (104 / 1376), H * (48 / 768), true
    );
    const sparkleFrames = SpriteAtlasSlicer.extractSpritesFromRect(
      c3, W * (1226 / 1376), H * (682 / 768), W * (140 / 1376), H * (84 / 768), { mergeGap: 4 }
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
