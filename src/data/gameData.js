// 16-Bit Retro Fishing Idle-RPG v2 — Full Loot, Chests/Keys/Maps, Drone Modes, Workbench & Quests

export const RARITY_TIERS = [
  { id: 'junk',        name: 'Junk',        chance: 8.5,    color: '#8d99ae', stars: 0,  valueMult: 0.5,    difficulty: 0.14, fightTime: 0.85, minZone: 0 },
  { id: 'common',      name: 'Common',      chance: 49.5,   color: '#b8c7d4', stars: 1,  valueMult: 1.0,    difficulty: 0.22, fightTime: 1.0,  minZone: 0 },
  { id: 'uncommon',    name: 'Uncommon',    chance: 21.2,   color: '#52d681', stars: 2,  valueMult: 2.1,    difficulty: 0.34, fightTime: 1.15, minZone: 0 },
  { id: 'rare',        name: 'Rare',        chance: 9.8,    color: '#4bb3fd', stars: 3,  valueMult: 4.5,    difficulty: 0.46, fightTime: 1.35, minZone: 1 },
  { id: 'epic',        name: 'Epic',        chance: 4.2,    color: '#c76dff', stars: 4,  valueMult: 9.5,    difficulty: 0.60, fightTime: 1.55, minZone: 1 },
  { id: 'artifact',    name: 'Artifact',    chance: 4.0,    color: '#ffd166', stars: 4,  valueMult: 14.0,   difficulty: 0.52, fightTime: 1.45, minZone: 0 },
  { id: 'legendary',   name: 'Legendary',   chance: 1.6,    color: '#ffb627', stars: 5,  valueMult: 24.0,   difficulty: 0.74, fightTime: 1.9,  minZone: 2 },
  { id: 'mythic',      name: 'Mythic',      chance: 0.55,   color: '#ff5d73', stars: 6,  valueMult: 55.0,   difficulty: 0.86, fightTime: 2.25, minZone: 2 },
  { id: 'ancient',     name: 'Ancient',     chance: 0.22,   color: '#3df2e6', stars: 7,  valueMult: 130.0,  difficulty: 0.96, fightTime: 2.6,  minZone: 2 },
  { id: 'relic',       name: 'Relic',       chance: 0.14,   color: '#ffe97d', stars: 8,  valueMult: 260.0,  difficulty: 1.02, fightTime: 2.8,  minZone: 2 },
  // 5 TRANSCENDENT TIERS ABOVE MYTHIC / RELIC!
  { id: 'celestial',   name: 'Celestial',   chance: 0.12,   color: '#ffe57f', stars: 9,  valueMult: 520.0,  difficulty: 1.10, fightTime: 3.0,  minZone: 2 },
  { id: 'chrono',      name: 'Chrono',      chance: 0.08,   color: '#6ef0e8', stars: 10, valueMult: 880.0,  difficulty: 1.16, fightTime: 3.2,  minZone: 2 },
  { id: 'eldritch',    name: 'Eldritch',    chance: 0.05,   color: '#b86bff', stars: 11, valueMult: 1500.0, difficulty: 1.22, fightTime: 3.4,  minZone: 3 },
  { id: 'paradox',     name: 'Paradox',     chance: 0.03,   color: '#ff47a3', stars: 12, valueMult: 2600.0, difficulty: 1.28, fightTime: 3.6,  minZone: 3 },
  { id: 'singularity', name: 'Singularity', chance: 0.015,  color: '#ffffff', stars: 13, valueMult: 5000.0, difficulty: 1.36, fightTime: 4.0,  minZone: 3 },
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
    waterShallow: '#42d4c6',
    waterMid: '#219ab2',
    waterDeep: '#125680',
    waterAbyss: '#092b4c',
    skyBg: '#123242',
  },
  {
    id: 'marsh',
    index: 1,
    name: 'Mist Marsh',
    swatch: '#47b872',
    description: 'Lantern-lit weeping bog where auto-fisher winches, rowboats, and mire eels unlock.',
    unlockSpecies: 3,
    unlockBossRarity: 3,
    unlockHint: 'Catch 3 Unique Species (completes Starter Tutorial)',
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
  ['Whiskered Bull-Catfish', 4.8, 32, 'uncommon', true], // Rain favorite!
];

export const SHEET1_BAND2_NAMES = [
  ['Silver Bait-Minnow', 0.3, 9, 'uncommon'],
  ['Emerald Shiner', 0.8, 15, 'uncommon'],
  ['Rainbow Dace', 1.0, 17, 'uncommon'],
  ['Dusky Creek-Perch', 1.3, 19, 'uncommon'],
  ['Pumpkinseed Sunfish', 1.4, 24, 'rare'],
  ['Turquoise Gill', 1.5, 26, 'rare'],
  ['Neon Azure Tetra', 0.7, 28, 'rare', false, true],
  ['Banded Crappie', 1.8, 30, 'rare'],
  ['Reed Mudskipper', 1.1, 27, 'rare', true],
  ['Silt Ribbon-Eel', 1.9, 32, 'rare', true],
  ['Sapphire Discus', 2.2, 38, 'rare'],
  ['Emerald Moray Eel', 3.6, 44, 'rare', true],
  ['Dusk Tadpole-Loach', 0.9, 29, 'rare', true],
  ['Shore Rock-Crab', 1.5, 36, 'rare'],
  ['Crimson Reef-Crab', 2.1, 46, 'rare'],
];

export const SHEET1_BAND3_NAMES = [
  ['Gilded Scale-Carp', 3.4, 62, 'epic'],
  ['Spectral Glow-Angel', 2.8, 78, 'epic', false, true],
  ['Ancient Olive Bream', 3.2, 66, 'epic'],
  ['Moss-Crowned Bass', 3.5, 70, 'epic'],
  ['Jade Prism-Perch', 2.9, 82, 'epic', false, true],
  ['Sunfire Bluegill', 3.1, 86, 'epic'],
  ['Nebula Stripe-Discus', 3.8, 135, 'legendary', false, true],
  ['Amethyst Fin-Dancer', 4.1, 148, 'legendary', false, true],
  ['Bioluminescent Lure-Dart', 2.4, 165, 'legendary', false, true],
  ['Ember-Rune Sunfish', 4.6, 185, 'legendary'],
  ['Solar Glyph-Angel', 5.2, 290, 'mythic'],
  ['Runic Sovereign Pike', 9.8, 360, 'mythic'],
  ['Imperial Golden Koi', 6.4, 320, 'mythic'],
  ['Crimson Dragon-Carp', 14.5, 440, 'mythic'],
];

export const SHEET1_BAND4_BOSS_NAMES = [
  ['Abyssal Shadow-Shark', 28.0, 260, 'legendary', false, true],
  ['Trench Striped Bass', 6.5, 95, 'epic'],
  ['Deep Channel Leviathan', 13.5, 175, 'legendary', true],
  ['Elder Slate-Carp', 16.0, 210, 'legendary'],
  ['Spectral Rib-Catfish', 36.0, 780, 'ancient', false, true],
  ['Prehistoric Bone-Fossil', 42.0, 1650, 'relic'],
  ['Abyssal Lantern-Maw', 39.0, 920, 'ancient', false, true],
];

export const SHEET1_BAND4_FRY_NAMES = [
  ['Tiny Golden Fry', 0.22, 12, 'common'],
  ['Tiny Silver Fry', 0.18, 10, 'common'],
];

// [name, baseWeight, baseGold, scrapYield]
export const SHEET1_BAND5_JUNK_NAMES = [
  ['Waterlogged Boot', 1.4, 5, 3],
  ['Rusty Tin Can', 0.4, 4, 2],
  ['Dented Cola Can', 0.3, 4, 2],
  ['Crushed Soda Can', 0.25, 3, 2],
  ['Drifting Bottle', 0.3, 4, 2],
  ['Sunken Rubber Tire', 6.5, 9, 4],
  ['Tangled Pondweed', 0.5, 5, 2],
  ['Ribbon Kelp Clump', 0.6, 5, 2],
  ['Pebble Seaweed Tuft', 0.8, 6, 2],
  ['Waterlogged Branch', 1.9, 6, 3],
  ['Hollow Driftwood Log', 3.2, 8, 3],
  ['Snarled Red Line', 0.2, 4, 3],
  ['Lost Hook & Line', 0.25, 6, 4],
  ['Rusted Boat Anchor', 9.5, 14, 6],
  ['Barnacle Iron Anchor', 10.2, 16, 6],
  ['Tattered Dock Rag', 0.7, 5, 2],
];

// [name, baseWeight, baseGold, artifactRole: 'key' | 'chest' | 'map' | 'treasure']
export const SHEET1_ARTIFACTS_NAMES = [
  // Row 6 (10 items)
  ['Rustic Abbey Key', 0.4, 65, 'key'],
  ['Gilded Chamberlain Key', 0.5, 95, 'key'],
  ['Spectral Rift-Key', 0.4, 155, 'key'],
  ['Sunken Iron Strongbox', 8.5, 140, 'chest'],
  ['Royal Crimson Coffer', 9.2, 210, 'chest'],
  ['Waterlogged Coin Pouch', 1.8, 85, 'treasure'],
  ['Drifting Bottle Scroll', 0.9, 90, 'map'],
  ['Weathered Sea Chart', 0.3, 85, 'map'],
  ['Twilight Void-Shard', 1.6, 160, 'treasure'],
  ['Solar Amber Cluster', 2.4, 185, 'treasure'],
  // Row 7 (16 items)
  ['Runic Key of Raido', 0.5, 110, 'key'],
  ['Runic Key of Wynn', 0.5, 115, 'key'],
  ['Astral Gate Key', 0.4, 175, 'key'],
  ['Silver-Bound Sea Chest', 8.8, 175, 'chest'],
  ['Arcane Jewel Chest', 10.5, 280, 'chest'],
  ['Merchant Gold Sack', 2.6, 125, 'treasure'],
  ['Wax-Sealed Envoy Bottle', 0.9, 105, 'map'],
  ['Ancient Sun Doubloon', 0.2, 120, 'treasure'],
  ['Moon-Rune Silver Tael', 0.2, 130, 'treasure'],
  ['Archipelago Treasure Map', 0.3, 140, 'map'],
  ['Mariner Brass Chronometer', 0.6, 155, 'treasure'],
  ['Sapphire Signet Ring', 0.15, 210, 'treasure'],
  ['Painted Ancestor Skull', 2.2, 230, 'treasure'],
  ['Bronze Trilobite Fossil', 3.1, 190, 'treasure'],
  ['Shale Trilobite Plate', 3.4, 180, 'treasure'],
  ['Heartwood Emerald Geode', 2.9, 250, 'treasure'],
];

// =============================================================================
// 5 TRANSCENDENT TIERS (15 Cosmic / Chrono / Eldritch / Paradox / Singularity)
// [spriteKey, name, baseWeight, baseGold, rarityId]
// =============================================================================
export const COSMIC_TRANSCENDENT_LOOT = [
  ['cel_sun_manta',             'Solar Prism-Manta',         18.5, 420,  'celestial'],
  ['cel_constellation_phoenix', 'Astral Star-Phoenix',       22.0, 480,  'celestial'],
  ['cel_comet_jelly',           'Crowned Comet-Jelly',       16.0, 450,  'celestial'],
  ['chr_ocean_hourglass',       'Tide-Bound Hourglass',      26.0, 740,  'chrono'],
  ['chr_astrolabe_sphere',      'Living Chrono-Astrolabe',   31.5, 820,  'chrono'],
  ['chr_clockwork_watch',       'Porcelain Time-Nautilus',   24.0, 790,  'chrono'],
  ['eld_runic_eye_rings',       'Ophanim Eye-Rings',         38.0, 1350, 'eldritch'],
  ['eld_abyssal_crown',         'Sovereign Abyssal Crown',   42.0, 1480, 'eldritch'],
  ['eld_lantern_seraph',        'Astral Moth-Seraph',        34.5, 1410, 'eldritch'],
  ['par_origami_leviathan',     'Fractured Origami-Wyrm',    48.0, 2350, 'paradox'],
  ['par_glitch_hypercube',      'Escher Glitch-Hypercube',   52.0, 2550, 'paradox'],
  ['par_rgb_prism_wings',       'Chromatic Rift-Seraph',     55.0, 2700, 'paradox'],
  ['sng_black_hole',            'Pocket Event-Horizon',      99.0, 4600, 'singularity'],
  ['sng_nebula_seraph',         'Six-Winged Nebula-Dragon', 120.0, 5200, 'singularity'],
  ['sng_bottled_galaxy',        'Sealed Spiral Universe',    88.0, 4900, 'singularity'],
];

// 16 Unique Biome Signature Fish [spriteKey, name, baseWeight, baseGold, rarityId, biomeId]
export const BIOME_UNIQUE_FISH_LOOT = [
  ['bio_royal_koi',          'Royal Ribbon-Koi',         3.2, 62,  'rare',      'peninsula'],
  ['bio_coral_lionfish',     'Anemone Coral-Lionfish',   2.4, 78,  'rare',      'peninsula'],
  ['bio_seaglass_angel',     'Sea-Glass Angelfish',      1.8, 95,  'epic',      'peninsula'],
  ['bio_crown_puffer',       'Crowned Sun-Puffer',       3.8, 145, 'legendary', 'peninsula'],
  ['bio_moss_gar',           'Sporeback Alligator-Gar',  6.4, 88,  'rare',      'marsh'],
  ['bio_lantern_catfish',    'Wisp-Lantern Catfish',     5.2, 112, 'epic',      'marsh'],
  ['bio_bog_salamander',     'Fern-Fin Bog-Eel',         4.1, 105, 'epic',      'marsh'],
  ['bio_turtle_carp',        'Moss-Shell Turtle-Carp',   8.6, 175, 'legendary', 'marsh'],
  ['bio_magma_bass',         'Obsidian Magma-Bass',      5.8, 128, 'epic',      'chasm'],
  ['bio_amber_seahorse',     'Flame-Crest Amberhorse',   2.9, 160, 'legendary', 'chasm'],
  ['bio_furnace_coelacanth', 'Furnace Coelacanth',      11.5, 220, 'mythic',    'chasm'],
  ['bio_phoenix_carp',       'Blazing Phoenix-Carp',     7.4, 240, 'mythic',    'chasm'],
  ['bio_starry_manta',       'Constellation Void-Manta', 9.2, 195, 'legendary', 'void'],
  ['bio_amethyst_shark',     'Runic Amethyst-Shark',    14.5, 285, 'mythic',    'void'],
  ['bio_phantom_oarfish',    'Tri-Eye Phantom Oarfish', 16.0, 340, 'ancient',   'void'],
  ['bio_void_nautilus',      'Obsidian Void-Nautilus',  11.0, 360, 'ancient',   'void'],
];

// 16 Cursed Relics & Sunken Artifacts [spriteKey, name, baseWeight, baseGold, rarityId, artifactRole]
export const CURSED_RELICS_LOOT = [
  ['rel_rune_compass',     'Runic Mariner Compass',    0.7, 165,  'artifact',  'treasure'],
  ['rel_ghost_bottle',     'Ghost Galleon in Bottle',  1.2, 220,  'artifact',  'map'],
  ['rel_emerald_spyglass', 'Kelp-Wrapped Spyglass',    1.1, 185,  'artifact',  'treasure'],
  ['rel_diving_helmet',    'Abyssal Pearl Helmet',     9.4, 260,  'artifact',  'treasure'],
  ['rel_kraken_crown',     'Sapphire Kraken Crown',    2.8, 340,  'legendary', 'treasure'],
  ['rel_pearl_goblet',     'Emerald Pearl Chalice',    2.2, 290,  'artifact',  'treasure'],
  ['rel_serpent_ring',     'Cursed Serpent Signet',    0.2, 310,  'legendary', 'treasure'],
  ['rel_jade_idol',        'Carved Sea-Deity Idol',    4.5, 275,  'artifact',  'treasure'],
  ['rel_arcane_grimoire',  'Chained Abyssal Grimoire', 3.4, 420,  'mythic',    'treasure'],
  ['rel_caged_prism',      'Gilded Crystal Cage',      1.9, 390,  'relic',     'treasure'],
  ['rel_leviathan_tooth',  'Amber Leviathan Fang',     2.6, 360,  'relic',     'treasure'],
  ['rel_porcelain_mask',   'Golden-Eye Sea Mask',      1.3, 440,  'relic',     'treasure'],
  ['rel_clockwork_heart',  'Living Clockwork Heart',   2.4, 780,  'chrono',    'treasure'],
  ['rel_galaxy_mirror',    'Star-Galaxy Mirror Shard', 1.5, 1320, 'eldritch',  'treasure'],
  ['rel_sundial_key',      'Starlight Sundial Key',    0.6, 620,  'celestial', 'key'],
  ['rel_obsidian_cube',    'Paradox Obsidian Cube',    4.2, 2150, 'paradox',   'treasure'],
];

// 9 Colossal Boss Leviathans [spriteKey, name, baseWeight, baseGold, rarityId]
export const BOSS_LEVIATHANS_LOOT = [
  ['boss_reef_dragon',      'Emerald Reef-Dragon',       44.0, 380,  'legendary'],
  ['boss_shipwreck_crab',   'Galleon-Back Dreadcrab',    58.0, 440,  'mythic'],
  ['boss_glacial_whale',    'Runic Glacial Whale',       72.0, 560,  'ancient'],
  ['boss_magma_leviathan',  'Obsidian Magma-Leviathan',  66.0, 620,  'ancient'],
  ['boss_clockwork_kraken', 'Brass Furnace-Kraken',      80.0, 920,  'chrono'],
  ['boss_volcanic_hydra',   'Tri-Headed Basalt Hydra',   74.0, 680,  'relic'],
  ['boss_sun_leviathan',    'Six-Winged Sun-Leviathan',  96.0, 1150, 'celestial'],
  ['boss_cathedral_jelly',  'Cathedral Abyssal Jelly',  105.0, 1750, 'eldritch'],
  ['boss_void_serpent',     'Singularity World-Eater',  160.0, 5600, 'singularity'],
];

export const BAIT_TYPES = [
  { id: 'worm',      index: 0, name: 'Red Earthworm',       unlockLvl: 1,  luckBonus: 0.0,  biteBonus: 0.0,  artifactBonus: 0.0 },
  { id: 'grub',      index: 1, name: 'Plump Wood-Grub',     unlockLvl: 2,  luckBonus: 0.20, biteBonus: 0.10, artifactBonus: 0.0 },
  { id: 'firefly',   index: 2, name: 'Luminous Firefly',    unlockLvl: 3,  luckBonus: 0.45, biteBonus: 0.18, artifactBonus: 0.20 },
  { id: 'feather1',  index: 3, name: 'Prism Fly-Feather',   unlockLvl: 4,  luckBonus: 0.75, biteBonus: 0.25, artifactBonus: 0.15 },
  { id: 'feather2',  index: 4, name: 'Dusk Mystic Plume',   unlockLvl: 6,  luckBonus: 1.15, biteBonus: 0.32, artifactBonus: 0.30 },
  { id: 'spoon',     index: 5, name: 'Silver Flash-Spoon',  unlockLvl: 8,  luckBonus: 1.65, biteBonus: 0.40, artifactBonus: 0.50 },
  { id: 'lure',      index: 6, name: 'Apex Tiger-Crank',    unlockLvl: 10, luckBonus: 2.30, biteBonus: 0.50, artifactBonus: 0.75 },
  { id: 'moth',      index: 7, name: 'Starlight Moth Lure', unlockLvl: 11, luckBonus: 3.20, biteBonus: 0.62, artifactBonus: 1.0,  cosmicKey: 'gear_lure_moth' },
  { id: 'nebula',    index: 8, name: 'Bottled Nebula-Worm', unlockLvl: 12, luckBonus: 4.40, biteBonus: 0.74, artifactBonus: 1.35, cosmicKey: 'gear_lure_nebula' },
  { id: 'clockfish', index: 9, name: 'Chrono-Brass Minnow', unlockLvl: 14, luckBonus: 6.00, biteBonus: 0.88, artifactBonus: 1.75, cosmicKey: 'gear_lure_clockfish' },
  { id: 'glitch',    index: 10, name: 'Paradox Prism-Lure', unlockLvl: 15, luckBonus: 8.50, biteBonus: 1.05, artifactBonus: 2.25, cosmicKey: 'gear_lure_glitch' },
];

// 3 Specializations for Individual Pier & Shore Auto-Fisher Winches (Sheet 2 Drones!)
export const DRONE_MODES = [
  {
    id: 'speed',
    droneSpriteIdx: 0, // Bronze drone
    name: 'Bronze Skimmer (Speed)',
    short: 'Speed',
    desc: 'Casts 35% faster for rapid river fish & steady coin hauls.',
  },
  {
    id: 'deep',
    droneSpriteIdx: 1, // Blue drone
    name: 'Cobalt Diver (Deep)',
    short: 'Deep',
    desc: 'Probes deeper shelves to hook Rare & Epic species.',
  },
  {
    id: 'treasure',
    droneSpriteIdx: 2, // Red drone
    name: 'Crimson Magnet (Relics)',
    short: 'Relics',
    desc: 'Targets sunken Chests, Keys, Maps & recyclable Scrap.',
  },
];

// Scrap Workbench Crafting Recipes (in Cabin)
export const WORKBENCH_RECIPES = [
  {
    id: 'craft_chum',
    name: 'Frenzy Chum Bucket',
    scrapCost: 4,
    desc: 'Spawns a boiling Feeding Frenzy hotspot in the lake (+200% Rare/Epic bite rate!).',
  },
  {
    id: 'craft_key',
    name: 'Skeleton Lockpick Key',
    scrapCost: 7,
    desc: 'Forges +1 Master Key to unlock any fished-up Sunken Chest.',
  },
  {
    id: 'craft_winch_kit',
    name: 'Winch Gear Kit',
    scrapCost: 11,
    desc: 'Grants +1 Winch Upgrade Token (builds or upgrades any Pier Winch for 0 gold!).',
  },
  {
    id: 'craft_lure_boost',
    name: 'Artisan Lure Bundle',
    scrapCost: 14,
    desc: 'Upgrades Baits & Lures Mastery (+1 Lv) or awards +180g if maxed.',
  },
];

// Village Quest Board Templates (at Crossroads Signpost)
export const QUEST_TEMPLATES = [
  {
    type: 'any_fish',
    title: 'Tavern Fish Fry',
    desc: 'Deliver 3 fresh fish of any species to the innkeeper.',
    target: 3,
    rewardGold: 95,
    rewardScrap: 3,
    rewardKeys: 0,
    match: (it) => it.category === 'fish',
  },
  {
    type: 'rare_fish',
    title: 'Collector\'s Prize',
    desc: 'Catch 2 Rare or higher-tier fish from mid or deep waters.',
    target: 2,
    rewardGold: 165,
    rewardScrap: 4,
    rewardKeys: 1,
    match: (it) => it.category === 'fish' && it.rarityIndex >= 3,
  },
  {
    type: 'cleanup_junk',
    title: 'Cove Shoreline Cleanup',
    desc: 'Haul out 2 pieces of sunken Junk for recycling.',
    target: 2,
    rewardGold: 75,
    rewardScrap: 6,
    rewardKeys: 0,
    match: (it) => it.category === 'junk',
  },
  {
    type: 'giant_catch',
    title: 'Angler\'s Tall Tale',
    desc: 'Land 1 Giant or Royal-sized fish.',
    target: 1,
    rewardGold: 150,
    rewardScrap: 3,
    rewardKeys: 1,
    match: (it) => it.category === 'fish' && (it.sizeId === 'giant' || it.sizeId === 'royal'),
  },
  {
    type: 'artifact_hunt',
    title: 'Antiquarian Request',
    desc: 'Recover 1 Sunken Artifact, Key, Map, or Chest.',
    target: 1,
    rewardGold: 185,
    rewardScrap: 5,
    rewardKeys: 0,
    match: (it) => it.category === 'artifact',
  },
];

export const UPGRADE_TRACKS = [
  {
    id: 'reelStrength',
    name: 'Rod, Reel & Line Tier',
    equipCategory: 'rod',
    maxLevel: 10,
    baseCost: 25,
    costScale: 1.72,
    description: 'Widens the green safe-tension zone, absorbs Boss Thrash bursts, and unlocks heavy trench leviathans.',
    statFormat: (lvl) => `Safe Zone +${(lvl - 1) * 9}% • Pull +${(lvl - 1) * 14}%`,
  },
  {
    id: 'castRange',
    name: 'Hook & Casting Reach',
    equipCategory: 'hook',
    maxLevel: 10,
    baseCost: 30,
    costScale: 1.75,
    description: 'Extends cast distance across Mid, Deep, and Abyssal zones (both from shore and aboard your Rowboat!).',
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
    description: 'Unlocks rare lures (Firefly, Feathers, Spoons) and shifts spawn chances toward Epic, Chests, Mythic & Relic pools.',
    statFormat: (lvl) => `Rare Luck x${(1 + (lvl - 1) * 0.45).toFixed(2)} • Bite +${(lvl - 1) * 10}%`,
  },
  {
    id: 'autoEfficiency',
    name: 'Dock Crate & Drone Tech',
    equipCategory: 'autofisher',
    maxLevel: 10,
    baseCost: 40,
    costScale: 1.75,
    description: 'Expands Dock Autocatch Crate capacity and accelerates all built Pier & Shore Winch drones.',
    statFormat: (lvl) => {
      const cap = 15 + (lvl - 1) * 8;
      const spd = (lvl - 1) * 10;
      return `Crate Cap: ${cap} • Global Drone Speed +${spd}%`;
    },
  },
];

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
    requirementText: 'Recover any Sunken Artifact or Chest',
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
