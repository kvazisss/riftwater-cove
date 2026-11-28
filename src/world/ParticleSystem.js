import * as THREE from 'three';
import { canvasToPixelTexture } from '../gfx/SpriteAtlasSlicer.js';

export class ParticleSystem {
  constructor(scene, catalog) {
    this.scene = scene;
    this.catalog = catalog;
    this.items = [];
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.fireflyTex = this.makePixelDotTexture('#d8ff7a');
    this.bubbleTex = this.makeUnderwaterBubbleTexture();
    this.rainTex = this.makeRainStreakTexture();
    this.dustTex = this.makeFootstepDustTexture();
  }

  makeFootstepDustTexture() {
    const c = document.createElement('canvas');
    c.width = 12;
    c.height = 12;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.fillRect(3, 2, 6, 8);
    ctx.fillRect(2, 3, 8, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillRect(4, 4, 4, 4);
    return canvasToPixelTexture(c);
  }

  makeUnderwaterBubbleTexture() {
    const c = document.createElement('canvas');
    c.width = 10;
    c.height = 10;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(130, 240, 252, 0.78)';
    ctx.fillRect(3, 2, 4, 6);
    ctx.fillRect(2, 3, 6, 4);
    ctx.clearRect(4, 4, 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(3, 3, 2, 1);
    return canvasToPixelTexture(c);
  }

  makePixelDotTexture(color) {
    const c = document.createElement('canvas');
    c.width = 6;
    c.height = 6;
    const ctx = c.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(1, 1, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(2, 2, 2, 2);
    return canvasToPixelTexture(c);
  }

  makeRainStreakTexture() {
    const c = document.createElement('canvas');
    c.width = 6;
    c.height = 16;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(185, 228, 255, 0.85)';
    for (let i = 0; i < 12; i++) {
      ctx.fillRect(4 - Math.floor(i * 0.25), 2 + i, 1, 2);
    }
    return canvasToPixelTexture(c);
  }

  setCatalog(catalog) {
    this.catalog = catalog;
  }

  spawnSplashSequence(x, z, scale = 1.35, fps = 11) {
    const frames = this.catalog?.sheet3?.vfx?.waterSplashFrames;
    if (!frames || frames.length === 0) return;

    const geo = new THREE.PlaneGeometry(scale, scale * 0.78);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: frames[0].texture,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.16, z);
    mesh.renderOrder = 24;
    mesh.frustumCulled = false;
    this.group.add(mesh);

    this.items.push({
      obj: mesh,
      mat,
      frames: frames.map((f) => f.texture),
      fps,
      age: 0,
      life: frames.length / fps,
      vx: 0, vy: 0, vz: 0,
      fadeEnd: true,
    });
  }

  spawnRipple(x, z, scale = 1.15, tintHex = '#ffffff') {
    const s2 = this.catalog?.sheet2?.autoFisher?.splashesAndRipples;
    const frames = s2 && s2.length >= 3 ? s2.slice(-3) : this.catalog?.sheet3?.vfx?.waterSplashFrames?.slice(-3);
    if (!frames || frames.length === 0) return;

    const geo = new THREE.PlaneGeometry(scale, scale * 0.72);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: frames[0].texture,
      color: new THREE.Color(tintHex),
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 0.155, z);
    mesh.renderOrder = 23;
    mesh.frustumCulled = false;
    this.group.add(mesh);

    this.items.push({
      obj: mesh,
      mat,
      frames: frames.map((f) => f.texture),
      fps: 5.5,
      age: 0,
      life: frames.length / 5.5,
      vx: 0, vy: 0, vz: 0,
      fadeEnd: true,
    });
  }

  spawnLootSparkles(x, y, z, count = 6, isHighTier = false) {
    const spFrames = this.catalog?.sheet3?.vfx?.sparkleFrames;
    if (!spFrames || spFrames.length === 0) return;

    const n = isHighTier ? count + 6 : count;
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const rad = 0.25 + Math.random() * (isHighTier ? 1.1 : 0.65);
      const mat = new THREE.SpriteMaterial({
        map: spFrames[i % spFrames.length].texture,
        transparent: true,
        opacity: 1.0,
        depthTest: false,
        depthWrite: false,
      });
      const spr = new THREE.Sprite(mat);
      const sz = isHighTier ? 0.68 : 0.48;
      spr.scale.set(sz, sz, 1);
      spr.position.set(x + Math.cos(ang) * rad * 0.4, y + Math.random() * 0.4, z + Math.sin(ang) * rad * 0.3);
      spr.renderOrder = 460;
      spr.frustumCulled = false;
      this.group.add(spr);

      this.items.push({
        obj: spr,
        mat,
        frames: spFrames.map((f) => f.texture),
        fps: 9,
        age: Math.random() * 0.12,
        life: 0.75 + Math.random() * 0.35,
        vx: Math.cos(ang) * (0.9 + Math.random() * 0.9),
        vy: 0.9 + Math.random() * 1.1,
        vz: Math.sin(ang) * 0.5,
        fadeEnd: true,
      });
    }
  }

  /**
   * Tier-Scaled 16-Bit Retro Catch Celebration Burst (pixel confetti + sparkle stars!)
   */
  spawnRetroCatchBurst(x, y, z, rarityIndex = 1, rarityColor = '#b8c7d4') {
    const isBoss = rarityIndex >= 6;
    const isMid = rarityIndex >= 3;
    const confettiCount = isBoss ? 28 : isMid ? 16 : 9;
    const palette = isBoss
      ? ['#ffd166', '#ff5d73', '#4be8e2', '#ffffff', rarityColor]
      : isMid
        ? [rarityColor, '#ffffff', '#ffd166', '#74f7ff']
        : [rarityColor, '#ffffff', '#8be8d8'];

    // Crisp pixel-square retro confetti fountain with gravity arc
    for (let i = 0; i < confettiCount; i++) {
      const ang = (Math.PI * 2 * i) / confettiCount + (Math.random() - 0.5) * 0.45;
      const spd = (isBoss ? 2.4 : isMid ? 1.8 : 1.3) + Math.random() * 1.4;
      const col = palette[i % palette.length];
      const mat = new THREE.SpriteMaterial({
        map: this.dustTex,
        color: new THREE.Color(col),
        transparent: true,
        opacity: 1.0,
        depthTest: false,
        depthWrite: false,
      });
      const spr = new THREE.Sprite(mat);
      const sz = isBoss ? 0.34 : isMid ? 0.28 : 0.22;
      spr.scale.set(sz, sz, 1);
      spr.position.set(x, y + 0.35, z);
      spr.renderOrder = 468;
      spr.frustumCulled = false;
      this.group.add(spr);

      this.items.push({
        obj: spr,
        mat,
        frames: null,
        fps: 1,
        age: 0,
        life: (isBoss ? 1.15 : 0.85) + Math.random() * 0.35,
        vx: Math.cos(ang) * spd,
        vy: (isBoss ? 3.2 : 2.3) + Math.random() * 1.5,
        vz: Math.sin(ang) * spd * 0.45,
        gravity: -5.8,
        fadeEnd: true,
      });
    }

    // Layered starburst glints
    this.spawnLootSparkles(x, y + 0.25, z, isBoss ? 12 : isMid ? 8 : 5, isBoss);
  }

  // Tiny Stardew-style 32-bit HD footstep dust/grass puff when walking or sprinting!
  spawnFootstepDust(x, y, z, tintHex = '#e6c89a', count = 2) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.dustTex,
        color: new THREE.Color(tintHex),
        transparent: true,
        opacity: 0.62,
        depthTest: false,
        depthWrite: false,
      });
      const spr = new THREE.Sprite(mat);
      const sz = 0.20 + Math.random() * 0.12;
      spr.scale.set(sz, sz, 1);
      spr.position.set(x + (Math.random() - 0.5) * 0.28, y + 0.06, z + (Math.random() - 0.5) * 0.16);
      spr.renderOrder = 95;
      spr.frustumCulled = false;
      this.group.add(spr);

      this.items.push({
        obj: spr,
        mat,
        frames: null,
        age: 0,
        life: 0.34 + Math.random() * 0.18,
        vx: (Math.random() - 0.5) * 0.55,
        vy: 0.35 + Math.random() * 0.28,
        vz: (Math.random() - 0.5) * 0.35,
        dustGrow: true,
        baseScale: sz,
        fadeEnd: true,
      });
    }
  }

  // Crisp 32-Bit HD 4-Point Diamond Glint ('✦') for Sunken Treasures, Rare Fish & Arcane Portal Motes!
  spawnWaterGlint(x, y, z, tintHex = '#ffffff', scale = 0.34) {
    const tex = this.catalog?.custom?.sparkleStar?.texture || this.fireflyTex;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color(tintHex),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(scale, scale, 1);
    spr.position.set(x, y, z);
    spr.renderOrder = 452;
    spr.frustumCulled = false;
    this.group.add(spr);

    this.items.push({
      obj: spr,
      mat,
      frames: null,
      age: 0,
      life: 0.95 + Math.random() * 0.45,
      vx: (Math.random() - 0.5) * 0.14,
      vy: 0.16 + Math.random() * 0.12,
      vz: -0.06,
      glintPulse: true,
      baseScale: scale,
      fadeEnd: false,
    });
  }

  // Rising Underwater Reef & Rare-Fish Micro-Bubbles!
  spawnUnderwaterBubble(x, z, tintHex = '#b8fcff', scale = 0.20) {
    const mat = new THREE.SpriteMaterial({
      map: this.bubbleTex,
      color: new THREE.Color(tintHex),
      transparent: true,
      opacity: 0.82,
      depthTest: false,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(scale, scale, 1);
    spr.position.set(x, 0.06, z);
    spr.renderOrder = 19; // Rises right beneath the water surface!
    spr.frustumCulled = false;
    this.group.add(spr);

    this.items.push({
      obj: spr,
      mat,
      frames: null,
      age: 0,
      life: 1.35 + Math.random() * 0.65,
      vx: Math.sin(x * 3.1) * 0.14,
      vy: 0.08,
      vz: -0.22 - Math.random() * 0.12,
      fadeEnd: true,
    });
  }

  // Night & Dusk Glowing Pixel Fireflies!
  spawnFirefly(x, y, z) {
    const mat = new THREE.SpriteMaterial({
      map: this.fireflyTex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(0.24, 0.24, 1);
    spr.position.set(x, y, z);
    spr.renderOrder = 455;
    spr.frustumCulled = false;
    this.group.add(spr);

    this.items.push({
      obj: spr,
      mat,
      frames: null,
      age: 0,
      life: 2.4 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.65,
      vy: 0.18 + Math.random() * 0.25,
      vz: (Math.random() - 0.5) * 0.65,
      pulseFirefly: true,
      fadeEnd: true,
    });
  }

  // Slanted Pixel Raindrop Streak!
  spawnRainStreak(camX, camZ) {
    const rx = camX + (Math.random() - 0.5) * 32;
    const rz = camZ + (Math.random() - 0.5) * 22;
    const mat = new THREE.SpriteMaterial({
      map: this.rainTex,
      transparent: true,
      opacity: 0.55,
      depthTest: false,
      depthWrite: false,
    });
    const spr = new THREE.Sprite(mat);
    spr.scale.set(0.18, 0.65, 1);
    spr.position.set(rx + 2.2, 7.5, rz);
    spr.renderOrder = 470;
    spr.frustumCulled = false;
    this.group.add(spr);

    this.items.push({
      obj: spr,
      mat,
      frames: null,
      age: 0,
      life: 0.42,
      vx: -4.8,
      vy: -17.5,
      vz: 0.5,
      fadeEnd: false,
    });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      if (it.age >= it.life) {
        this.group.remove(it.obj);
        if (it.obj.geometry) it.obj.geometry.dispose();
        it.mat.dispose();
        this.items.splice(i, 1);
        continue;
      }

      it.obj.position.x += it.vx * dt;
      it.obj.position.y += it.vy * dt;
      it.obj.position.z += it.vz * dt;

      if (it.frames && it.frames.length > 0) {
        const fIdx = Math.min(it.frames.length - 1, Math.floor(it.age * it.fps));
        if (it.mat.map !== it.frames[fIdx]) {
          it.mat.map = it.frames[fIdx];
          it.mat.needsUpdate = true;
        }
      }

      if (it.dustGrow) {
        const t = it.age / it.life;
        const sc = (it.baseScale || 0.22) * (0.75 + t * 0.75);
        it.obj.scale.set(sc, sc, 1);
        it.mat.opacity = Math.max(0, (1 - t) * 0.58);
      } else if (it.glintPulse) {
        const t = it.age / it.life;
        const env = Math.sin(t * Math.PI);
        it.mat.opacity = env * 0.95;
        const sc = (it.baseScale || 0.34) * (0.55 + env * 0.65);
        it.obj.scale.set(sc, sc, 1);
      } else if (it.pulseFirefly) {
        it.mat.opacity = 0.35 + (Math.sin(it.age * 7.5) * 0.5 + 0.5) * 0.65;
      } else if (it.fadeEnd) {
        const t = it.age / it.life;
        if (t > 0.65) {
          it.mat.opacity = Math.max(0, 1 - (t - 0.65) / 0.35);
        }
      }
    }
  }
}
