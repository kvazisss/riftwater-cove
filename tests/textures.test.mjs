import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import {
  UNIQUE_RODS,
  CRAFTABLE_REELS,
  CRAFTABLE_LINES,
  CRAFTABLE_BAITS,
  DONATE_PACK_ITEMS,
  LOW_LEVEL_RELICS_LOOT,
  COSMIC_TRANSCENDENT_LOOT,
  BIOME_UNIQUE_FISH_LOOT,
  CURSED_RELICS_LOOT,
  BOSS_LEVIATHANS_LOOT,
  BIOME_THEMED_FISH_LOOT,
} from '../src/data/gameData.js';

const ROOT = process.cwd();

function inspectPng(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) {
    return { validPng: false, header: buf.subarray(0, 8).toString('hex') };
  }
  let off = 8;
  let w = 0;
  let h = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString('ascii');
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    off += 12 + len;
  }

  if (w <= 0 || h <= 0) return { validPng: false, w, h };
  if (bitDepth !== 8 || ![2, 3, 4, 6].includes(colorType)) {
    return { validPng: true, w, h, opaque: w * h, note: 'non-8bit-alpha' };
  }
  if (colorType === 2 || colorType === 3) {
    return { validPng: true, w, h, opaque: w * h };
  }

  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = colorType === 6 ? 4 : 2;
  const stride = w * bpp;
  const recon = Buffer.alloc(w * h * bpp);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    return pb <= pc ? b : c;
  };
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowIn + x];
      const a = x >= bpp ? recon[rowOut + x - bpp] : 0;
      const b = y > 0 ? recon[rowOut - stride + x] : 0;
      const c = x >= bpp && y > 0 ? recon[rowOut - stride + x - bpp] : 0;
      let out = val;
      if (f === 1) out = (val + a) & 0xff;
      else if (f === 2) out = (val + b) & 0xff;
      else if (f === 3) out = (val + ((a + b) >> 1)) & 0xff;
      else if (f === 4) out = (val + paeth(a, b, c)) & 0xff;
      recon[rowOut + x] = out;
    }
  }
  let opaque = 0;
  for (let i = bpp - 1; i < recon.length; i += bpp) {
    if (recon[i] >= 16) opaque++;
  }
  return { validPng: true, w, h, opaque, ratio: opaque / (w * h) };
}

function walkPngs(dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(walkPngs(full));
    else if (entry.name.toLowerCase().endsWith('.png')) out.push(full);
  }
  return out;
}

test('All PNGs under public/assets/ are valid and have visible non-transparent pixels', () => {
  const assetsDir = path.join(ROOT, 'public', 'assets');
  const pngs = walkPngs(assetsDir);
  assert.ok(pngs.length > 350, `Expected >350 PNG assets, found ${pngs.length}`);

  const invalid = [];
  const invisible = [];
  for (const file of pngs) {
    const info = inspectPng(file);
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    if (!info.validPng) invalid.push({ rel, info });
    else if (info.opaque === 0) invisible.push({ rel, info });
  }

  assert.deepEqual(invalid, [], `Invalid PNG files detected: ${JSON.stringify(invalid)}`);
  assert.deepEqual(invisible, [], `Invisible (0 opaque px) PNGs detected: ${JSON.stringify(invisible)}`);
});

test('All SheetAssetCatalog & UI asset paths resolve to existing visible files', () => {
  const expectedRelPaths = [
    'public/1.jpeg',
    'public/2.jpeg',
    'public/3.jpeg',
    'public/light.jpeg',
    'public/assets/cabin/cabin_room_master.png',
    'public/assets/cabin/cabin_aquarium_fg_plants.png',
    'public/assets/cabin/cabin_room_bg.png',
    'public/assets/extra/arrow_sign.png',
    'public/assets/extra/fish_sign.png',
    'public/assets/extra/chest_closed.png',
    'public/assets/extra/chest_open.png',
    'public/assets/extra/wooden_pier.png',
    'public/assets/extra/wooden_rowboat.png',
    'public/assets/extra/npc_idle_1.png',
    'public/assets/extra/npc_hold_fish.png',
    'public/assets/biomes/auto_rod_winch.png',
    ...UNIQUE_RODS.map((r) => r.donatKey ? `public/assets/donat/${r.donatKey}.png` : `public/assets/rods/${r.id}.png`),
    ...CRAFTABLE_REELS.map((r) => r.donatKey ? `public/assets/donat/${r.donatKey}.png` : `public/assets/tackle/${r.id}.png`),
    ...CRAFTABLE_LINES.map((l) => l.donatKey ? `public/assets/donat/${l.donatKey}.png` : `public/assets/tackle/${l.id}.png`),
    ...CRAFTABLE_BAITS.map((b) => b.donatKey ? `public/assets/donat/${b.donatKey}.png` : `public/assets/tackle/${b.id}.png`),
    ...DONATE_PACK_ITEMS.map((it) => `public/assets/donat/${it.key}.png`),
    ...BIOME_THEMED_FISH_LOOT.map((row) => `public/assets/biome_fish/${row[0]}.png`),
    ...LOW_LEVEL_RELICS_LOOT.map((row) => `public/assets/relics/${row[0]}.png`),
    ...COSMIC_TRANSCENDENT_LOOT.map((row) => `public/assets/cosmic/${row[0]}.png`),
    ...BIOME_UNIQUE_FISH_LOOT.map((row) => `public/assets/cosmic/${row[0]}.png`),
    ...CURSED_RELICS_LOOT.map((row) => `public/assets/cosmic/${row[0]}.png`),
    ...BOSS_LEVIATHANS_LOOT.map((row) => `public/assets/cosmic/${row[0]}.png`),
  ];

  const missing = [];
  const invisible = [];
  for (const rel of expectedRelPaths) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) {
      missing.push(rel);
      continue;
    }
    if (rel.endsWith('.png')) {
      const info = inspectPng(abs);
      if (!info.validPng || info.opaque === 0) {
        invisible.push({ rel, info });
      }
    }
  }

  assert.deepEqual(missing, [], `Missing catalog asset files: ${missing.join(', ')}`);
  assert.deepEqual(invisible, [], `Invisible catalog PNG files: ${JSON.stringify(invisible)}`);
});
