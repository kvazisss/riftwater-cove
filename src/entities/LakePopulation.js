import * as THREE from 'three';
import { RARITY_TIERS, FISH_SIZES, BAIT_TYPES } from '../data/gameData.js';
import { getShoreX, DOCK_BOUNDS } from '../world/WorldBuilder.js';
import { quantizeSpriteToPPU } from '../gfx/SpriteAtlasSlicer.js';

export class LakePopulation {
  constructor(scene, catalog) {
    this.scene = scene;
    this.catalog = catalog;
    this.group = new THREE.Group();
    this.hotspotGroup = new THREE.Group();
    this.scene.add(this.group);
    this.scene.add(this.hotspotGroup);

    this.swimmers = [];
    this.hotspots = [];
    this.frenzySpawnTimer = 36;
  }

  setCatalog(catalog) {
    this.catalog = catalog;
  }

  createPixelCrabSprite() {
    if (this._crabSprite) return this._crabSprite;
    const c = document.createElement('canvas');
    c.width = 14;
    c.height = 10;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const px = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x, y, w, h);
    };
    // Crisp 16-bit shoreline crab (bright coral-orange shell, claws & tiny legs)
    // Claws
    px(1, 1, 3, 2, '#ff6b42');
    px(10, 1, 3, 2, '#ff6b42');
    px(2, 3, 2, 1, '#c93c24');
    px(10, 3, 2, 1, '#c93c24');
    // Shell outline & body
    px(3, 3, 8, 5, '#6b1d14');
    px(4, 4, 6, 3, '#e85132');
    px(5, 4, 4, 1, '#ff8659');
    // Tiny dark eyes
    px(5, 3, 1, 1, '#1a0a08');
    px(8, 3, 1, 1, '#1a0a08');
    // Legs (3 pairs)
    px(1, 5, 2, 1, '#b83520');
    px(1, 7, 2, 1, '#b83520');
    px(2, 8, 2, 1, '#8c2416');
    px(11, 5, 2, 1, '#b83520');
    px(11, 7, 2, 1, '#b83520');
    px(10, 8, 2, 1, '#8c2416');

    const texture = new THREE.CanvasTexture(c);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    this._crabSprite = { texture, width: 14, height: 10 };
    return this._crabSprite;
  }

  /**
   * Concept-Grade Underwater Fish & Lakebed Shadow Shader:
   * - Enforces NearestFilter & zero mipmaps on every underwater texture.
   * - Supports colorful shallow fish/crabs (preserveColor), crisp mid-water dark silhouettes,
   *   and low-contrast deep abyssal leviathans with tiny 1-2px cyan/gold eye glints!
   */
  createSwimMaterial({
    texture,
    headAtLeft = true,
    waterColor = '#1c627d',
    submergeMix = 0.14,
    opacity = 0.94,
    rarityColor = '#4df8ff',
    rarityRim = 0.0,
    isShadow = false,
    additiveGlow = false,
    preserveColor = false,
    eyeGlint = false,
    eyeColor = '#46f4ff',
  }) {
    if (texture) {
      texture.minFilter = THREE.NearestFilter;
      texture.magFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
    }
    return new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: additiveGlow ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: texture },
        uTime: { value: 0 },
        uPhase: { value: 0 },
        uSwimPhase: { value: 0 },
        uSwimAmp: { value: 0.06 },
        uFlipX: { value: 0.0 },
        uHeadLeft: { value: headAtLeft ? 1.0 : 0.0 },
        uWaterColor: { value: new THREE.Color(waterColor) },
        uSubmergeMix: { value: submergeMix },
        uOpacity: { value: opacity },
        uRarityColor: { value: new THREE.Color(rarityColor) },
        uRarityRim: { value: rarityRim },
        uIsShadow: { value: isShadow ? 1.0 : 0.0 },
        uPreserveColor: { value: preserveColor ? 1.0 : 0.0 },
        uEyeGlint: { value: eyeGlint ? 1.0 : 0.0 },
        uEyeColor: { value: new THREE.Color(eyeColor) },
      },
      vertexShader: `
        uniform float uSwimPhase;
        uniform float uSwimAmp;
        uniform float uFlipX;
        uniform float uHeadLeft;
        varying vec2 vUv;

        void main() {
          float texU = uFlipX > 0.5 ? (1.0 - uv.x) : uv.x;
          vUv = vec2(texU, uv.y);

          float rawHeadLeft = uHeadLeft > 0.5 ? texU : (1.0 - texU);
          float tailFactor = clamp(rawHeadLeft, 0.0, 1.0);

          // Integrated constant-frequency tail wave (NEVER accelerates as elapsedTime grows!)
          float wave = sin(tailFactor * 4.5 - uSwimPhase);
          float lateralBend = wave * uSwimAmp * pow(tailFactor, 1.6);

          vec3 pos = position;
          pos.z += lateralBend;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uTime;
        uniform float uPhase;
        uniform float uHeadLeft;
        uniform vec3 uWaterColor;
        uniform float uSubmergeMix;
        uniform float uOpacity;
        uniform vec3 uRarityColor;
        uniform float uRarityRim;
        uniform float uIsShadow;
        uniform float uPreserveColor;
        uniform float uEyeGlint;
        uniform vec3 uEyeColor;
        varying vec2 vUv;

        void main() {
          vec4 tex = texture2D(uMap, clamp(vUv, 0.002, 0.998));
          if (tex.a < 0.15) discard;

          // Undulating Lakebed Silhouette Shadow Mode!
          if (uIsShadow > 0.5) {
            gl_FragColor = vec4(vec3(0.02, 0.11, 0.14), tex.a * uOpacity);
            return;
          }

          // Shallow Colorful Fish & Shoreline Crabs (vivid sprite blended gently under #4fd1c5 water)
          if (uPreserveColor > 0.5) {
            vec3 shallowRgb = mix(tex.rgb, uWaterColor, uSubmergeMix);
            gl_FragColor = vec4(shallowRgb, tex.a * uOpacity);
            return;
          }

          float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          // Clean, uniform underwater fish silhouette tint (no stray bright blocks or detached artifacts)
          vec3 silhouetteRgb = mix(uWaterColor * 0.24, uWaterColor * 0.38, clamp(lum * 0.75, 0.0, 1.0));
          gl_FragColor = vec4(silhouetteRgb, tex.a * uOpacity);
        }
      `,
    });
  }

  populateForBiome(biome) {
    this.currentBiomeId = biome?.id || 'peninsula';
    this.currentBiomeGoldMult = biome?.goldMult || 1.0;
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.swimmers = [];
    this.clearHotspots('frenzy');

    const sh = this.catalog?.sheet2?.shadows;
    if (!sh) return;

    const isTutorialBiome = biome?.id === 'peninsula';
    const shallowWaterCol = biome?.id === 'peninsula' ? '#4fd1c5' : (biome?.waterShallow || '#4fd1c5');
    const midWaterCol = biome?.id === 'peninsula' ? '#1f7491' : (biome?.waterMid || '#2d99ad');
    const abyssNavyCol = '#0e3b56';

    const prog = sh.progressive || [];
    const baseSil = prog[0] || prog[1];
    const medSil = prog[1] || prog[0];
    const rareSil = prog[2] || prog[1] || prog[0];
    const deepSil = prog[3] || prog[2] || prog[0];
    if (!baseSil) return;

    // Pick biome-native small fish sprites for the Shallow Zone (never green river perch swimming in lava!)
    const biomeNativeFish = (this.catalog?.lootCatalog || [])
      .filter((it) => it.category === 'fish' && it.biomeId === biome?.id && it.rarityIndex >= 1 && it.rarityIndex <= 3 && it.sprite?.texture);
    const smallColorfulFish = (biomeNativeFish.length > 0
      ? biomeNativeFish
      : (this.catalog?.lootCatalog || []).filter((it) => it.category === 'fish' && it.rarityIndex >= 1 && it.rarityIndex <= 3 && it.sprite?.texture)
    )
      .slice(0, 6)
      .map((it) => it.sprite);
    const crabSpr = this.createPixelCrabSprite();
    const isMoltenOrVoid = biome?.id === 'chasm' || biome?.id === 'void';

    // -------------------------------------------------------------------------
    // 1. SHALLOW ZONE (~35% width, distShore 1.1..4.3): Biome-Native Shallow Fish & Coastal Crabs
    // -------------------------------------------------------------------------
    [
      { spr: smallColorfulFish[0] || baseSil, minOff: 1.3, maxOff: 3.9, zMin: -5.2, zMax: -1.4, h: 0.48, spd: 0.40, color: Boolean(smallColorfulFish[0]) },
      { spr: smallColorfulFish[1] || medSil,  minOff: 1.6, maxOff: 4.2, zMin: -0.6, zMax: 2.6,  h: 0.50, spd: 0.36, color: Boolean(smallColorfulFish[1]) },
      { spr: smallColorfulFish[2] || baseSil, minOff: 1.5, maxOff: 4.1, zMin: 1.8,  zMax: 5.4,  h: 0.46, spd: 0.38, color: Boolean(smallColorfulFish[2]) },
      { spr: smallColorfulFish[3] || baseSil, minOff: 1.9, maxOff: 4.3, zMin: -3.6, zMax: 0.4,  h: 0.44, spd: 0.34, color: Boolean(smallColorfulFish[3]) },
    ].forEach((sc, i) => {
      this.spawnAnimatedSwimmer(sc.spr, {
        seed: i * 7 + 5,
        minOffset: sc.minOff,
        maxOffset: sc.maxOff,
        zMin: sc.zMin,
        zMax: sc.zMax,
        heightWorld: sc.h,
        layerY: 0.095,
        altitude: 0.16,
        speed: sc.spd,
        headAtLeft: sc.color ? true : false,
        waterColor: shallowWaterCol,
        submergeMix: sc.color ? (isMoltenOrVoid ? 0.52 : 0.24) : 0.80,
        opacity: sc.color ? (isMoltenOrVoid ? 0.72 : 0.84) : 0.46,
        castBedShadow: false,
        rarityTier: 0,
        rarityAuraColor: null,
        rarityRim: 0.0,
        isDeepBoss: false,
        preserveColor: sc.color,
      });
    });

    // Shoreline Crabs ONLY in sunlit sandy coastal biomes (never inside ice, lava, or cosmic void!)
    if (biome?.id === 'peninsula' || biome?.id === 'atoll') {
      [
        { minOff: 1.15, maxOff: 2.85, zMin: -4.2, zMax: -1.2, spd: 0.15 },
        { minOff: 1.25, maxOff: 3.10, zMin: 2.2,  zMax: 5.6,  spd: 0.14 },
      ].forEach((cr, i) => {
        this.spawnAnimatedSwimmer(crabSpr, {
          seed: 51 + i * 17,
          minOffset: cr.minOff,
          maxOffset: cr.maxOff,
          zMin: cr.zMin,
          zMax: cr.zMax,
          heightWorld: 0.48,
          layerY: 0.075,
          altitude: 0.04,
          speed: cr.spd,
          headAtLeft: false,
          waterColor: shallowWaterCol,
          submergeMix: 0.22,
          opacity: 0.86,
          castBedShadow: false,
          rarityTier: 0,
          rarityAuraColor: null,
          rarityRim: 0.0,
          isDeepBoss: false,
          preserveColor: true,
          isCrab: true,
        });
      });
    }

    // -------------------------------------------------------------------------
    // 2. MID-DEPTH TRANSITION ZONE (~50% width, distShore 5.1..10.6):
    //    Distinct medium-to-large dark fish silhouettes gliding smoothly through cerulean-teal!
    // -------------------------------------------------------------------------
    [
      { spr: medSil,  minOff: 5.1, maxOff: 8.2,  zMin: -5.4, zMax: -1.2, h: 0.82, spd: 0.33, col: '#8ef8ff', tier: 1 },
      { spr: rareSil, minOff: 5.4, maxOff: 8.8,  zMin: -0.8, zMax: 3.4,  h: 0.96, spd: 0.30, col: '#ffe88a', tier: 2 },
      { spr: deepSil, minOff: 6.2, maxOff: 9.8,  zMin: 1.6,  zMax: 6.2,  h: 1.10, spd: 0.27, col: '#d8a6ff', tier: 3 },
      { spr: rareSil, minOff: 6.6, maxOff: 10.4, zMin: -4.4, zMax: 0.8,  h: 1.04, spd: 0.28, col: null,      tier: 0 },
      { spr: deepSil, minOff: 7.2, maxOff: 10.6, zMin: 0.2,  zMax: 5.2,  h: 1.24, spd: 0.25, col: null,      tier: 0 },
    ].forEach((rc, idx) => {
      this.spawnAnimatedSwimmer(rc.spr, {
        seed: 23 + idx * 13,
        minOffset: rc.minOff,
        maxOffset: rc.maxOff,
        zMin: rc.zMin,
        zMax: rc.zMax,
        heightWorld: rc.h,
        layerY: 0.075,
        altitude: 0.28,
        speed: rc.spd,
        headAtLeft: false,
        waterColor: midWaterCol,
        submergeMix: 0.86,
        opacity: 0.50,
        castBedShadow: false,
        rarityTier: rc.tier,
        rarityAuraColor: rc.col,
        rarityRim: rc.col ? 0.30 : 0.0,
        isDeepBoss: false,
        preserveColor: false,
      });
    });

    // -------------------------------------------------------------------------
    // 3. NARROW DEEP ABYSSAL EDGE (~10-15% width, distShore 11.9..14.4):
    //    ZERO small fish, ZERO crabs, ZERO bright props.
    //    ONLY 2 rare, colossal Leviathan silhouettes (2.4x–3.1x scale), low-contrast dark navy
    //    (opacity 0.28–0.32) with tiny 1–2px cyan or gold eye glints!
    // -------------------------------------------------------------------------
    [
      { spr: deepSil, minOff: 11.9, maxOff: 14.1, zMin: -5.8, zMax: 0.4, h: 2.45, spd: 0.16, opacity: 0.32, eyeColor: '#46f4ff' },
      { spr: deepSil, minOff: 12.1, maxOff: 14.4, zMin: 1.2,  zMax: 7.2, h: 3.05, spd: 0.14, opacity: 0.28, eyeColor: '#ffd659' },
    ].forEach((lev, idx) => {
      this.spawnAnimatedSwimmer(lev.spr, {
        seed: 83 + idx * 29,
        minOffset: lev.minOff,
        maxOffset: lev.maxOff,
        zMin: lev.zMin,
        zMax: lev.zMax,
        heightWorld: lev.h,
        layerY: 0.055,
        altitude: 0.45,
        speed: lev.spd,
        headAtLeft: false,
        waterColor: abyssNavyCol,
        submergeMix: 0.94,
        opacity: lev.opacity,
        castBedShadow: false,
        rarityTier: 0,
        rarityAuraColor: null,
        rarityRim: 0.0,
        isDeepBoss: true,
        preserveColor: false,
        eyeGlint: false,
        eyeColor: lev.eyeColor,
      });
    });

    if (!isTutorialBiome) {
      this.spawnHotspot('frenzy', 8.4, 0.7, 55);
    }
  }

  clearHotspots(onlyType = null) {
    for (let i = this.hotspots.length - 1; i >= 0; i--) {
      if (!onlyType || this.hotspots[i].type === onlyType) {
        this.hotspotGroup.remove(this.hotspots[i].holder);
        this.hotspots.splice(i, 1);
      }
    }
  }

  spawnHotspot(type = 'frenzy', customX = null, customZ = null, duration = 50) {
    const rippleFrames = this.catalog?.sheet3?.vfx?.waterSplashFrames;
    const ringTex = rippleFrames && rippleFrames.length > 0
      ? rippleFrames[rippleFrames.length - 2].texture
      : null;
    if (!ringTex) return null;

    const hz = customZ !== null ? customZ : (Math.random() - 0.5) * 12.0;
    const shore = getShoreX(hz);
    const hx = customX !== null
      ? customX
      : shore + (type === 'treasure' ? 4.8 + Math.random() * 7.5 : 2.8 + Math.random() * 6.5);

    const holder = new THREE.Group();
    holder.position.set(hx, 0.165, hz);

    const bId = this.currentBiomeId || 'peninsula';
    const col = type === 'treasure'
      ? 0xffd84d
      : bId === 'chasm' ? 0xff9436
      : bId === 'void'  ? 0xc084fc
      : bId === 'marsh' ? 0x6ff5bd
      : 0x7af5ff;
    const innerCol = type === 'treasure'
      ? 0xfff3b0
      : bId === 'chasm' ? 0xffd27a
      : bId === 'void'  ? 0xe8ccff
      : 0xffffff;
    const size = type === 'treasure' ? 2.4 : 2.2;

    const geo = new THREE.PlaneGeometry(size, size * 0.72);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: ringTex,
      color: col,
      transparent: true,
      opacity: bId === 'chasm' ? 0.68 : 0.84,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 26;
    mesh.frustumCulled = false;
    holder.add(mesh);

    const innerGeo = new THREE.PlaneGeometry(size * 0.58, size * 0.42);
    innerGeo.rotateX(-Math.PI / 2);
    const innerMat = new THREE.MeshBasicMaterial({
      map: ringTex,
      color: innerCol,
      transparent: true,
      opacity: bId === 'chasm' ? 0.52 : 0.72,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    innerMesh.renderOrder = 27;
    innerMesh.frustumCulled = false;
    holder.add(innerMesh);

    this.hotspotGroup.add(holder);
    const hs = {
      type,
      x: hx,
      z: hz,
      radius: 1.85,
      timer: duration,
      splashAcc: 0,
      holder,
      mesh,
      innerMesh,
      mat,
    };
    this.hotspots.push(hs);
    return hs;
  }

  findHotspotAt(x, z) {
    for (const hs of this.hotspots) {
      if (Math.hypot(x - hs.x, z - hs.z) <= hs.radius) return hs;
    }
    return null;
  }

  // Sight-Fishing Bonus: checks if bobber landed near a glowing Rare/Epic/Legendary fish in the pond!
  getNearbyRareFishBoost(x, z) {
    let bestTier = 0;
    for (const f of this.swimmers) {
      if (!f.rarityTier || f.isDeepBoss) continue;
      if (Math.hypot(x - f.x, z - f.z) <= 2.6) {
        if (f.rarityTier > bestTier) bestTier = f.rarityTier;
      }
    }
    return bestTier; // 0 = none, 1 = Rare, 2 = Epic, 3 = Legendary
  }

  consumeHotspot(hs) {
    const idx = this.hotspots.indexOf(hs);
    if (idx >= 0) {
      this.hotspotGroup.remove(hs.holder);
      this.hotspots.splice(idx, 1);
    }
  }

  spawnAnimatedSwimmer(spr, opts) {
    const {
      seed, minOffset, maxOffset, zMin = -8.2, zMax = 8.2, heightWorld, layerY, altitude = 0.25,
      speed, headAtLeft, waterColor, submergeMix, opacity, castBedShadow,
      rarityTier = 0, rarityAuraColor = null, rarityRim = 0.0, isDeepBoss = false,
      preserveColor = false, eyeGlint = false, eyeColor = '#46f4ff', isCrab = false,
    } = opts;

    // Lock underwater fish sprites to the same 36 px/unit unified pixel grid (zero mixels in water!)
    const useSpr = (!isCrab && spr?.canvas) ? quantizeSpriteToPPU(spr, heightWorld, 36) : spr;
    const aspect = useSpr.width / Math.max(1, useSpr.height);
    const widthWorld = heightWorld * aspect;

    const zSpan = Math.max(1.0, zMax - zMin);
    const z = zMin + ((seed * 4.13) % zSpan);
    const shore = getShoreX(z);
    const x = shore + minOffset + ((seed * 5.17) % Math.max(1, maxOffset - minOffset));

    const geo = new THREE.PlaneGeometry(widthWorld, heightWorld, 18, 6);
    geo.rotateX(-Math.PI / 2);

    const mat = this.createSwimMaterial({
      texture: useSpr.texture,
      headAtLeft,
      waterColor,
      submergeMix,
      opacity,
      rarityColor: rarityAuraColor || '#4df8ff',
      rarityRim,
      isShadow: false,
      additiveGlow: false,
      preserveColor,
      eyeGlint,
      eyeColor,
    });

    const holder = new THREE.Group();
    holder.position.set(x, layerY, z);

    const mesh = new THREE.Mesh(geo, mat);
    // Layer 1 (Water Bed & Underwater Fish): strictly BELOW water surface caustics (14) & foam (20)
    mesh.renderOrder = isDeepBoss ? 10 : rarityTier > 0 ? 12 : 11;
    mesh.frustumCulled = false;
    holder.add(mesh);

    // 1. Undulating 3D Depth-Projected Fish Silhouette Shadow on the Lakebed!
    let shadowMesh = null;
    let shadowMat = null;
    if (castBedShadow) {
      shadowMat = this.createSwimMaterial({
        texture: spr.texture,
        headAtLeft,
        waterColor: '#052028',
        submergeMix: 0.0,
        opacity: Math.max(0.14, 0.34 - altitude * 0.35),
        isShadow: true,
        additiveGlow: false,
      });
      shadowMesh = new THREE.Mesh(geo, shadowMat);
      const spread = 0.92 + altitude * 0.28;
      shadowMesh.scale.set(spread, 1, spread * 0.85);
      shadowMesh.position.set(altitude * 0.62, -0.055, altitude * 0.82);
      shadowMesh.renderOrder = 8;
      shadowMesh.frustumCulled = false;
      holder.add(shadowMesh);
    }

    // Subtle beneath-water glint only (never bright additive clouds over the water!)
    const auraMesh = null;
    const auraMat = null;

    this.group.add(holder);

    const ang = (seed * 1.91) % (Math.PI * 2);
    const baseAmp = isCrab ? 0.0 : (isDeepBoss ? heightWorld * 0.032 : heightWorld * 0.048);

    this.swimmers.push({
      holder,
      mesh,
      mat,
      shadowMesh,
      shadowMat,
      auraMesh,
      auraMat,
      x,
      z,
      zMin,
      zMax,
      baseAltitude: altitude,
      heading: ang,
      curSpeed: speed,
      baseSpeed: speed,
      baseAmp,
      minOffset,
      maxOffset,
      headAtLeft,
      rarityTier,
      rarityAuraColor,
      moteTimer: (seed * 0.47) % 2.2,
      isDeepBoss,
      isCrab,
      facingRight: Math.cos(ang) >= 0,
      flipCooldown: 0,
      swimPhase: seed * 1.37,
      state: 'PATROL',
      scareTimer: 0,
      glidePhase: seed * 1.7,
      phase: seed * 1.37,
    });
  }

  scareNear(wx, wz, radius = 2.8) {
    for (const f of this.swimmers) {
      const dx = f.x - wx;
      const dz = f.z - wz;
      const d = Math.hypot(dx, dz);
      if (d < radius && d > 0.01) {
        f.state = 'SCARE';
        f.scareTimer = 0.95;
        f.heading = Math.atan2(dz, dx);
        f.curSpeed = f.baseSpeed * (f.isDeepBoss ? 1.35 : 1.85);
      }
    }
  }

  update(dt, elapsedTime, activeBobber = null, particles = null, envState = null) {
    const isNight = envState?.phaseName === 'night';
    const isTutorial = envState?.biomeId === 'peninsula';

    if (!isTutorial) {
      const activeFrenzies = this.hotspots.filter((h) => h.type === 'frenzy').length;
      if (activeFrenzies < 1) {
        this.frenzySpawnTimer -= dt;
        if (this.frenzySpawnTimer <= 0) {
          this.frenzySpawnTimer = 45 + Math.random() * 25;
          this.spawnHotspot('frenzy');
        }
      }
    }

    for (let i = this.hotspots.length - 1; i >= 0; i--) {
      const hs = this.hotspots[i];
      if (hs.type === 'frenzy') {
        hs.timer -= dt;
        if (hs.timer <= 0) {
          this.hotspotGroup.remove(hs.holder);
          this.hotspots.splice(i, 1);
          continue;
        }
      }
      hs.mesh.rotation.z = elapsedTime * (hs.type === 'treasure' ? 1.4 : 2.2);
      hs.innerMesh.rotation.z = -elapsedTime * 2.8;
      const pulse = 0.92 + Math.sin(elapsedTime * 4.0 + i) * 0.10;
      hs.holder.scale.set(pulse, 1, pulse);

      if (particles) {
        hs.splashAcc += dt;
        if (hs.type === 'frenzy' && hs.splashAcc >= 0.9) {
          hs.splashAcc = 0;
          particles.spawnSplashSequence(hs.x + (Math.random() - 0.5) * 0.8, hs.z + (Math.random() - 0.5) * 0.8, 0.9, 12);
        } else if (hs.type === 'treasure' && hs.splashAcc >= 0.65) {
          hs.splashAcc = 0;
          particles.spawnLootSparkles(hs.x, 0.35, hs.z, 2, false);
        }
      }
    }

    // Calm, Bounded Swimming + 3D Buoyancy Shadow Projection + Rare Bioluminescent Motes!
    for (const f of this.swimmers) {
      if (f.state === 'SCARE') {
        f.scareTimer -= dt;
        f.curSpeed += (f.baseSpeed - f.curSpeed) * Math.min(1, dt * 2.4);
        if (f.scareTimer <= 0) {
          f.state = 'PATROL';
          f.curSpeed = f.baseSpeed;
        }
      } else {
        const glideWave = 0.74 + 0.34 * (Math.sin(elapsedTime * 1.35 + f.glidePhase) * 0.5 + 0.5);
        const targetSpd = f.baseSpeed * glideWave;
        f.curSpeed += (targetSpd - f.curSpeed) * Math.min(1, dt * 3.0);

        if (activeBobber && activeBobber.inWater) {
          const dx = activeBobber.x - f.x;
          const dz = activeBobber.z - f.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 3.5 && dist > 0.55 && (!f.isDeepBoss || activeBobber.depthZone >= 2 || isNight)) {
            const desiredHeading = Math.atan2(dz, dx);
            let diffAng = desiredHeading - f.heading;
            while (diffAng > Math.PI) diffAng -= Math.PI * 2;
            while (diffAng < -Math.PI) diffAng += Math.PI * 2;
            f.heading += diffAng * Math.min(1, dt * 1.8);
            f.curSpeed = Math.min(f.baseSpeed * 1.25, f.curSpeed * 1.05);
          }
        } else {
          f.heading += Math.sin(elapsedTime * 0.58 + f.glidePhase) * 0.26 * dt;
        }
      }

      // Strict speed cap — fish can NEVER accelerate infinitely!
      f.curSpeed = Math.max(0.12, Math.min(f.baseSpeed * 1.90, f.curSpeed));

      let vx = Math.cos(f.heading) * f.curSpeed;
      let vz = Math.sin(f.heading) * f.curSpeed * 0.72;

      f.x += vx * dt;
      f.z += vz * dt;

      if (f.z < f.zMin) {
        f.z = f.zMin;
        f.heading = Math.abs(f.heading);
      } else if (f.z > f.zMax) {
        f.z = f.zMax;
        f.heading = -Math.abs(f.heading);
      }

      const nightShift = isNight && f.isDeepBoss ? -1.4 : 0;
      const shoreNow = getShoreX(f.z);
      let minX = shoreNow + Math.max(1.15, f.minOffset + nightShift);
      const maxX = Math.max(minX + 0.8, shoreNow + f.maxOffset);

      // Gently steer shallow fish around the wooden pier instead of trapping them between minX > maxX!
      if (!f.isDeepBoss && f.x < DOCK_BOUNDS.maxX + 0.25 && f.z > DOCK_BOUNDS.minZ - 0.35 && f.z < DOCK_BOUNDS.maxZ + 0.35) {
        const dockMidZ = (DOCK_BOUNDS.minZ + DOCK_BOUNDS.maxZ) * 0.5;
        if (f.z < dockMidZ) {
          f.z = DOCK_BOUNDS.minZ - 0.36;
          f.heading = -Math.abs(Math.sin(f.heading) < 0.2 ? 0.65 : f.heading);
        } else {
          f.z = DOCK_BOUNDS.maxZ + 0.36;
          f.heading = Math.abs(Math.sin(f.heading) < 0.2 ? 0.65 : f.heading);
        }
      }

      if (f.x < minX) {
        f.x = minX;
        f.heading = (Math.random() - 0.5) * 0.75;
      } else if (f.x > maxX) {
        f.x = maxX;
        f.heading = Math.PI + (Math.random() - 0.5) * 0.75;
      }

      vx = Math.cos(f.heading) * f.curSpeed;
      vz = Math.sin(f.heading) * f.curSpeed * 0.72;

      f.holder.position.x = f.x;
      f.holder.position.z = f.z;

      // Hysteresis + cooldown on horizontal flip so sprites NEVER flicker or jitter!
      if (f.flipCooldown > 0) f.flipCooldown -= dt;
      if (f.flipCooldown <= 0) {
        if (vx > 0.05 && !f.facingRight) {
          f.facingRight = true;
          f.flipCooldown = 0.35;
        } else if (vx < -0.05 && f.facingRight) {
          f.facingRight = false;
          f.flipCooldown = 0.35;
        }
      }
      const goingRight = f.facingRight;
      const wantFlip = f.headAtLeft ? goingRight : !goingRight;
      const flipVal = wantFlip ? 1.0 : 0.0;
      const pitchAngle = f.isCrab ? 0 : Math.atan2(vz, Math.abs(vx) + 0.16) * (goingRight ? -0.38 : 0.38);
      f.mesh.rotation.y = pitchAngle;

      // Constant, calm integrated tail swim phase (zero runaway speed over time!)
      const speedRatio = Math.max(0.75, Math.min(1.40, f.curSpeed / Math.max(0.16, f.baseSpeed)));
      const freq = (f.isCrab ? 0.0 : (f.isDeepBoss ? 2.1 : 3.4)) * speedRatio;
      f.swimPhase = (f.swimPhase + dt * freq) % (Math.PI * 200);
      const amp = f.baseAmp;

      f.mat.uniforms.uTime.value = elapsedTime;
      f.mat.uniforms.uPhase.value = f.phase;
      f.mat.uniforms.uSwimPhase.value = f.swimPhase;
      f.mat.uniforms.uSwimAmp.value = amp;
      f.mat.uniforms.uFlipX.value = flipVal;

      // Live 3D Buoyancy Shadow Physics: shadow offset, spread, and softness respond to fish altitude!
      const liveAlt = Math.max(0.10, f.baseAltitude + Math.sin(elapsedTime * 1.9 + f.phase) * 0.055);
      if (f.shadowMesh && f.shadowMat) {
        f.shadowMesh.rotation.y = pitchAngle;
        f.shadowMesh.position.set(liveAlt * 0.64, -0.055, liveAlt * 0.84);
        const shSpread = 0.90 + liveAlt * 0.32;
        f.shadowMesh.scale.set(shSpread, 1, shSpread * 0.86);
        f.shadowMat.uniforms.uTime.value = elapsedTime;
        f.shadowMat.uniforms.uPhase.value = f.phase;
        f.shadowMat.uniforms.uSwimPhase.value = f.swimPhase;
        f.shadowMat.uniforms.uSwimAmp.value = amp;
        f.shadowMat.uniforms.uFlipX.value = flipVal;
        f.shadowMat.uniforms.uOpacity.value = Math.max(0.11, 0.34 - liveAlt * 0.36);
      }

      // Subtle occasional pixel bubble / glint on rare underwater silhouettes
      if (f.rarityTier > 0 && particles && !f.isDeepBoss) {
        f.moteTimer -= dt;
        if (f.moteTimer <= 0) {
          f.moteTimer = 2.4 + Math.random() * 1.8;
          particles.spawnUnderwaterBubble(
            f.x - Math.cos(f.heading) * 0.20,
            f.z - Math.sin(f.heading) * 0.16,
            '#c8fbff',
            0.16
          );
        }
      }
    }
  }

  getDepthZone(x, z) {
    const southPull = z > 1.8 ? Math.min(2.4, (z - 1.8) * 0.35) : 0;
    const distFromShore = (x - getShoreX(z)) + southPull;
    if (distFromShore >= 15.8) return 3; // Бездна (только с лодки!)
    if (distFromShore >= 11.8) return 2; // Глубина (хорошая удочка/леска или лодка)
    if (distFromShore >= 7.2) return 1;  // Средняя глубина (доступна с пирса)
    return 0;                            // Мелководье
  }

  computeCatchOdds({
    depthZone = 0,
    upgrades = {},
    selectedBaitId = 'worm',
    trophyBuffs = {},
    isAutoFisher = false,
    autoQualityStars = 0,
    hotspotType = null,
    rareSightTier = 0,
    isNight = false,
    isRaining = false,
  }) {
    const baitLvl = upgrades.baitPotency || 1;
    const reelLvl = upgrades.reelStrength || 1;
    const baitObj = BAIT_TYPES.find((b) => b.id === selectedBaitId) || BAIT_TYPES[0];
    const qStars = Math.max(0, Math.min(5, Number(autoQualityStars) || 0));

    const frenzyMult = hotspotType === 'frenzy' ? 1.85 : 1.0;
    const sightMult = rareSightTier > 0 ? 1.20 + rareSightTier * 0.22 : 1.0;
    const weatherMult =
      (isRaining ? 1.18 + (trophyBuffs.rainLuck || 0) : 1.0) *
      (isNight ? 1.15 + (trophyBuffs.nightLuck || 0) : 1.0);
    // Clean, transparent luck multiplier directly from equipped Bait + Rod + Trophies
    const luckMultiplier =
      (1 + (trophyBuffs.luckBonus || 0)) *
      (1 + depthZone * 0.32) *
      frenzyMult *
      sightMult *
      weatherMult;

    // Auto-Rod max rarity scales with Quality Stars (0..5★); Mythic & Legendary stay manual-only!
    const maxRarityIdx = isAutoFisher
      ? (qStars >= 3 ? 4 : 3)
      : Math.min(
          RARITY_TIERS.length - 1,
          2 + Math.floor(reelLvl * 0.55) + depthZone + (hotspotType === 'frenzy' ? 1 : 0) + (rareSightTier >= 3 ? 1 : 0)
        );

    const weights = RARITY_TIERS.map((tier, idx) => {
      if (isAutoFisher) {
        if (idx >= 5) return 0; // Mythic & Legendary stay manual-only
        if (tier.id === 'junk')     return tier.chance * [1.15, 0.80, 0.50, 0.28, 0.14, 0.05][qStars];
        if (tier.id === 'common')   return tier.chance * [1.20, 1.05, 0.92, 0.80, 0.70, 0.60][qStars];
        if (tier.id === 'uncommon') return tier.chance * [0.85, 1.02, 1.15, 1.25, 1.32, 1.40][qStars];
        if (tier.id === 'rare')     return tier.chance * [0.16, 0.34, 0.55, 0.78, 0.98, 1.20][qStars];
        if (tier.id === 'epic')     return qStars >= 3 ? tier.chance * [0, 0, 0, 0.20, 0.36, 0.56][qStars] : 0;
        return 0;
      }

      const aboveReelCap = idx > maxRarityIdx;
      const aboveZoneCap =
        hotspotType !== 'frenzy' &&
        tier.minZone > depthZone + (isNight ? 1 : 0);

      // Jackpot micro-odds: Mythic/Legendary can still appear rarely even before deep zones
      if (aboveReelCap || aboveZoneCap) {
        const gap = Math.max(1, idx - maxRarityIdx, tier.minZone - depthZone);
        const depthBonus = 1 + depthZone * 0.65;
        const baseMicro = tier.chance * 0.03 * Math.pow(0.32, gap - 1);
        return Math.max(0.002, baseMicro * depthBonus * Math.pow(luckMultiplier, 0.35));
      }

      if (tier.id === 'junk') {
        if (hotspotType === 'frenzy' || rareSightTier > 0) return 0;
        return Math.max(2.0, (tier.chance * 1.35) / (1 + (baitLvl - 1) * 0.22 + depthZone * 0.25));
      }
      if (tier.id === 'common') {
        if (hotspotType === 'frenzy' || rareSightTier > 0) return tier.chance * 0.35;
        return tier.chance * (1.25 - depthZone * 0.14);
      }
      if (tier.id === 'uncommon') {
        return tier.chance * (1 + (luckMultiplier - 1) * 0.18 + depthZone * 0.10);
      }
      if (tier.id === 'rare') {
        const artifactBoost = 1 + (baitObj.artifactBonus || 0) * 0.25 + (trophyBuffs.artifactBonus || 0) * 0.2;
        return tier.chance * 0.72 * artifactBoost * Math.pow(luckMultiplier, 0.55);
      }
      // Controlled, realistic scaling for Epic / Mythic / Legendary
      const highTierDamp = idx >= 6 ? 0.30 : idx >= 5 ? 0.42 : 0.60;
      const rodRarityBoost = idx >= 4 ? (1 + (trophyBuffs.rarityBoost || 0)) : 1.0;
      return tier.chance * highTierDamp * rodRarityBoost * Math.pow(luckMultiplier, 0.54 + idx * 0.05);
    });

    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    const breakdown = RARITY_TIERS.map((tier, idx) => ({
      tier,
      idx,
      weight: weights[idx],
      pct: (weights[idx] / totalW) * 100,
      locked: weights[idx] <= 0,
      isJackpotMicro: idx > maxRarityIdx || tier.minZone > depthZone + (isNight ? 1 : 0),
    }));

    return { weights, totalW, luckMultiplier, maxRarityIdx, baitObj, breakdown };
  }

  rollCatch({
    depthZone = 0,
    upgrades,
    selectedBaitId = 'worm',
    trophyBuffs,
    isAutoFisher = false,
    autoQualityStars = 0,
    hotspotType = null,
    rareSightTier = 0,
    isNight = false,
    isRaining = false,
  }) {
    const pool = this.catalog?.lootCatalog || [];
    if (pool.length === 0) return null;

    if (hotspotType === 'treasure') {
      const treasurePool = pool.filter(
        (it) => it.artifactRole === 'chest' || it.artifactRole === 'treasure' || it.rarityIndex >= 5
      );
      const chosen = treasurePool[Math.floor(Math.random() * treasurePool.length)] || pool[pool.length - 1];
      return this.instantiateCaughtItem(chosen, FISH_SIZES[2], trophyBuffs);
    }

    const { weights, totalW, luckMultiplier } = this.computeCatchOdds({
      depthZone,
      upgrades,
      selectedBaitId,
      trophyBuffs,
      isAutoFisher,
      autoQualityStars,
      hotspotType,
      rareSightTier,
      isNight,
      isRaining,
    });

    let r = Math.random() * totalW;
    let chosenRarity = RARITY_TIERS[1];
    for (let i = 0; i < RARITY_TIERS.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        chosenRarity = RARITY_TIERS[i];
        break;
      }
    }

    const biomeId = this.currentBiomeId || 'peninsula';
    const isJunkTier = chosenRarity.id === 'junk';

    let candidates;
    if (isJunkTier) {
      candidates = pool.filter((item) => item.rarityId === 'junk');
    } else {
      const biomeFish = pool.filter((item) => item.category === 'fish' && item.biomeId === biomeId);
      const matchingRelics = pool.filter((item) => item.category === 'artifact' && item.rarityId === chosenRarity.id);
      const matchingFish = biomeFish.filter((item) => item.rarityId === chosenRarity.id);
      candidates = [...matchingFish, ...matchingRelics];
      if (candidates.length === 0 && biomeFish.length > 0) {
        const targetIdx = RARITY_TIERS.findIndex((t) => t.id === chosenRarity.id);
        let bestDist = Infinity;
        for (const f of biomeFish) {
          const d = Math.abs((f.rarityIndex ?? 1) - targetIdx);
          if (d < bestDist) bestDist = d;
        }
        candidates = biomeFish.filter((f) => Math.abs((f.rarityIndex ?? 1) - targetIdx) === bestDist);
      }
    }
    if (!candidates || candidates.length === 0) {
      candidates = pool.filter((item) => item.category === 'fish' && item.biomeId === biomeId);
      if (candidates.length === 0) candidates = pool.filter((item) => item.category === 'fish');
    }

    const candWeights = candidates.map((it) => {
      let w = 1.0;
      if (isRaining && it.rainBoost) w *= 2.6;
      if (isNight && it.nightBoost) w *= 2.6;
      return w;
    });
    const sumCW = candWeights.reduce((a, b) => a + b, 0);
    let cr = Math.random() * sumCW;
    let baseItem = candidates[0];
    for (let i = 0; i < candidates.length; i++) {
      cr -= candWeights[i];
      if (cr <= 0) {
        baseItem = candidates[i];
        break;
      }
    }

    let sizeObj = FISH_SIZES[1];
    if (baseItem.forceTiny) {
      sizeObj = FISH_SIZES[0];
    } else if (baseItem.category === 'fish') {
      const baitLvl = upgrades?.baitPotency || 1;
      const rodGiant = (trophyBuffs?.giantBonus || 0) * 0.22;
      const sizeBonus = (baitLvl - 1) * 0.015 + depthZone * 0.025 + (hotspotType === 'frenzy' ? 0.08 : 0) + rodGiant;
      const qStars = Math.max(0, Math.min(5, Number(autoQualityStars) || 0));
      const sWeights = FISH_SIZES.map((sz, idx) => {
        if (isAutoFisher) {
          if (idx === 3) return qStars >= 5 ? sz.chance * 0.55 : 0;
          if (idx === 2) return sz.chance * (0.55 + qStars * 0.14);
          return sz.chance;
        }
        return idx >= 2 ? sz.chance + sizeBonus : sz.chance;
      });
      const sumSW = sWeights.reduce((a, b) => a + b, 0);
      let sr = Math.random() * sumSW;
      for (let i = 0; i < FISH_SIZES.length; i++) {
        sr -= sWeights[i];
        if (sr <= 0) {
          sizeObj = FISH_SIZES[i];
          break;
        }
      }
    }

    return this.instantiateCaughtItem(baseItem, sizeObj, trophyBuffs);
  }

  instantiateCaughtItem(baseItem, sizeObj, trophyBuffs) {
    const rarity = RARITY_TIERS[baseItem.rarityIndex] || RARITY_TIERS[1];
    const weightFactor =
      baseItem.category === 'fish'
        ? sizeObj.weightMin + Math.random() * (sizeObj.weightMax - sizeObj.weightMin)
        : 0.9 + Math.random() * 0.25;
    const weightKg = Number((baseItem.baseWeight * weightFactor).toFixed(2));

    const biomeMult = this.currentBiomeGoldMult || 1.0;
    const goldMult = (1 + (trophyBuffs.goldMult || 0)) * biomeMult;
    const sizeValMult = baseItem.category === 'fish' ? sizeObj.valueMult : 1.0;
    const goldValue = Math.max(
      1,
      Math.round(baseItem.baseGold * sizeValMult * (0.9 + weightFactor * 0.18) * goldMult)
    );

    return {
      uid: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      itemId: baseItem.id,
      name: baseItem.name,
      category: baseItem.category,
      artifactRole: baseItem.artifactRole || null,
      scrapYield: baseItem.scrapYield || 0,
      rarityId: rarity.id,
      rarityIndex: baseItem.rarityIndex,
      rarityName: rarity.name,
      rarityColor: rarity.color,
      stars: rarity.stars,
      sizeId: baseItem.category === 'fish' ? sizeObj.id : 'item',
      sizeLabel: baseItem.category === 'fish' ? sizeObj.label : (baseItem.category === 'artifact' ? 'Relic' : 'Scrap'),
      sizeShort: baseItem.category === 'fish' ? sizeObj.short : (baseItem.category === 'artifact' ? 'RELIC' : 'SCRAP'),
      weightKg,
      goldValue,
      difficulty: Math.max(0.12, rarity.difficulty + (baseItem.category === 'fish' ? sizeObj.fightAdd : 0)),
      fightTime: Math.max(0.75, rarity.fightTime + (baseItem.category === 'fish' ? sizeObj.fightAdd * 1.6 : 0)),
      sprite: baseItem.sprite,
    };
  }
}
