import * as THREE from 'three';
import { RARITY_TIERS, FISH_SIZES, BAIT_TYPES } from '../data/gameData.js';
import { getShoreX, DOCK_BOUNDS } from '../world/WorldBuilder.js';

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

  /**
   * Concept-Grade Underwater Fish & Lakebed Shadow Shader:
   * - Supports normal submerged fish rendering, rare bioluminescent scale shimmer (uRarityRim),
   *   AND undulating silhouette lakebed shadows (uIsShadow = 1.0)!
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
  }) {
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
        uSwimFreq: { value: 4.2 },
        uSwimAmp: { value: 0.08 },
        uFlipX: { value: 0.0 },
        uHeadLeft: { value: headAtLeft ? 1.0 : 0.0 },
        uWaterColor: { value: new THREE.Color(waterColor) },
        uSubmergeMix: { value: submergeMix },
        uOpacity: { value: opacity },
        uRarityColor: { value: new THREE.Color(rarityColor) },
        uRarityRim: { value: rarityRim },
        uIsShadow: { value: isShadow ? 1.0 : 0.0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPhase;
        uniform float uSwimFreq;
        uniform float uSwimAmp;
        uniform float uFlipX;
        uniform float uHeadLeft;
        varying vec2 vUv;

        void main() {
          float texU = uFlipX > 0.5 ? (1.0 - uv.x) : uv.x;
          vUv = vec2(texU, uv.y);

          float rawHeadLeft = uHeadLeft > 0.5 ? texU : (1.0 - texU);
          float tailFactor = clamp(rawHeadLeft, 0.0, 1.0);

          // Smooth S-curve wave traveling naturally toward the tail fin
          float wave = sin(tailFactor * 5.0 - uTime * uSwimFreq + uPhase);
          float lateralBend = wave * uSwimAmp * pow(tailFactor, 1.45);

          vec3 pos = position;
          pos.z += lateralBend;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uTime;
        uniform float uPhase;
        uniform vec3 uWaterColor;
        uniform float uSubmergeMix;
        uniform float uOpacity;
        uniform vec3 uRarityColor;
        uniform float uRarityRim;
        uniform float uIsShadow;
        varying vec2 vUv;

        void main() {
          vec2 refractUv = vUv + vec2(
            sin(vUv.y * 14.0 + uTime * 2.1 + uPhase) * 0.005,
            cos(vUv.x * 12.0 - uTime * 1.7 + uPhase) * 0.005
          );
          vec4 tex = texture2D(uMap, clamp(refractUv, 0.005, 0.995));
          if (tex.a < 0.12) discard;

          // Undulating Lakebed Silhouette Shadow Mode!
          if (uIsShadow > 0.5) {
            gl_FragColor = vec4(vec3(0.02, 0.11, 0.14), tex.a * uOpacity);
            return;
          }

          float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
          // Unified subtle underwater silhouette tint (sits naturally beneath the water surface layer!)
          vec3 silhouetteRgb = mix(uWaterColor * 0.28, uWaterColor * 0.48, clamp(lum * 0.9, 0.0, 1.0));
          // Preserve subtle glowing eye pinpoints on rare/deep silhouettes without loud neon cutouts
          if (uRarityRim > 0.01 && lum > 0.58) {
            silhouetteRgb = mix(silhouetteRgb, uRarityColor, 0.72);
          }
          gl_FragColor = vec4(silhouetteRgb, tex.a * uOpacity);
        }
      `,
    });
  }

  populateForBiome(biome) {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.swimmers = [];
    this.clearHotspots('frenzy');

    const sh = this.catalog?.sheet2?.shadows;
    if (!sh) return;

    const isTutorialBiome = biome?.id === 'peninsula';
    const shallowWaterCol = biome?.id === 'peninsula' ? '#36b5b4' : (biome?.waterShallow || '#42d4c6');
    const midWaterCol = biome?.id === 'peninsula' ? '#1e7a94' : (biome?.waterMid || '#219ab2');
    const deepWaterCol = biome?.id === 'peninsula' ? '#124270' : (biome?.waterDeep || '#125680');

    const prog = sh.progressive || [];
    const baseSil = prog[0] || prog[1];
    const medSil = prog[1] || prog[0];
    const rareSil = prog[2] || prog[1] || prog[0];
    const deepSil = prog[3] || prog[2] || prog[0];
    if (!baseSil) return;

    // 1. Shallow Turquoise Cove Silhouettes (5 subtle unified-scale fish shadows!)
    [
      { spr: baseSil, minOff: 1.6, maxOff: 4.2, zMin: -5.6, zMax: -1.6, h: 0.62, spd: 0.36 },
      { spr: medSil,  minOff: 1.8, maxOff: 4.6, zMin: -0.8, zMax: 2.8,  h: 0.68, spd: 0.34 },
      { spr: baseSil, minOff: 2.2, maxOff: 5.0, zMin: 0.8,  zMax: 4.8,  h: 0.58, spd: 0.38 },
      { spr: medSil,  minOff: 2.5, maxOff: 5.4, zMin: -4.2, zMax: 0.4,  h: 0.66, spd: 0.33 },
      { spr: baseSil, minOff: 1.9, maxOff: 4.8, zMin: 2.6,  zMax: 6.4,  h: 0.60, spd: 0.35 },
    ].forEach((sc, i) => {
      this.spawnAnimatedSwimmer(sc.spr, {
        seed: i * 7 + 5,
        minOffset: sc.minOff,
        maxOffset: sc.maxOff,
        zMin: sc.zMin,
        zMax: sc.zMax,
        heightWorld: sc.h,
        layerY: 0.09,
        altitude: 0.18,
        speed: sc.spd,
        headAtLeft: false,
        waterColor: shallowWaterCol,
        submergeMix: 0.85,
        opacity: 0.44,
        castBedShadow: false,
        rarityTier: 0,
        rarityAuraColor: null,
        rarityRim: 0.0,
        isDeepBoss: false,
      });
    });

    // 2. Mid-Water Teal Silhouettes (3 subtle rare-sight fish with faint eye glints — zero bright cutouts!)
    [
      { spr: rareSil, minOff: 4.2, maxOff: 7.8, zMin: -4.6, zMax: 0.6, h: 0.84, spd: 0.31, col: '#8ef8ff', tier: 1 },
      { spr: rareSil, minOff: 4.6, maxOff: 8.4, zMin: -0.4, zMax: 4.2, h: 0.92, spd: 0.29, col: '#ffe88a', tier: 2 },
      { spr: deepSil, minOff: 5.2, maxOff: 9.0, zMin: 1.8,  zMax: 6.4, h: 0.96, spd: 0.28, col: '#d8a6ff', tier: 3 },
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
        submergeMix: 0.85,
        opacity: 0.48,
        castBedShadow: false,
        rarityTier: rc.tier,
        rarityAuraColor: rc.col,
        rarityRim: 0.45,
        isDeepBoss: false,
      });
    });

    // 3. Deep Indigo Trench Silhouettes (3 unified larger deep shadows — subtle & proportional!)
    [
      { spr: deepSil, minOff: 7.8, maxOff: 12.6, zMin: -5.6, zMax: -1.0, h: 1.18, spd: 0.25 },
      { spr: deepSil, minOff: 8.2, maxOff: 13.4, zMin: 0.8,  zMax: 5.6,  h: 1.28, spd: 0.24 },
      { spr: rareSil, minOff: 9.0, maxOff: 14.2, zMin: 3.0,  zMax: 7.2,  h: 1.38, spd: 0.22 },
    ].forEach((dc, idx) => {
      this.spawnAnimatedSwimmer(dc.spr, {
        seed: 81 + idx * 19,
        minOffset: dc.minOff,
        maxOffset: dc.maxOff,
        zMin: dc.zMin,
        zMax: dc.zMax,
        heightWorld: dc.h,
        layerY: 0.055,
        altitude: 0.40,
        speed: dc.spd,
        headAtLeft: false,
        waterColor: deepWaterCol,
        submergeMix: 0.88,
        opacity: 0.46,
        castBedShadow: false,
        rarityTier: 0,
        rarityAuraColor: null,
        rarityRim: 0.25,
        isDeepBoss: true,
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

    const col = type === 'treasure' ? 0xffd84d : 0x7af5ff;
    const size = type === 'treasure' ? 2.4 : 2.2;

    const geo = new THREE.PlaneGeometry(size, size * 0.72);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: ringTex,
      color: col,
      transparent: true,
      opacity: 0.88,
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
      color: type === 'treasure' ? 0xfff3b0 : 0xffffff,
      transparent: true,
      opacity: 0.78,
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
    } = opts;

    const aspect = spr.width / Math.max(1, spr.height);
    const widthWorld = heightWorld * aspect;

    const zSpan = Math.max(1.0, zMax - zMin);
    const z = zMin + ((seed * 4.13) % zSpan);
    const shore = getShoreX(z);
    const x = shore + minOffset + ((seed * 5.17) % Math.max(1, maxOffset - minOffset));

    const geo = new THREE.PlaneGeometry(widthWorld, heightWorld, 18, 6);
    geo.rotateX(-Math.PI / 2);

    const mat = this.createSwimMaterial({
      texture: spr.texture,
      headAtLeft,
      waterColor,
      submergeMix,
      opacity,
      rarityColor: rarityAuraColor || '#4df8ff',
      rarityRim,
      isShadow: false,
      additiveGlow: false,
    });

    const holder = new THREE.Group();
    holder.position.set(x, layerY, z);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = isDeepBoss ? 11 : rarityTier > 0 ? 16 : 15;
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
    const baseAmp = isDeepBoss ? heightWorld * 0.085 : heightWorld * 0.115;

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

      const nightShift = isNight && f.isDeepBoss ? -1.8 : 0;
      let minX = getShoreX(f.z) + Math.max(1.15, f.minOffset + nightShift);
      if (!f.isDeepBoss && f.z > DOCK_BOUNDS.minZ - 0.55 && f.z < DOCK_BOUNDS.maxZ + 0.55) {
        minX = Math.max(minX, DOCK_BOUNDS.maxX + 0.25);
      }
      const maxX = getShoreX(f.z) + f.maxOffset;

      if (f.x < minX) {
        f.x = minX;
        f.heading = (Math.random() - 0.5) * 0.85;
      } else if (f.x > maxX) {
        f.x = maxX;
        f.heading = Math.PI + (Math.random() - 0.5) * 0.85;
      }

      vx = Math.cos(f.heading) * f.curSpeed;
      vz = Math.sin(f.heading) * f.curSpeed * 0.72;

      f.holder.position.x = f.x;
      f.holder.position.z = f.z;

      const goingRight = vx >= 0;
      const wantFlip = f.headAtLeft ? goingRight : !goingRight;
      const flipVal = wantFlip ? 1.0 : 0.0;
      const pitchAngle = Math.atan2(vz, Math.abs(vx) + 0.12) * (goingRight ? -0.46 : 0.46);
      f.mesh.rotation.y = pitchAngle;

      const speedRatio = Math.max(0.65, Math.min(1.65, f.curSpeed / Math.max(0.18, f.baseSpeed)));
      const freq = (f.isDeepBoss ? 3.0 : 5.2) * speedRatio;
      const amp = f.baseAmp * (0.85 + (speedRatio - 1.0) * 0.32);

      f.mat.uniforms.uTime.value = elapsedTime;
      f.mat.uniforms.uPhase.value = f.phase;
      f.mat.uniforms.uSwimFreq.value = freq;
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
        f.shadowMat.uniforms.uSwimFreq.value = freq;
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
    const southPull = z > 1.2 ? Math.min(3.2, (z - 1.2) * 0.45) : 0;
    const distFromShore = (x - getShoreX(z)) + southPull;
    if (distFromShore >= 10.2) return 3;
    if (distFromShore >= 6.8) return 2;
    if (distFromShore >= 3.6) return 1;
    return 0;
  }

  rollCatch({
    depthZone = 0,
    upgrades,
    selectedBaitId = 'worm',
    trophyBuffs,
    isAutoFisher = false,
    droneMode = 'speed',
    hotspotType = null,
    rareSightTier = 0,
    isNight = false,
    isRaining = false,
  }) {
    const pool = this.catalog?.lootCatalog || [];
    if (pool.length === 0) return null;

    const baitLvl = upgrades.baitPotency || 1;
    const reelLvl = upgrades.reelStrength || 1;
    const baitObj = BAIT_TYPES.find((b) => b.id === selectedBaitId) || BAIT_TYPES[0];

    if (hotspotType === 'treasure') {
      const treasurePool = pool.filter(
        (it) => it.artifactRole === 'chest' || it.artifactRole === 'treasure' || it.rarityIndex >= 7
      );
      const chosen = treasurePool[Math.floor(Math.random() * treasurePool.length)] || pool[pool.length - 1];
      return this.instantiateCaughtItem(chosen, FISH_SIZES[2], trophyBuffs);
    }

    const frenzyMult = hotspotType === 'frenzy' ? 3.2 : 1.0;
    const sightMult = rareSightTier > 0 ? 1.8 + rareSightTier * 0.75 : 1.0;
    const weatherMult = (isRaining ? 1.30 : 1.0) * (isNight ? 1.25 : 1.0);
    const luckMultiplier =
      (1 + (baitLvl - 1) * 0.50 + baitObj.luckBonus) *
      (1 + (trophyBuffs.luckBonus || 0)) *
      (1 + depthZone * 0.55) *
      frenzyMult *
      sightMult *
      weatherMult;

    let maxRarityIdx = isAutoFisher
      ? (droneMode === 'deep' ? 4 : droneMode === 'treasure' ? 5 : 3)
      : Math.min(
          RARITY_TIERS.length - 1,
          3 + Math.floor(reelLvl * 0.7) + depthZone + (hotspotType === 'frenzy' ? 2 : 0) + (rareSightTier >= 2 ? 2 : rareSightTier)
        );

    const weights = RARITY_TIERS.map((tier, idx) => {
      if (idx > maxRarityIdx) return 0;
      if (!isAutoFisher && hotspotType !== 'frenzy' && rareSightTier === 0 && tier.minZone > depthZone + (isNight ? 2 : 1)) {
        return 0;
      }

      if (tier.id === 'junk') {
        if (hotspotType === 'frenzy' || rareSightTier > 0) return 0;
        if (isAutoFisher && droneMode === 'treasure') return tier.chance * 1.8;
        return Math.max(1.5, tier.chance / (1 + (baitLvl - 1) * 0.25));
      }
      if (tier.id === 'common') {
        if (hotspotType === 'frenzy' || rareSightTier > 0) return tier.chance * 0.28;
        return tier.chance;
      }
      if (tier.id === 'uncommon') return tier.chance * (1 + (luckMultiplier - 1) * 0.25);
      if (tier.id === 'artifact') {
        const droneRelicBoost = isAutoFisher && droneMode === 'treasure' ? 4.2 : 1.0;
        return tier.chance * (1 + baitObj.artifactBonus) * droneRelicBoost * Math.pow(luckMultiplier, 0.7);
      }
      return tier.chance * Math.pow(luckMultiplier, 0.7 + idx * 0.16);
    });

    const totalW = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    let chosenRarity = RARITY_TIERS[1];
    for (let i = 0; i < RARITY_TIERS.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        chosenRarity = RARITY_TIERS[i];
        break;
      }
    }

    let candidates = pool.filter((item) => item.rarityId === chosenRarity.id);
    if (candidates.length === 0) {
      candidates = pool.filter((item) => item.category === 'fish');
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
      const sizeBonus = (baitLvl - 1) * 0.015 + depthZone * 0.025 + (hotspotType === 'frenzy' ? 0.08 : 0);
      const sWeights = FISH_SIZES.map((sz, idx) => {
        if (isAutoFisher && idx === 3) return 0;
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

    const goldMult = 1 + (trophyBuffs.goldMult || 0);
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
