// 16-Bit Retro Fishing Idle-RPG — Loot Pools, Rarity Tiers, Biomes, Upgrades & Trophies
// Wired directly to sliced sprite indices from External Sprite Sheets 1, 2, and 3!

export const RARITY_TIERS = [
  { id: 'junk',      name: 'Junk',      chance: 8.0,   color: '#8d99ae', stars: 0, valueMult: 0.5,   difficulty: 0.14, fightTime: 0.85, minZone: 0 },
  { id: 'common',    name: 'Common',    chance: 52.0,  color: '#b8c7d4', stars: 1, valueMult: 1.0,   difficulty: 0.22, fightTime: 1.0,  minZone: 0 },
  { id: 'uncommon',  name: 'Uncommon',  chance: 22.0,  color: '#52d681', stars: 2, valueMult: 2.1,   difficulty: 0.34, fightTime: 1.15, minZone: 0 },
  { id: 'rare',      name: 'Rare',      chance: 9.5,   color: '#4bb3fd', stars: 3, valueMult: 4.5,   difficulty: 0.46, fightTime: 1.35, minZone: 1 },
  { id: 'epic',      name: 'Epic',      chance: 4.0,   color: '#c76dff', stars: 4, valueMult: 9.5,   difficulty: 0.60, fightTime: 1.55, minZone: 1 },
  { id: 'artifact',  name: 'Artifact',  chance: 2.5,   color: '#ffd166', stars: 4, valueMult: 14.0,  difficulty: 0.52, fightTime: 1.45, minZone: 1 },
  { id: 'legendary', name: 'Legendary', chance: 1.5,   color: '#ffb627', stars: 5, valueMult: 24.0,  difficulty: 0.74, fightTime: 1.9,  minZone: 2 },
  { id: 'mythic',    name: 'Mythic',    chance: 0.4,   color: '#ff5d73', stars: 6, valueMult: 55.0,  difficulty: 0.86, fightTime: 2.25, minZone: 2 },
  { id: 'ancient',   name: 'Ancient',   chance: 0.09,  color: '#3df2e6', stars: 7, valueMult: 130.0, difficulty: 0.96, fightTime: 2.6,  minZone: 3 },
  { id: 'relic',     name: 'Relic',     chance: 0.01,  color: '#ffe97d', stars: 8, valueMult: 310.0, difficulty: 1.08, fightTime: 3.0,  minZone: 3 },
];

export const FISH_SIZES = [
  { id: 'tiny',   label: 'Tiny',   short: 'TINY',  chance: 0.22, weightMin: 0.45, weightMax: 0.78, valueMult: 0.75, fightAdd: -0.05 },
  { id: 'medium', label: 'Medium', short: 'MED',   chance: 0.50, weightMin: 0.85, weightMax: 1.35, valueMult: 1.0,  fightAdd: 0.0 },
  { id: 'giant',  label: 'Giant',  short: 'GIANT', chance: 0.21, weightMin: 1.65, weightMax: 2.65, valueMult: 2.1,  fightAdd: 0.10 },
  { id: 'royal',  label: 'Royal',  short: 'ROYAL', chance: 0.07, weightMin: 2.85, weightMax: 4.40, valueMult: 3.8,  fightAdd: 0.20 },
];

export const BIOMES = [
  {
    id: 'peninsula',
    index: 0,
    name: 'Sunlit Peninsula',
    swatch: '#3eb8a8',
    description: 'Cozy pine-shaded headland with crystal turquoise shallows dropping into an ancient sapphire trench.',
    unlockSpecies: 0,
    unlockBossRarity: -1,
    unlockHint: 'Starter Haven',
    tint: '#ffffff',
    waterShallow: '#3996b5',
    waterMid: '#246b8e',
    waterDeep: '#164569',
    waterAbyss: '#0c2642',
    skyBg: '#162d38',
  },
  {
    id: 'marsh',
    index: 1,
    name: 'Mist Marsh',
    swatch: '#47b872',
    description: 'Lantern-lit weeping bog where bioluminescent jade channels conceal mire eels and ancient relics.',
    unlockSpecies: 6,
    unlockBossRarity: 4,
    unlockHint: 'Log 6 Unique Catches (or 1 Epic+ specimen)',
    tint: '#b8f2d0',
    waterShallow: '#389e7d',
    waterMid: '#21705d',
    waterDeep: '#134742',
    waterAbyss: '#092626',
    skyBg: '#102422',
  },
  {
    id: 'chasm',
    index: 2,
    name: 'Molten Chasm',
    swatch: '#e06b2f',
    description: 'Scorched basalt terrace beside a geothermal lagoon teeming with crimson dragon-carp and amber crystals.',
    unlockSpecies: 14,
    unlockBossRarity: 6,
    unlockHint: 'Log 14 Unique Catches (or 1 Legendary+ specimen)',
    tint: '#ffb899',
    waterShallow: '#cf7436',
    waterMid: '#993d24',
    waterDeep: '#5e1d1b',
    waterAbyss: '#300c11',
    skyBg: '#210e11',
  },
  {
    id: 'void',
    index: 3,
    name: 'Abyssal Void',
    swatch: '#8c52ff',
    description: 'Starlit runic sanctuary where spectral relics, fossil leviathans, and 6-eyed sea serpents glide below.',
    unlockSpecies: 24,
    unlockBossRarity: 7,
    unlockHint: 'Log 24 Unique Catches (or 1 Mythic+ specimen)',
    tint: '#cbb8ff',
    waterShallow: '#5874d6',
    waterMid: '#3c3ca3',
    waterDeep: '#221c69',
    waterAbyss: '#100b38',
    skyBg: '#0c0824',
  },
];

// Named Metadata for Sheet 1 Bands (Matched 1-to-1 with SpriteAtlasSlicer extracted sprites!)
export const SHEET1_BAND1_NAMES = [
  ['River Darter', 0.4, 7, 'common'],
  ['Yellow Perch', 0.9, 10, 'common'],
  ['Brook Trout', 1.1, 11, 'common'],
  ['Silver Creek Trout', 1.2, 12, 'common'],
  ['Spotted Chub', 1.0, 10, 'common'],
  ['Olive Smallmouth', 1.4, 13, 'common'],
  ['Pond Rudd', 1.2, 11, 'common'],
  ['Silver Bream', 1.3, 12, 'common'],
  ['Striped Sun-Bass', 1.6, 16, 'uncommon'],
  ['Largemouth Bass', 2.1, 19, 'uncommon'],
  ['Bronze Tench', 1.8, 17, 'uncommon'],
  ['Marbled Loach', 1.9, 18, 'uncommon'],
  ['Mirror Carp', 2.6, 22, 'uncommon'],
  ['Wild Mud-Carp', 2.9, 24, 'uncommon'],
  ['Whiskered Bull-Catfish', 4.8, 32, 'uncommon'],
];

export const SHEET1_BAND2_NAMES = [
  ['Silver Bait-Minnow', 0.3, 9, 'uncommon'],
  ['Emerald Shiner', 0.8, 15, 'uncommon'],
  ['Rainbow Dace', 1.0, 17, 'uncommon'],
  ['Dusky Creek-Perch', 1.3, 19, 'uncommon'],
  ['Pumpkinseed Sunfish', 1.4, 24, 'rare'],
  ['Turquoise Gill', 1.5, 26, 'rare'],
  ['Neon Azure Tetra', 0.7, 28, 'rare'],
  ['Banded Crappie', 1.8, 30, 'rare'],
  ['Reed Mudskipper', 1.1, 27, 'rare'],
  ['Silt Ribbon-Eel', 1.9, 32, 'rare'],
  ['Sapphire Discus', 2.2, 38, 'rare'],
  ['Emerald Moray Eel', 3.6, 44, 'rare'],
  ['Dusk Tadpole-Loach', 0.9, 29, 'rare'],
  ['Shore Rock-Crab', 1.5, 36, 'rare'],
  ['Crimson Reef-Crab', 2.1, 46, 'rare'],
];

export const SHEET1_BAND3_NAMES = [
  ['Gilded Scale-Carp', 3.4, 62, 'epic'],
  ['Spectral Glow-Angel', 2.8, 78, 'epic'],
  ['Ancient Olive Bream', 3.2, 66, 'epic'],
  ['Moss-Crowned Bass', 3.5, 70, 'epic'],
  ['Jade Prism-Perch', 2.9, 82, 'epic'],
  ['Sunfire Bluegill', 3.1, 86, 'epic'],
  ['Nebula Stripe-Discus', 3.8, 135, 'legendary'],
  ['Amethyst Fin-Dancer', 4.1, 148, 'legendary'],
  ['Bioluminescent Lure-Dart', 2.4, 165, 'legendary'],
  ['Ember-Rune Sunfish', 4.6, 185, 'legendary'],
  ['Solar Glyph-Angel', 5.2, 290, 'mythic'],
  ['Runic Sovereign Pike', 9.8, 360, 'mythic'],
  ['Imperial Golden Koi', 6.4, 320, 'mythic'],
  ['Crimson Dragon-Carp', 14.5, 440, 'mythic'],
];

export const SHEET1_BAND4_BOSS_NAMES = [
  ['Abyssal Shadow-Shark', 28.0, 260, 'legendary'],
  ['Trench Striped Bass', 6.5, 95, 'epic'],
  ['Deep Channel Leviathan', 13.5, 175, 'legendary'],
  ['Elder Slate-Carp', 16.0, 210, 'legendary'],
  ['Spectral Rib-Catfish', 36.0, 780, 'ancient'],
  ['Prehistoric Bone-Fossil', 42.0, 1650, 'relic'],
  ['Abyssal Lantern-Maw', 39.0, 920, 'ancient'],
];

export const SHEET1_BAND4_FRY_NAMES = [
  ['Tiny Golden Fry', 0.22, 12, 'common'],
  ['Tiny Silver Fry', 0.18, 10, 'common'],
];

export const SHEET1_BAND5_JUNK_NAMES = [
  ['Waterlogged Boot', 1.4, 5],
  ['Rusty Tin Can', 0.4, 4],
  ['Dented Cola Can', 0.3, 4],
  ['Crushed Soda Can', 0.25, 3],
  ['Drifting Bottle', 0.3, 4],
  ['Sunken Rubber Tire', 6.5, 9],
  ['Tangled Pondweed', 0.5, 5],
  ['Ribbon Kelp Clump', 0.6, 5],
  ['Pebble Seaweed Tuft', 0.8, 6],
  ['Waterlogged Branch', 1.9, 6],
  ['Hollow Driftwood Log', 3.2, 8],
  ['Snarled Red Line', 0.2, 4],
  ['Lost Hook & Line', 0.25, 6],
  ['Rusted Boat Anchor', 9.5, 14],
  ['Barnacle Iron Anchor', 10.2, 16],
  ['Tattered Dock Rag', 0.7, 5],
];

export const SHEET1_ARTIFACTS_NAMES = [
  // Row 6 (10 items)
  ['Rustic Abbey Key', 0.4, 65],
  ['Gilded Chamberlain Key', 0.5, 95],
  ['Spectral Rift-Key', 0.4, 155],
  ['Sunken Iron Strongbox', 8.5, 140],
  ['Royal Crimson Coffer', 9.2, 195],
  ['Waterlogged Coin Pouch', 1.8, 85],
  ['Drifting Bottle Scroll', 0.9, 90],
  ['Weathered Sea Chart', 0.3, 75],
  ['Twilight Void-Shard', 1.6, 160],
  ['Solar Amber Cluster', 2.4, 185],
  // Row 7 (16 items)
  ['Runic Key of Raido', 0.5, 110],
  ['Runic Key of Wynn', 0.5, 115],
  ['Astral Gate Key', 0.4, 175],
  ['Silver-Bound Sea Chest', 8.8, 165],
  ['Arcane Jewel Chest', 10.5, 260],
  ['Merchant Gold Sack', 2.6, 125],
  ['Wax-Sealed Envoy Bottle', 0.9, 105],
  ['Ancient Sun Doubloon', 0.2, 120],
  ['Moon-Rune Silver Tael', 0.2, 130],
  ['Archipelago Treasure Map', 0.3, 140],
  ['Mariner Brass Chronometer', 0.6, 155],
  ['Sapphire Signet Ring', 0.15, 210],
  ['Painted Ancestor Skull', 2.2, 230],
  ['Bronze Trilobite Fossil', 3.1, 190],
  ['Shale Trilobite Plate', 3.4, 180],
  ['Heartwood Emerald Geode', 2.9, 250],
];

// 7 Selectable Baits & Lures (Sliced directly from Sheet 3 Band 3!)
export const BAIT_TYPES = [
  { id: 'worm',    index: 0, name: 'Red Earthworm',     unlockLvl: 1, luckBonus: 0.0,  biteBonus: 0.0,  artifactBonus: 0.0 },
  { id: 'grub',    index: 1, name: 'Plump Wood-Grub',   unlockLvl: 2, luckBonus: 0.20, biteBonus: 0.10, artifactBonus: 0.0 },
  { id: 'firefly', index: 2, name: 'Luminous Firefly',  unlockLvl: 3, luckBonus: 0.45, biteBonus: 0.18, artifactBonus: 0.15 },
  { id: 'feather1',index: 3, name: 'Prism Fly-Feather', unlockLvl: 4, luckBonus: 0.75, biteBonus: 0.25, artifactBonus: 0.10 },
  { id: 'feather2',index: 4, name: 'Dusk Mystic Plume', unlockLvl: 6, luckBonus: 1.15, biteBonus: 0.32, artifactBonus: 0.25 },
  { id: 'spoon',   index: 5, name: 'Silver Flash-Spoon',unlockLvl: 8, luckBonus: 1.65, biteBonus: 0.40, artifactBonus: 0.45 },
  { id: 'lure',    index: 6, name: 'Apex Tiger-Crank',  unlockLvl: 10,luckBonus: 2.30, biteBonus: 0.50, artifactBonus: 0.65 },
];

// 4 Upgrade Tracks (with dynamic Sheet 3 equipment tier sprites!)
export const UPGRADE_TRACKS = [
  {
    id: 'reelStrength',
    name: 'Rod, Reel & Line Tier',
    equipCategory: 'rod',
    maxLevel: 10,
    baseCost: 25,
    costScale: 1.72,
    description: 'Upgrades your rod, reel & braided spool—widening the green safe-tension zone and unlocking heavy trench bosses.',
    statFormat: (lvl) => `Safe Zone +${(lvl - 1) * 9}% • Pull +${(lvl - 1) * 14}%`,
  },
  {
    id: 'castRange',
    name: 'Hook & Casting Reach',
    equipCategory: 'hook',
    maxLevel: 10,
    baseCost: 30,
    costScale: 1.75,
    description: 'Extends cast distance across Mid, Deep, and Abyssal zones where Ancient & Relic silhouettes prowl.',
    statFormat: (lvl) => {
      const zone = lvl >= 6 ? 'Abyssal Trench' : lvl >= 4 ? 'Deep Shelf' : lvl >= 2 ? 'Mid Waters' : 'Shallows';
      return `Max Reach: ${Math.round(7 + lvl * 1.45)}m (${zone})`;
    },
  },
  {
    id: 'baitPotency',
    name: 'Baits & Lures Mastery',
    equipCategory: 'bait',
    maxLevel: 10,
    baseCost: 35,
    costScale: 1.80,
    description: 'Unlocks rare lures (Firefly, Feathers, Spoons) and shifts spawn chances toward Epic, Artifact, Mythic & Relic pools.',
    statFormat: (lvl) => `Rare Luck x${(1 + (lvl - 1) * 0.45).toFixed(2)} • Bite +${(lvl - 1) * 10}%`,
  },
  {
    id: 'autoEfficiency',
    name: 'Pier Auto-Fisher Winches',
    equipCategory: 'autofisher',
    maxLevel: 10,
    baseCost: 40,
    costScale: 1.78,
    description: 'Upgrades Pier Winch Rigs (Tier 1 -> Tier 3) and hovering LED drones (up to 4 rigs) + expands Dock Crate capacity.',
    statFormat: (lvl) => {
      const rigs = lvl >= 6 ? 4 : lvl >= 3 ? 3 : 2;
      const tier = lvl >= 7 ? 'Tier 3' : lvl >= 4 ? 'Tier 2' : 'Tier 1';
      const cap = 15 + (lvl - 1) * 8;
      return `${rigs}/4 Rigs (${tier}) • Crate ${cap}`;
    },
  },
];

// 8 Trophy & Museum Plaques (Celebrating Giant/Royal fish, Artifacts, and Deep Bosses!)
export const TROPHY_PLAQUES = [
  {
    id: 'trophy_giant',
    title: 'Whopper Specimen',
    requirementText: 'Land any Giant or Royal fish',
    buffLabel: '+12% All Catch Coin Value',
    buffKey: 'goldMult',
    buffVal: 0.12,
    check: (item) => item.category === 'fish' && (item.sizeId === 'giant' || item.sizeId === 'royal'),
  },
  {
    id: 'trophy_royal',
    title: 'Crowned Sovereign',
    requirementText: 'Land any Royal-sized specimen',
    buffLabel: '+15% Bite Attraction Speed',
    buffKey: 'biteSpeed',
    buffVal: 0.15,
    check: (item) => item.sizeId === 'royal',
  },
  {
    id: 'trophy_artifact1',
    title: 'Sunken Reliquary',
    requirementText: 'Recover any Sunken Artifact',
    buffLabel: '+15% All Catch Coin Value',
    buffKey: 'goldMult',
    buffVal: 0.15,
    check: (item) => item.category === 'artifact',
  },
  {
    id: 'trophy_epic',
    title: 'Glowing Angelfish Plaque',
    requirementText: 'Catch any Epic-tier fish',
    buffLabel: '+18% Auto-Fisher Cycle Speed',
    buffKey: 'autoSpeed',
    buffVal: 0.18,
    check: (item) => item.rarityId === 'epic' || item.rarityIndex >= 4,
  },
  {
    id: 'trophy_legendary',
    title: 'Trench Shadow Plaque',
    requirementText: 'Catch any Legendary-tier fish',
    buffLabel: '+12% Tension Safe-Zone Width',
    buffKey: 'safeZone',
    buffVal: 0.12,
    check: (item) => item.rarityId === 'legendary' || item.rarityIndex >= 6,
  },
  {
    id: 'trophy_mythic',
    title: 'Dragon-Carp Crest',
    requirementText: 'Catch any Mythic-tier fish',
    buffLabel: '+35% High-Rarity Spawn Luck',
    buffKey: 'luckBonus',
    buffVal: 0.35,
    check: (item) => item.rarityId === 'mythic' || item.rarityIndex >= 7,
  },
  {
    id: 'trophy_ancient',
    title: 'Spectral Rib-Leviathan',
    requirementText: 'Catch any Ancient-tier monster',
    buffLabel: '+25% Reel Pull Power',
    buffKey: 'reelPower',
    buffVal: 0.25,
    check: (item) => item.rarityId === 'ancient' || item.rarityIndex >= 8,
  },
  {
    id: 'trophy_relic',
    title: 'Prehistoric Fossil Relic',
    requirementText: 'Recover a Relic-tier fossil',
    buffLabel: '+50% All Catch Coin Value',
    buffKey: 'goldMult',
    buffVal: 0.50,
    check: (item) => item.rarityId === 'relic',
  },
];

export function getUpgradeCost(track, currentLevel) {
  return Math.round(track.baseCost * Math.pow(track.costScale, currentLevel - 1));
}
