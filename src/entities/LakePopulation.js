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
    this.hotspots = []; // { id, type: 'frenzy' | 'treasure', x, z, radius, timer, mesh, mat, innerMesh, splashAcc }
    this.frenzySpawnTimer = 28;
  }

  setCatalog(catalog) {
    this.catalog = catalog;
  }

  createSwimMaterial({ texture, headAtLeft = true, tint = '#d8f6ff', opacity = 0.90, additiveGlow = false }) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: additiveGlow ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: texture },
        uTime: { value: 0 },
        uPhase: { value: 0 },
        uSwimFreq: { value: 7.5 },
        uSwimAmp: { value: 0.12 },
        uFlipX: { value: 0.0 },
        uHeadLeft: { value: headAtLeft ? 1.0 : 0.0 },
        uTint: { value: new THREE.Color(tint) },
        uOpacity: { value: opacity },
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

          float wave = sin(tailFactor * 5.6 - uTime * uSwimFreq + uPhase);
          float lateralBend = wave * uSwimAmp * pow(tailFactor, 1.35);

          vec3 pos = position;
          pos.z += lateralBend;
          pos.x += cos(tailFactor * 4.0 - uTime * uSwimFreq + uPhase) * (uSwimAmp * 0.14) * tailFactor;

          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform vec3 uTint;
        uniform float uOpacity;
        varying vec2 vUv;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.08) discard;
          gl_FragColor = vec4(tex.rgb * uTint, tex.a * uOpacity);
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

    const s1 = this.catalog?.sheet1;
    const sh = this.catalog?.sheet2?.shadows;
    if (!s1 || !sh) return;

    const waterTint = biome?.id === 'chasm' ? '#ffd2b3' : biome?.id === 'void' ? '#d4c8ff' : '#d2f7ff';

    // 1. Vivid Shallow & Mid-Water Fish (Sheet 1)
    const colorfulPool = [
      ...(s1.band1.slice(0, 10)),
      ...(s1.band2.slice(1, 9)),
      ...(s1.band3.slice(0, 5)),
    ];
    for (let i = 0; i < 20; i++) {
      const spr = colorfulPool[i % Math.max(1, colorfulPool.length)];
      if (!spr) continue;
      const isVibrantMid = i >= 13;
      this.spawnAnimatedSwimmer(spr, {
        seed: i + 1,
        minOffset: isVibrantMid ? 2.8 : 0.85,
        maxOffset: isVibrantMid ? 8.8 : 5.4,
        heightWorld: isVibrantMid ? 0.68 : 0.52 + (i % 3) * 0.07,
        layerY: isVibrantMid ? 0.075 : 0.095,
        speed: 0.88 + (i % 5) * 0.19,
        headAtLeft: true,
        tint: waterTint,
        opacity: isVibrantMid ? 0.86 : 0.92,
        castBedShadow: true,
        pulseGlow: false,
        isDeepBoss: false,
      });
    }

    // 2. Mid & Deep-Shelf Shadows with Glowing Eyes (Sheet 2)
    const prog = sh.progressive || [];
    for (let i = 0; i < 14; i++) {
      const spr = prog[(i + 2) % Math.max(1, prog.length)];
      if (!spr) continue;
      const isGlowing = i >= 6;
      this.spawnAnimatedSwimmer(spr, {
        seed: 40 + i,
        minOffset: isGlowing ? 4.8 : 2.2,
        maxOffset: isGlowing ? 12.6 : 8.2,
        heightWorld: isGlowing ? 1.08 : 0.80,
        layerY: 0.052,
        speed: 0.68 + (i % 4) * 0.14,
        headAtLeft: false,
        tint: '#ffffff',
        opacity: 0.84,
        castBedShadow: false,
        pulseGlow: isGlowing,
        isDeepBoss: false,
      });
    }

    // 3. Ethereal Deep-Trench Leviathans (Sheet 2)
    const eth = sh.ethereal || [];
    eth.forEach((spr, idx) => {
      if (!spr) return;
      const copies = idx === eth.length - 1 ? 2 : 1;
      for (let k = 0; k < copies; k++) {
        this.spawnAnimatedSwimmer(spr, {
          seed: 90 + idx * 7 + k,
          minOffset: 7.5,
          maxOffset: 15.8,
          heightWorld: idx === eth.length - 1 ? 2.15 : 1.42,
          layerY: 0.045,
          speed: 0.48 + idx * 0.06,
          headAtLeft: idx === 2,
          tint: '#ffffff',
          opacity: 0.88,
          castBedShadow: false,
          pulseGlow: true,
          isDeepBoss: true,
        });
      }
    });

    // 4. Giant 6-Eyed Bioluminescent Sea Serpents (Sheet 2)
    if (sh.seaSerpent) {
      [0, 1].forEach((k) => {
        this.spawnAnimatedSwimmer(sh.seaSerpent, {
          seed: 140 + k * 19,
          minOffset: 10.4,
          maxOffset: 17.6,
          heightWorld: 3.55,
          layerY: 0.04,
          speed: 0.40,
          headAtLeft: true,
          tint: '#ffffff',
          opacity: 0.92,
          castBedShadow: false,
          pulseGlow: true,
          isDeepBoss: true,
        });
      });
    }

    // Spawn an initial active Feeding Frenzy hotspot within casting reach of the pier!
    this.spawnHotspot('frenzy', 8.3, 0.7, 55);
  }

  // =========================================================================
  // ACTIVE WATER EVENTS: FEEDING FRENZY HOTSPOTS & GOLDEN TREASURE WHIRLPOOLS
  // =========================================================================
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

    const isTreasure = type === 'treasure';
    const size = isTreasure ? 2.4 : 2.2;
    const geo = new THREE.PlaneGeometry(size, size);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      map: ringTex,
      color: new THREE.Color(isTreasure ? '#ffd54f' : '#80f8ff'),
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 26;
    holder.add(mesh);

    const innerGeo = new THREE.PlaneGeometry(size * 0.62, size * 0.62);
    innerGeo.rotateX(-Math.PI / 2);
    const innerMesh = new THREE.Mesh(innerGeo, mat);
    innerMesh.renderOrder = 27;
    holder.add(innerMesh);

    this.hotspotGroup.add(holder);

    const hs = {
      id: `${type}_${Date.now()}_${Math.random()}`,
      type,
      x: hx,
      z: hz,
      radius: 1.85,
      timer: isTreasure ? 9999 : duration,
      holder,
      mesh,
      innerMesh,
      mat,
      splashAcc: 0,
    };
    this.hotspots.push(hs);
    return hs;
  }

  findHotspotAt(x, z) {
    for (const hs of this.hotspots) {
      if (Math.hypot(x - hs.x, z - hs.z) <= hs.radius) {
        return hs;
      }
    }
    return null;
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
      seed, minOffset, maxOffset, heightWorld, layerY,
      speed, headAtLeft, tint, opacity, castBedShadow, pulseGlow, isDeepBoss,
    } = opts;

    const aspect = spr.width / Math.max(1, spr.height);
    const widthWorld = heightWorld * aspect;

    const z = -9.6 + ((seed * 3.83) % 19.2);
    const shore = getShoreX(z);
    const x = shore + minOffset + ((seed * 5.17) % Math.max(1, maxOffset - minOffset));

    const geo = new THREE.PlaneGeometry(widthWorld, heightWorld, 18, 6);
    geo.rotateX(-Math.PI / 2);

    const mat = this.createSwimMaterial({
      texture: spr.texture,
      headAtLeft,
      tint,
      opacity,
      additiveGlow: false,
    });

    const holder = new THREE.Group();
    holder.position.set(x, layerY, z);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = isDeepBoss ? 11 : castBedShadow ? 15 : 13;
    holder.add(mesh);

    if (castBedShadow) {
      const shGeo = new THREE.CircleGeometry(widthWorld * 0.36, 10);
      shGeo.rotateX(-Math.PI / 2);
      shGeo.scale(1.25, 1, 0.45);
      const shMat = new THREE.MeshBasicMaterial({
        color: 0x07212b,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      const shMesh = new THREE.Mesh(shGeo, shMat);
      shMesh.position.set(0.04, -0.055, 0.14);
      shMesh.renderOrder = 9;
      holder.add(shMesh);
    }

    let glowMat = null;
    if (pulseGlow) {
      glowMat = this.createSwimMaterial({
        texture: spr.texture,
        headAtLeft,
        tint: '#7afbff',
        opacity: 0.26,
        additiveGlow: true,
      });
      const glowMesh = new THREE.Mesh(geo, glowMat);
      glowMesh.position.y = 0.004;
      glowMesh.renderOrder = 14;
      holder.add(glowMesh);
    }

    this.group.add(holder);

    const ang = (seed * 1.91) % (Math.PI * 2);
    const baseAmp = isDeepBoss ? heightWorld * 0.13 : heightWorld * 0.16;

    this.swimmers.push({
      holder,
      mesh,
      mat,
      glowMat,
      x,
      z,
      vx: Math.cos(ang) * speed,
      vz: Math.sin(ang) * speed * 0.65,
      baseSpeed: speed,
      baseAmp,
      minOffset,
      maxOffset,
      headAtLeft,
      isDeepBoss,
      state: 'PATROL',
      scareTimer: 0,
      phase: seed * 1.37,
      rippleCooldown: 1.5 + (seed % 5),
    });
  }

  scareNear(wx, wz, radius = 3.2) {
    for (const f of this.swimmers) {
      const dx = f.x - wx;
      const dz = f.z - wz;
      const d = Math.hypot(dx, dz);
      if (d < radius && d > 0.01) {
        f.state = 'SCARE';
        f.scareTimer = 1.15;
        const boost = f.isDeepBoss ? 1.65 : 3.1;
        f.vx = (dx / d) * boost;
        f.vz = (dz / d) * boost;
      }
    }
  }

  update(dt, elapsedTime, activeBobber = null, particles = null, envState = null) {
    const isNight = envState?.phaseName === 'night';

    // 1. Update Active Feeding Frenzy & Treasure Whirlpool Hotspots!
    const activeFrenzies = this.hotspots.filter((h) => h.type === 'frenzy').length;
    if (activeFrenzies < 2) {
      this.frenzySpawnTimer -= dt;
      if (this.frenzySpawnTimer <= 0) {
        this.frenzySpawnTimer = 38 + Math.random() * 20;
        this.spawnHotspot('frenzy');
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
      hs.mesh.rotation.z = elapsedTime * (hs.type === 'treasure' ? 1.4 : 2.4);
      hs.innerMesh.rotation.z = -elapsedTime * 3.1;
      const pulse = 0.92 + Math.sin(elapsedTime * 4.5 + i) * 0.12;
      hs.holder.scale.set(pulse, 1, pulse);

      if (particles) {
        hs.splashAcc += dt;
        if (hs.type === 'frenzy' && hs.splashAcc >= 0.75) {
          hs.splashAcc = 0;
          particles.spawnSplashSequence(
            hs.x + (Math.random() - 0.5) * 0.9,
            hs.z + (Math.random() - 0.5) * 0.9,
            0.95,
            13
          );
        } else if (hs.type === 'treasure' && hs.splashAcc >= 0.55) {
          hs.splashAcc = 0;
          particles.spawnLootSparkles(hs.x, 0.35, hs.z, 2, false);
        }
      }
    }

    // 2. Update Swimming Fish & Deep Silhouettes
    const firstFrenzy = this.hotspots.find((h) => h.type === 'frenzy');
    for (const f of this.swimmers) {
      if (f.state === 'SCARE') {
        f.scareTimer -= dt;
        if (f.scareTimer <= 0) {
          f.state = 'PATROL';
          const ang = Math.random() * Math.PI * 2;
          f.vx = Math.cos(ang) * f.baseSpeed;
          f.vz = Math.sin(ang) * f.baseSpeed * 0.65;
        }
      } else if (activeBobber && activeBobber.inWater) {
        const dx = activeBobber.x - f.x;
        const dz = activeBobber.z - f.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 3.8 && dist > 0.45 && (!f.isDeepBoss || activeBobber.depthZone >= 2 || isNight)) {
          const pull = f.isDeepBoss ? 0.65 : 1.25;
          f.vx += (dx / dist) * pull * dt;
          f.vz += (dz / dist) * pull * dt;
          const spd = Math.hypot(f.vx, f.vz);
          if (spd > f.baseSpeed * 1.45) {
            f.vx = (f.vx / spd) * f.baseSpeed * 1.45;
            f.vz = (f.vz / spd) * f.baseSpeed * 1.45;
          }
        }
      } else if (firstFrenzy && !f.isDeepBoss) {
        const dx = firstFrenzy.x - f.x;
        const dz = firstFrenzy.z - f.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 4.5 && dist > 0.6) {
          f.vx += (dx / dist) * 0.55 * dt;
          f.vz += (dz / dist) * 0.55 * dt;
        }
      }

      if (f.state === 'PATROL' && Math.random() < dt * 0.65) {
        const turn = (Math.random() - 0.5) * 0.85;
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const nvx = f.vx * c - f.vz * s;
        const nvz = f.vx * s + f.vz * c;
        f.vx = nvx;
        f.vz = nvz;
      }

      f.x += f.vx * dt;
      f.z += f.vz * dt;

      if (f.z < -9.8) { f.z = -9.8; f.vz = Math.abs(f.vz); }
      else if (f.z > 9.8) { f.z = 9.8; f.vz = -Math.abs(f.vz); }

      // At night, deep bioluminescent bosses venture 2.5m closer toward the pier!
      const nightShift = isNight && f.isDeepBoss ? -2.5 : 0;
      let minX = getShoreX(f.z) + Math.max(1.2, f.minOffset + nightShift);
      if (!f.isDeepBoss && f.z > DOCK_BOUNDS.minZ - 0.5 && f.z < DOCK_BOUNDS.maxZ + 0.5) {
        minX = Math.max(minX, DOCK_BOUNDS.maxX - 1.0);
      }
      const maxX = getShoreX(f.z) + f.maxOffset;

      if (f.x < minX) { f.x = minX; f.vx = Math.abs(f.vx) + 0.22; }
      else if (f.x > maxX) { f.x = maxX; f.vx = -Math.abs(f.vx) - 0.22; }

      f.holder.position.x = f.x;
      f.holder.position.z = f.z;

      const goingRight = f.vx >= 0;
      const wantFlip = f.headAtLeft ? goingRight : !goingRight;
      const flipVal = wantFlip ? 1.0 : 0.0;
      const pitchAngle = Math.atan2(f.vz, Math.abs(f.vx) + 0.15) * (goingRight ? -0.55 : 0.55);
      f.mesh.rotation.y = pitchAngle;

      const curSpeed = Math.hypot(f.vx, f.vz);
      const speedRatio = Math.max(0.65, Math.min(2.4, curSpeed / Math.max(0.2, f.baseSpeed)));
      const freq = (f.isDeepBoss ? 4.4 : 8.2) * speedRatio;
      const amp = f.baseAmp * (0.85 + (speedRatio - 1.0) * 0.45);

      f.mat.uniforms.uTime.value = elapsedTime;
      f.mat.uniforms.uPhase.value = f.phase;
      f.mat.uniforms.uSwimFreq.value = freq;
      f.mat.uniforms.uSwimAmp.value = amp;
      f.mat.uniforms.uFlipX.value = flipVal;

      if (f.glowMat) {
        f.glowMat.uniforms.uTime.value = elapsedTime;
        f.glowMat.uniforms.uPhase.value = f.phase;
        f.glowMat.uniforms.uSwimFreq.value = freq;
        f.glowMat.uniforms.uSwimAmp.value = amp;
        f.glowMat.uniforms.uFlipX.value = flipVal;
        const nightBoostGlow = isNight ? 0.22 : 0.0;
        f.glowMat.uniforms.uOpacity.value = 0.16 + nightBoostGlow + (Math.sin(elapsedTime * 3.1 + f.phase) * 0.5 + 0.5) * 0.34;
        f.holder.children[f.holder.children.length - 1].rotation.y = pitchAngle;
      }

      if (particles) {
        f.rippleCooldown -= dt;
        if (f.rippleCooldown <= 0) {
          f.rippleCooldown = 5.5 + Math.random() * 7.5;
          if (speedRatio > 1.2 || Math.random() < 0.35) {
            particles.spawnRipple(f.x, f.z, f.isDeepBoss ? 1.45 : 0.85);
          }
        }
      }
    }
  }

  getDepthZone(x, z) {
    const distFromShore = x - getShoreX(z);
    if (distFromShore >= 11.0) return 3;
    if (distFromShore >= 7.0) return 2;
    if (distFromShore >= 3.5) return 1;
    return 0;
  }

  rollCatch({
    depthZone = 0,
    upgrades,
    selectedBaitId = 'worm',
    trophyBuffs,
    isAutoFisher = false,
    droneMode = 'speed',
    hotspotType = null, // 'frenzy' | 'treasure' | null
    isNight = false,
    isRaining = false,
  }) {
    const pool = this.catalog?.lootCatalog || [];
    if (pool.length === 0) return null;

    const baitLvl = upgrades.baitPotency || 1;
    const reelLvl = upgrades.reelStrength || 1;
    const baitObj = BAIT_TYPES.find((b) => b.id === selectedBaitId) || BAIT_TYPES[0];

    // Guaranteed high-tier Treasure Whirlpool roll (from Treasure Maps!)
    if (hotspotType === 'treasure') {
      const treasurePool = pool.filter(
        (it) => it.artifactRole === 'chest' || it.artifactRole === 'treasure' || it.rarityIndex >= 7
      );
      const chosen = treasurePool[Math.floor(Math.random() * treasurePool.length)] || pool[pool.length - 1];
      return this.instantiateCaughtItem(chosen, FISH_SIZES[2], trophyBuffs);
    }

    const frenzyMult = hotspotType === 'frenzy' ? 3.2 : 1.0;
    const weatherMult = (isRaining ? 1.30 : 1.0) * (isNight ? 1.25 : 1.0);
    const luckMultiplier =
      (1 + (baitLvl - 1) * 0.50 + baitObj.luckBonus) *
      (1 + (trophyBuffs.luckBonus || 0)) *
      (1 + depthZone * 0.55) *
      frenzyMult *
      weatherMult;

    let maxRarityIdx = isAutoFisher
      ? (droneMode === 'deep' ? 4 : droneMode === 'treasure' ? 5 : 3)
      : Math.min(RARITY_TIERS.length - 1, 3 + Math.floor(reelLvl * 0.7) + depthZone + (hotspotType === 'frenzy' ? 2 : 0));

    const weights = RARITY_TIERS.map((tier, idx) => {
      if (idx > maxRarityIdx) return 0;
      if (!isAutoFisher && hotspotType !== 'frenzy' && tier.minZone > depthZone + (isNight ? 2 : 1)) return 0;

      if (tier.id === 'junk') {
        if (hotspotType === 'frenzy') return 0;
        if (isAutoFisher && droneMode === 'treasure') return tier.chance * 1.8; // Salvage scrap!
        return Math.max(1.5, tier.chance / (1 + (baitLvl - 1) * 0.25));
      }
      if (tier.id === 'common') return hotspotType === 'frenzy' ? tier.chance * 0.25 : tier.chance;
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

    // Weight individual species by Rain / Night affinity!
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
      fightTime: rarity.fightTime,
      sprite: baseItem.sprite,
    };
  }
}
